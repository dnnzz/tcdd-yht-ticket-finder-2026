const axios = require('axios');

async function postRequest({ url, body, headers, params }) {
    console.log("\n--- API REQUEST DEBUG ---");
    console.log(`METHOD: POST`);
    console.log(`URL: ${url}`);

    // Construct and log CURL command for easy debugging
    const headerFlags = Object.entries(headers || {}).map(([key, val]) => `-H '${key}: ${val}'`).join(' ');
    const paramsStr = params ? '?' + new URLSearchParams(params).toString() : '';
    const curlCmd = `curl -X POST '${url}${paramsStr}' ${headerFlags} -d '${JSON.stringify(body)}'`;
    console.log(`CURL:\n${curlCmd}`);

    try {
        const response = await axios.post(url, body, {
            headers: headers,
            params: params,
            validateStatus: () => true // Resolve promise for all status codes so we can log them
        });

        console.log(`\n--- API RESPONSE DEBUG ---`);
        console.log(`STATUS: ${response.status} ${response.statusText}`);
        // console.log(`HEADERS:`, response.headers); // Uncomment if needed
        console.log(`DATA:`, JSON.stringify(response.data).substring(0, 1000) + (JSON.stringify(response.data).length > 1000 ? "... (truncated)" : ""));
        console.log("-------------------------\n");

        return response;
    } catch (error) {
        console.error("\n--- API REQUEST EXCEPTION ---");
        console.error("Message:", error.message);
        if (error.response) {
            console.error("Response Status:", error.response.status);
            console.error("Response Data:", JSON.stringify(error.response.data, null, 2));
        }
        console.error("-----------------------------\n");
        throw error;
    }
}

module.exports = { postRequest };
