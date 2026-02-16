require('dotenv').config();
const moment = require('moment-timezone');

const turkeyTz = "Europe/Istanbul";

module.exports = {
  // Application Variables
  environment: process.env.ENVIRONMENT || "dev",
  userId: parseInt(process.env.USER_ID) || 1,
  authToken: process.env.AUTH_TOKEN,
  baseUrl: process.env.BASE_URL || "https://web-api-prod-ytp.tcddtasimacilik.gov.tr",
  availabilityEndpoint: process.env.AVAILABILITY_ENDPOINT || "/tms/train/train-availability",
  debug: process.env.DEBUG === 'true',

  // SMS Configuration
  twilioAuthToken: process.env.TWILIO_AUTH_TOKEN,
  twilioAccountSid: process.env.TWILIO_ACCOUNT_SID,
  twilioNumber: process.env.TWILIO_NUMBER,

  // Default Search Parameters (can be overridden by dashboard)
  departureStationName: process.env.DEPARTURE_STATION_NAME || "ESKİŞEHİR",
  arrivalStationName: process.env.ARRIVAL_STATION_NAME || "ANKARA GAR",
  
  // Date/Time parsing helper
  getDesiredDepartureDate: () => {
      // Logic to get the formatted date string "DD-MM-YYYY HH:mm:ss" in UTC for the API
      // Mirroring Python: turkey_tz.localize(datetime(...)).astimezone(utc_tz)
      // Note: The Python code hardcoded "2026-02-03". We will use the ENV or current date.
      // For now, let's keep the hardcoded approach as default but allow override.
      // The API seems to expect "DD-MM-YYYY HH:mm:ss" in UTC.
       // actually the python code does: turkey_tz.localize(datetime(2026, 2, 3, 0, 0, 0)).astimezone(utc_tz).strftime("%d-%m-%Y %H:%M:%S")
      // We will implement this dynamically in functions.js or here.
      // Let's store raw values here.
      return process.env.DESIRED_DEPARTURE_DATE_STR || "03-02-2026 00:00:00"; 
  },

  desiredDepartureStartTimeStr: process.env.DESIRED_DEPARTURE_START_TIME || "03-02-2026 10:10",
  desiredDepartureEndTimeStr: process.env.DESIRED_DEPARTURE_END_TIME || "03-02-2026 13:31",
  
  notificatedNumber: process.env.NOTIFICATED_NUMBER,
  sleepTime: parseInt(process.env.SLEEP_TIME) || 150,

  turkeyTz
};
