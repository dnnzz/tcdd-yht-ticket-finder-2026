const moment = require('moment-timezone');
const config = require('../config');
const { postRequest } = require('./api');
const { sendSms } = require('./sms');
const { loadStations } = require('./util');

const stations = loadStations();

function getJourneyTrain(dailyTrainsData, startDt, endDt) {
    // Check if trainLegs exist
    const trainLegs = dailyTrainsData.trainLegs;
    if (!trainLegs || trainLegs.length === 0) return [];

    const trainLeg = trainLegs[0];
    const trainAvailabilities = trainLeg.trainAvailabilities;

    if (!trainAvailabilities) return [];

    const matchingTrains = [];

    for (const trainAvailability of trainAvailabilities) {
        const trains = trainAvailability.trains;
        if (!trains || trains.length === 0) continue;

        const train = trains[0];
        const segments = train.segments;
        if (!segments || segments.length === 0) continue;

        const departureSegment = segments[0];

        // Python: datetime.fromtimestamp(departure_segment["departureTime"] / 1000, tz=pytz.utc).astimezone(config.turkey_tz)
        // JS: moment(timestamp) -> automatically handled if we use moment.tz with timestamp
        const departureTime = moment(departureSegment.departureTime).tz(config.turkeyTz);

        // startDt and endDt should be moment objects in Turkey TZ
        if (departureTime.isSameOrAfter(startDt) && departureTime.isSameOrBefore(endDt)) {
            matchingTrains.push({ data: train, departure_time: departureTime });
        }
    }

    return matchingTrains;
}

function getAvailableSeatsByClass(trainData) {
    const availableSeatsByClass = {};

    const availableFareInfo = trainData.availableFareInfo || [];

    // Use only the first available fare info (e.g., "STANDART") to prevent 
    // double-counting seats if multiple fare types are listed for the same train.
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

async function fetchAndFilterJourneys({
    departureStationName,
    arrivalStationName,
    desiredDepartureDate, // UTC formatted string "DD-MM-YYYY HH:mm:ss"
    desiredDepartureStartTime, // moment object
    desiredDepartureEndTime,   // moment object
    notificatedNumber
}) {
    const headers = {
        "Accept": "application/json, text/plain, */*",
        "Content-Type": "application/json",
        "Authorization": `Bearer ${config.authToken}`,
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
        "Origin": "https://ebilet.tcddtasimacilik.gov.tr",
        "Connection": "keep-alive",
        "unit-id": "3895",
    };

    const params = {
        "environment": config.environment,
        "userId": config.userId,
    };

    const depId = stations[departureStationName];
    const arrId = stations[arrivalStationName];

    if (!depId) {
        console.error(`Error: Station ID not found for departure station '${departureStationName}'`);
        return { success: false, error: `Invalid Departure Station '${departureStationName}'`, trains: [] };
    }
    if (!arrId) {
        console.error(`Error: Station ID not found for arrival station '${arrivalStationName}'`);
        return { success: false, error: `Invalid Arrival Station '${arrivalStationName}'`, trains: [] };
    }

    if (depId === arrId) {
        console.error(`Error: Departure and Arrival stations are the same.`);
        return { success: false, error: "Stations cannot be the same.", trains: [] };
    }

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

    console.log(`Checking Journey: ${departureStationName} (${depId}) -> ${arrivalStationName} (${arrId})`);

    // Only log in debug mode
    if (process.env.DEBUG === 'true') {
        console.log("Request Body:", JSON.stringify(body, null, 2));
    }

    try {
        const response = await postRequest({
            url: `${config.baseUrl}${config.availabilityEndpoint}`,
            body: body,
            headers: headers,
            params: params
        });

        if (response.status !== 200) {
            console.log("Hata:", response.status, response.statusText);
            return { success: false, error: `API Error: ${response.status}`, trains: [] };
        }

        const data = response.data;
        const matchingTrains = getJourneyTrain(data, desiredDepartureStartTime, desiredDepartureEndTime);

        if (matchingTrains.length === 0) {
            console.log("Belirtilen tarihe uygun tren bulunamadı.");
            return { success: true, message: "No matching trains found for time range.", trains: [] };
        }

        // Collect ALL trains with available seats
        const trainsWithSeats = [];

        for (const matchingTrain of matchingTrains) {
            const availableSeatsByClass = getAvailableSeatsByClass(matchingTrain.data);
            console.log(`Train at ${matchingTrain.departure_time.format('HH:mm')} has seats:`, availableSeatsByClass);

            // Get train details for the response
            const trainInfo = {
                departureTime: matchingTrain.departure_time.format('HH:mm'),
                departureTimeFull: matchingTrain.departure_time.format('DD-MM-YYYY HH:mm'),
                availableSeats: availableSeatsByClass,
                trainData: matchingTrain.data
            };

            // Add train if it has any seats
            const totalSeats = Object.values(availableSeatsByClass).reduce((sum, count) => sum + count, 0);
            if (totalSeats > 0) {
                trainsWithSeats.push(trainInfo);
            }
        }

        // Send SMS if any train has seats
        if (trainsWithSeats.length > 0 && notificatedNumber) {
            const firstTrain = trainsWithSeats[0];
            const totalAvailable = Object.values(firstTrain.availableSeats).reduce((sum, count) => sum + count, 0);
            
            const smsMessage = `Saat ${firstTrain.departureTime} treninde -${departureStationName} - ${arrivalStationName} yönü için - ${totalAvailable} boş koltuk.`;

            try {
                await sendSms(smsMessage, notificatedNumber);
            } catch (smsError) {
                console.error("SMS error:", smsError);
            }
        }

        return { 
            success: true, 
            message: trainsWithSeats.length > 0 
                ? `Found ${trainsWithSeats.length} train(s) with available seats` 
                : "No available seats found",
            trains: trainsWithSeats
        };

    } catch (err) {
        console.error("Exception in fetchAndFilterJourneys:", err);
        return { success: false, error: err.message, trains: [] };
    }
}

module.exports = { fetchAndFilterJourneys };
