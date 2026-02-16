const { loadStations } = require('./src/util');
const { fetchAndFilterJourneys } = require('./src/functions');
const config = require('./config');
const moment = require('moment-timezone');

async function run() {
    console.log("--- Loading Stations ---");
    const stations = loadStations();
    console.log("ESKİŞEHİR ID:", stations["ESKİŞEHİR"]);
    console.log("ANKARA GAR ID:", stations["ANKARA GAR"]);

    console.log("\n--- Config Params ---");
    console.log("Departure:", config.departureStationName);
    console.log("Arrival:", config.arrivalStationName);

    console.log("\n--- Testing fetchAndFilterJourneys (Dry Run) ---");

    // Dry run request
    const startDt = moment.tz(config.desiredDepartureStartTimeStr, "DD-MM-YYYY HH:mm", config.turkeyTz);
    const endDt = moment.tz(config.desiredDepartureEndTimeStr, "DD-MM-YYYY HH:mm", config.turkeyTz);

    try {
        await fetchAndFilterJourneys({
            departureStationName: config.departureStationName,
            arrivalStationName: config.arrivalStationName,
            desiredDepartureDate: config.getDesiredDepartureDate(),
            desiredDepartureStartTime: startDt,
            desiredDepartureEndTime: endDt,
            notificatedNumber: config.notificatedNumber
        });
    } catch (e) {
        console.error("Error:", e);
    }
}

run();
