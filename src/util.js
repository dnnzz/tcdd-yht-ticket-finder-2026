const fs = require('fs');
const path = require('path');

function loadStations() {
    try {
        const stationsPath = path.join(__dirname, '../stations.json');
        const data = fs.readFileSync(stationsPath, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        console.error("Error loading stations.json:", err);
        return {};
    }
}

module.exports = { loadStations };
