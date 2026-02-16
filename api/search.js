const axios = require('axios');
const moment = require('moment-timezone');

const turkeyTz = "Europe/Istanbul";

// Rate limiting - simple in-memory store
const rateLimitStore = new Map();
const RATE_LIMIT_WINDOW = 10000; // 10 seconds
const RATE_LIMIT_MAX = 1;

function checkRateLimit(ip) {
    const now = Date.now();
    const record = rateLimitStore.get(ip);
    
    if (!record || now - record.timestamp > RATE_LIMIT_WINDOW) {
        rateLimitStore.set(ip, { timestamp: now, count: 1 });
        return true;
    }
    
    if (record.count >= RATE_LIMIT_MAX) {
        return false;
    }
    
    record.count++;
    return true;
}

module.exports = async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }
    
    // Rate limiting
    const clientIp = req.headers['x-forwarded-for'] || req.connection.remoteAddress;
    if (!checkRateLimit(clientIp)) {
        return res.status(429).json({ error: "Too many requests, please try again later." });
    }
    
    const {
        departureStationName,
        arrivalStationName,
        desiredDepartureDate,
        desiredDepartureStartTime,
        desiredDepartureEndTime,
        notificatedNumber
    } = req.body;
    
    // Validation
    if (!departureStationName || !arrivalStationName || !desiredDepartureDate) {
        return res.status(400).json({ success: false, error: "Missing required fields", trains: [] });
    }
    
    // Load stations
    const stations = require('../stations.json');
    const depId = stations[departureStationName];
    const arrId = stations[arrivalStationName];
    
    if (!depId || !arrId) {
        return res.status(400).json({ success: false, error: "Invalid stations", trains: [] });
    }
    
    if (depId === arrId) {
        return res.status(400).json({ success: false, error: "Stations cannot be the same", trains: [] });
    }
    
    // Get environment variables
    const authToken = process.env.AUTH_TOKEN;
    const baseUrl = process.env.BASE_URL || "https://web-api-prod-ytp.tcddtasimacilik.gov.tr";
    const environment = process.env.ENVIRONMENT || "dev";
    const userId = process.env.USER_ID || 1;
    
    if (!authToken) {
        return res.status(500).json({ success: false, error: "Server configuration error", trains: [] });
    }
    
    const headers = {
        "Accept": "application/json, text/plain, */*",
        "Content-Type": "application/json",
        "Authorization": `Bearer ${authToken}`,
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
        "Origin": "https://ebilet.tcddtasimacilik.gov.tr",
        "Connection": "keep-alive",
        "unit-id": "3895",
    };
    
    const params = {
        "environment": environment,
        "userId": parseInt(userId),
    };
    
    const body = {
        "blTrainTypes": ["TURISTIK_TREN"],
        "searchRoutes": [
            {
                "departureStationId": depId,
                "departureStationName": departureStationName,
                "arrivalStationId": arrId,
                "arrivalStationName": arrivalStationName,
                "departureDate": desiredDepartureDate,
            }
        ],
        "passengerTypeCounts": [{ "id": 0, "count": 1 }],
        "searchReservation": false,
        "searchType": "DOMESTIC",
    };
    
    try {
        const response = await axios.post(`${baseUrl}/tms/train/train-availability`, body, {
            headers,
            params,
            validateStatus: () => true
        });
        
        if (response.status !== 200) {
            return res.json({ success: false, error: `API Error: ${response.status}`, trains: [] });
        }
        
        const data = response.data;
        const matchingTrains = getJourneyTrain(data, desiredDepartureStartTime, desiredDepartureEndTime);
        
        if (!matchingTrains || matchingTrains.length === 0) {
            return res.json({ success: true, message: "No matching trains found", trains: [] });
        }
        
        // Collect trains with available seats
        const trainsWithSeats = [];
        
        for (const train of matchingTrains) {
            const availableSeats = getAvailableSeatsByClass(train.data);
            const totalSeats = Object.values(availableSeats).reduce((sum, count) => sum + count, 0);
            
            if (totalSeats > 0) {
                trainsWithSeats.push({
                    departureTime: train.departure_time,
                    departureTimeFull: train.departure_time_full,
                    availableSeats: availableSeats,
                    trainData: train.data
                });
            }
        }
        
        // Send SMS if enabled
        if (trainsWithSeats.length > 0 && notificatedNumber) {
            try {
                const twilio = require('twilio');
                const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
                
                const firstTrain = trainsWithSeats[0];
                const totalAvailable = Object.values(firstTrain.availableSeats).reduce((sum, count) => sum + count, 0);
                
                const smsMessage = `Saat ${firstTrain.departureTime} treninde -${departureStationName} - ${arrivalStationName} yönü için - ${totalAvailable} bos koltuk.`;
                
                await client.messages.create({
                    body: smsMessage,
                    from: process.env.TWILIO_NUMBER,
                    to: notificatedNumber
                });
            } catch (smsError) {
                console.error("SMS error:", smsError.message);
            }
        }
        
        return res.json({
            success: true,
            message: trainsWithSeats.length > 0 ? `Found ${trainsWithSeats.length} train(s)` : "No available seats",
            trains: trainsWithSeats
        });
        
    } catch (error) {
        console.error("Search error:", error.message);
        return res.json({ success: false, error: error.message, trains: [] });
    }
};

function getJourneyTrain(data, startTimeStr, endTimeStr) {
    const trainLegs = data.trainLegs;
    if (!trainLegs || trainLegs.length === 0) return [];
    
    const trainLeg = trainLegs[0];
    const trainAvailabilities = trainLeg.trainAvailabilities;
    if (!trainAvailabilities) return [];
    
    // Parse time range
    const startDt = moment.tz(startTimeStr, "DD-MM-YYYY HH:mm:ss", turkeyTz);
    const endDt = moment.tz(endTimeStr, "DD-MM-YYYY HH:mm:ss", turkeyTz);
    
    const matchingTrains = [];
    
    for (const trainAvailability of trainAvailabilities) {
        const trains = trainAvailability.trains;
        if (!trains || trains.length === 0) continue;
        
        const train = trains[0];
        const segments = train.segments;
        if (!segments || segments.length === 0) continue;
        
        const departureSegment = segments[0];
        const departureTime = moment(departureSegment.departureTime).tz(turkeyTz);
        
        if (departureTime.isSameOrAfter(startDt) && departureTime.isSameOrBefore(endDt)) {
            matchingTrains.push({
                data: train,
                departure_time: departureTime.format('HH:mm'),
                departure_time_full: departureTime.format('DD-MM-YYYY HH:mm')
            });
        }
    }
    
    return matchingTrains;
}

function getAvailableSeatsByClass(trainData) {
    const availableSeatsByClass = {};
    const availableFareInfo = trainData.availableFareInfo || [];
    
    if (availableFareInfo.length > 0) {
        const fareInfo = availableFareInfo[0];
        const cabinClasses = fareInfo.cabinClasses || [];
        
        for (const cabinClass of cabinClasses) {
            const className = cabinClass.cabinClass ? cabinClass.cabinClass.name : "Unknown";
            const availableSeats = cabinClass.availabilityCount || 0;
            availableSeatsByClass[className] = (availableSeatsByClass[className] || 0) + availableSeats;
        }
    }
    
    return availableSeatsByClass;
}
