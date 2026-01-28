/**
 * Complete example: Scrape Unkey dashboard and extract data with AI
 * 
 * This example shows the full workflow:
 * 1. Authenticate and scrape the protected route
 * 2. Extract relevant information using Gemini AI
 */

// Step 1: Start scraping job
const scrapeRequest = {
  url: "https://app.unkey.com/meher/apis",
  authConfig: {
    type: "email_otp",
    credentials: {
      email: "your-email@example.com",
      otpMethod: "manual",
      emailSelector: 'input[name="email"][type="email"]',
      otpSelector: 'input[data-input-otp="true"]',
    }
  },
  options: {
    sessionId: "unkey-session",
    extractText: true,
    extractHtml: false,
  }
};

// Step 2: After job completes, extract data with AI
const extractRequest = {
  content: "<scraped content from step 1>",
  prompt: `Extract all API information from this Unkey dashboard page. 
  Include:
  - API names/IDs
  - API keys (if visible)
  - Creation dates
  - Status/state
  - Any usage statistics
  - Rate limits
  - Other relevant metadata
  
  Return the data as structured JSON.`,
  outputFormat: "json"
};

// Example API calls:

// 1. Start scraping
// POST /api/scrape
// Body: scrapeRequest

// 2. Submit OTP when prompted
// POST /api/scrape/{jobId}/otp
// Body: { "otp": "123456" }

// 3. Check job status
// GET /api/scrape/{jobId}

// 4. Once completed, extract with AI
// POST /api/extract
// Body: {
//   "content": "<paste scraped text content here>",
//   "prompt": "Extract all API information...",
//   "outputFormat": "json"
// }

export { scrapeRequest, extractRequest };
