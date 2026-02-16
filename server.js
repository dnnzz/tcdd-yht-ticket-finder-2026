const express = require('express');
const cors = require('cors');
const path = require('path');
const moment = require('moment-timezone');
const rateLimit = require('express-rate-limit');
const config = require('./config');
const { fetchAndFilterJourneys } = require('./src/functions');
const { loadStations } = require('./src/util');

const app = express();
const PORT = process.env.PORT || 3000;

// Rate limiting - 1 request per 10 seconds to avoid API blocks
const apiLimiter = rateLimit({
    windowMs: 10 * 1000, // 10 seconds
    max: 1, // 1 request per window
    message: { error: "Too many requests, please try again later." },
    standardHeaders: true,
    legacyHeaders: false,
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// State for the background process
let isRunning = false;
let currentTimeout = null;
let logs = [];

// Search Parameters (default from config/env)
let searchParams = {
    departureStationName: config.departureStationName,
    arrivalStationName: config.arrivalStationName,
    desiredDepartureDate: config.getDesiredDepartureDate(),
    desiredDepartureStartTimeStr: config.desiredDepartureStartTimeStr,
    desiredDepartureEndTimeStr: config.desiredDepartureEndTimeStr,
    notificatedNumber: config.notificatedNumber,
    sleepTime: config.sleepTime
};

function addLog(message) {
    const timestamp = moment().format('HH:mm:ss');
    logs.unshift(`[${timestamp}] ${message}`); // Newest first
    if (logs.length > 50) logs.pop();
}

async function runSearchLoop() {
    if (!isRunning) return;

    addLog("### Started checking.");

    try {
        const startDt = moment.tz(searchParams.desiredDepartureStartTimeStr, "DD-MM-YYYY HH:mm", config.turkeyTz);
        const endDt = moment.tz(searchParams.desiredDepartureEndTimeStr, "DD-MM-YYYY HH:mm", config.turkeyTz);

        const result = await fetchAndFilterJourneys({
            departureStationName: searchParams.departureStationName,
            arrivalStationName: searchParams.arrivalStationName,
            desiredDepartureDate: searchParams.desiredDepartureDate,
            desiredDepartureStartTime: startDt,
            desiredDepartureEndTime: endDt,
            notificatedNumber: searchParams.notificatedNumber
        });

        addLog(result.message);

        // Also log the number of trains found
        if (result.trains && result.trains.length > 0) {
            const trainTimes = result.trains.map(t => t.departureTime).join(", ");
            addLog(`Trains: ${trainTimes}`);
        }

        if (isRunning) {
            if (result.success && result.trains && result.trains.length === 0) {
                // No trains with seats, keep searching
                addLog(`### Will restart in ${searchParams.sleepTime} seconds.`);
                currentTimeout = setTimeout(runSearchLoop, searchParams.sleepTime * 1000);
            } else if (result.trains && result.trains.length > 0) {
                // Found trains with seats, stop and notify
                addLog("### Found seats! Stopping search.");
                isRunning = false;
            } else {
                // Error occurred
                addLog(`### Error occurred, retrying in ${searchParams.sleepTime} seconds.`);
                currentTimeout = setTimeout(runSearchLoop, searchParams.sleepTime * 1000);
            }
        }
    } catch (error) {
        addLog(`Error in loop: ${error.message}`);
        if (isRunning) {
            currentTimeout = setTimeout(runSearchLoop, searchParams.sleepTime * 1000);
        }
    }
}

// API Endpoints
app.get('/api/stations', (req, res) => {
    const stations = loadStations();
    res.json(stations);
});

app.get('/api/status', (req, res) => {
    res.json({ isRunning, logs, searchParams });
});

// Apply rate limiting only to the search endpoint
app.post('/api/search', apiLimiter, async (req, res) => {
    try {
        const {
            departureStationName,
            arrivalStationName,
            desiredDepartureDate,
            desiredDepartureStartTime,
            desiredDepartureEndTime
        } = req.body;

        // Validate required fields
        if (!departureStationName || !arrivalStationName || !desiredDepartureDate) {
            return res.status(400).json({ error: "Missing required fields" });
        }

        // Parse times
        const startDt = moment.tz(desiredDepartureStartTime, "DD-MM-YYYY HH:mm", config.turkeyTz);
        const endDt = moment.tz(desiredDepartureEndTime, "DD-MM-YYYY HH:mm", config.turkeyTz);

        const result = await fetchAndFilterJourneys({
            departureStationName,
            arrivalStationName,
            desiredDepartureDate,
            desiredDepartureStartTime: startDt,
            desiredDepartureEndTime: endDt,
            notificatedNumber: req.body.notificatedNumber || config.notificatedNumber
        });

        res.json(result);
    } catch (error) {
        console.error("Search error:", error);
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/start', apiLimiter, (req, res) => {
    if (isRunning) return res.status(400).json({ message: "Already running" });

    // Update params if provided, but only non-empty values
    if (req.body.searchParams) {
        const newParams = req.body.searchParams;
        for (const key in newParams) {
            const val = newParams[key];
            // Check for empty string, null, undefined.
            if (val !== "" && val !== null && val !== undefined) {
                searchParams[key] = val;
            }
        }
    }

    isRunning = true;
    addLog("Search started via API");
    runSearchLoop();
    res.json({ message: "Started", isRunning });
});

app.post('/api/stop', (req, res) => {
    isRunning = false;
    if (currentTimeout) clearTimeout(currentTimeout);
    addLog("Search stopped via API");
    res.json({ message: "Stopped", isRunning });
});

app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
