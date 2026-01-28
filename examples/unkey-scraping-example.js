/**
 * Example: Scraping Unkey dashboard with email/OTP authentication
 * 
 * This example demonstrates how to scrape a protected route on app.unkey.com
 * that requires email/OTP authentication.
 * 
 * Usage:
 * 1. Start the server: npm start
 * 2. Use the API endpoint POST /api/scrape with the configuration below
 */

// Example API request body for scraping Unkey dashboard

const exampleRequest = {
  url: "https://app.unkey.com/meher/apis",
  authConfig: {
    type: "email_otp",
    credentials: {
      email: "your-email@example.com",
      otpMethod: "manual", // or "imap" if you have IMAP configured
      // Custom selectors for Unkey's specific UI
      emailSelector: 'input[name="email"][type="email"]',
      otpSelector: 'input[data-input-otp="true"]',
      // Optional: specify submit button selectors
      // submitSelector: 'button[type="submit"]',
      // Optional: for IMAP mode, filter emails
      // senderFilter: "noreply@unkey.com",
      // subjectFilter: "Your verification code"
    }
  },
  options: {
    sessionId: "unkey-session", // Use same sessionId to reuse authentication
    waitForSelector: null, // Optional: wait for specific element after auth
    extractText: true,
    extractHtml: false, // Set to true if you need HTML
  }
};

// Example using curl:
/*
curl -X POST http://localhost:3000/api/scrape \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://app.unkey.com/meher/apis",
    "authConfig": {
      "type": "email_otp",
      "credentials": {
        "email": "your-email@example.com",
        "otpMethod": "manual",
        "emailSelector": "input[name=\"email\"][type=\"email\"]",
        "otpSelector": "input[data-input-otp=\"true\"]"
      }
    },
    "options": {
      "sessionId": "unkey-session"
    }
  }'
*/

// After submitting the request, you'll get a jobId. 
// When the scraper is waiting for OTP, submit it:
/*
curl -X POST http://localhost:3000/api/scrape/{jobId}/otp \
  -H "Content-Type: application/json" \
  -d '{
    "otp": "123456"
  }'
*/

// Then check the job status:
/*
curl http://localhost:3000/api/scrape/{jobId}
*/

// Once completed, download the result:
/*
curl http://localhost:3000/api/jobs/{jobId}/result/json -o result.json
*/

export default exampleRequest;
