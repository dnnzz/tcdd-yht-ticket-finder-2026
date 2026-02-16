const config = require('../config');
const twilio = require('twilio');

const client = twilio(config.twilioAccountSid, config.twilioAuthToken);

async function sendSms(message, notificatedNumber) {
    try {
        const messageInstance = await client.messages.create({
            body: message,
            from: config.twilioNumber,
            to: notificatedNumber
        });
        console.log(`SMS sent: ${messageInstance.sid}`);
        return messageInstance;
    } catch (error) {
        console.error("Error sending SMS:", error);
        return null;
    }
}

module.exports = { sendSms };
