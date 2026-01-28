# Web Scraping POC with AI Extraction

A comprehensive web scraping proof-of-concept that handles both public and authenticated pages, with intelligent data extraction using Google's Gemini AI API.

## Features

- **Public Page Scraping**: Scrape any publicly accessible webpage
- **Authenticated Scraping**: Support for username/password and email/OTP authentication
- **OTP Retrieval**: Automatic OTP retrieval via IMAP or manual submission
- **AI-Powered Extraction**: Use Gemini AI to extract relevant information from scraped content
- **Multiple Output Formats**: JSON, CSV, and console-friendly formats
- **REST API**: Full-featured API for integration
- **Session Management**: Persistent browser sessions for authenticated requests
- **Rate Limiting**: Respectful scraping with configurable delays
- **Retry Logic**: Automatic retries with exponential backoff
- **Comprehensive Logging**: Structured logging with Winston

## Prerequisites

- Node.js 18+ 
- npm or yarn
- Google Gemini API key (get one at [Google AI Studio](https://makersuite.google.com/app/apikey))
- (Optional) IMAP email credentials for automatic OTP retrieval

## Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd scraping
```

2. Install dependencies:
```bash
npm install
```

3. **Install Playwright browsers (REQUIRED)**:
```bash
npx playwright install chromium
```

   ⚠️ **Important**: This step is mandatory. The scraper will fail without installed browsers.

4. Set up environment variables:
```bash
cp .env.example .env
```

Edit `.env` and add your configuration:
```env
PORT=3000
GEMINI_API_KEY=your_gemini_api_key_here

# Optional: For IMAP OTP retrieval
IMAP_HOST=imap.gmail.com
IMAP_PORT=993
IMAP_USER=your_email@gmail.com
IMAP_PASSWORD=your_app_password
IMAP_TLS=true
```

## Usage

### Start the Server

```bash
npm start
```

Or for development with auto-reload:
```bash
npm run dev
```

The server will start on `http://localhost:3000`

### API Endpoints

#### Health Check
```bash
GET /health
```

#### Start Scraping Job

**Public Page:**
```bash
POST /api/scrape
Content-Type: application/json

{
  "url": "https://example.com"
}
```

**With Username/Password Authentication:**
```bash
POST /api/scrape
Content-Type: application/json

{
  "url": "https://example.com/dashboard",
  "authConfig": {
    "type": "username_password",
    "credentials": {
      "username": "user@example.com",
      "password": "password123",
      "usernameSelector": "input[name='email']",  // Optional
      "passwordSelector": "input[name='password']", // Optional
      "submitSelector": "button[type='submit']"     // Optional
    }
  }
}
```

**With Email/OTP Authentication (Manual OTP):**
```bash
POST /api/scrape
Content-Type: application/json

{
  "url": "https://example.com/login",
  "authConfig": {
    "type": "email_otp",
    "credentials": {
      "email": "user@example.com",
      "otpMethod": "manual",
      "emailSelector": "input[type='email']",  // Optional
      "otpSelector": "input[name='code']",      // Optional
      "submitSelector": "button[type='submit']" // Optional
    }
  }
}
```

Then submit OTP when prompted:
```bash
POST /api/scrape/{jobId}/otp
Content-Type: application/json

{
  "otp": "123456"
}
```

**With Email/OTP Authentication (IMAP):**
```bash
POST /api/scrape
Content-Type: application/json

{
  "url": "https://example.com/login",
  "authConfig": {
    "type": "email_otp",
    "credentials": {
      "email": "user@example.com",
      "otpMethod": "imap",
      "senderFilter": "noreply@example.com",  // Optional
      "subjectFilter": "Your OTP code"         // Optional
    },
    "emailConfig": {
      "host": "imap.gmail.com",
      "port": 993,
      "user": "your_email@gmail.com",
      "password": "your_app_password",
      "tls": true
    }
  }
}
```

#### Get Job Status
```bash
GET /api/scrape/{jobId}
```

#### List All Jobs
```bash
GET /api/scrape/jobs/list
```

#### Download Result
```bash
GET /api/scrape/jobs/{jobId}/result/json
GET /api/scrape/jobs/{jobId}/result/csv
```

#### Extract Information with AI
```bash
POST /api/extract
Content-Type: application/json

{
  "content": "Your scraped content here...",
  "prompt": "Extract all product names, prices, and descriptions from this content",
  "outputFormat": "json"
}
```

#### Structured Data Extraction
```bash
POST /api/extract/structured
Content-Type: application/json

{
  "content": "Your scraped content here...",
  "extractionPrompt": "Extract all key-value pairs and return as JSON",
  "outputFormat": "csv"
}
```

## Example Workflow

### 1. Scrape a Public Page
```bash
curl -X POST http://localhost:3000/api/scrape \
  -H "Content-Type: application/json" \
  -d '{"url": "https://example.com"}'
```

Response:
```json
{
  "jobId": "uuid-here",
  "status": "pending",
  "message": "Scraping job started"
}
```

### 2. Check Job Status
```bash
curl http://localhost:3000/api/scrape/{jobId}
```

### 3. Extract Information with AI
```bash
curl -X POST http://localhost:3000/api/extract \
  -H "Content-Type: application/json" \
  -d '{
    "content": "Scraped content from step 1",
    "prompt": "Summarize the main points",
    "outputFormat": "json"
  }'
```

## Configuration

### Environment Variables

- `PORT`: Server port (default: 3000)
- `GEMINI_API_KEY`: Google Gemini API key (required)
- `IMAP_HOST`: IMAP server host (optional)
- `IMAP_PORT`: IMAP server port (default: 993)
- `IMAP_USER`: IMAP username (optional)
- `IMAP_PASSWORD`: IMAP password (optional)
- `IMAP_TLS`: Use TLS for IMAP (default: true)
- `STORAGE_PATH`: Storage directory path (default: ./storage)
- `RATE_LIMIT_DELAY`: Delay between requests in ms (default: 1000)
- `LOG_LEVEL`: Logging level (default: info)
- `LOG_FILE`: Log file path (default: ./logs/app.log)

### Config File

Edit `src/config/default.json` for default configuration values.

## Project Structure

```
scraping/
├── src/
│   ├── server.js                 # Express server entry point
│   ├── routes/
│   │   ├── scrape.js             # Scraping endpoints
│   │   └── extract.js            # AI extraction endpoints
│   ├── services/
│   │   ├── scraper.js            # Core scraping logic
│   │   ├── authHandler.js       # Authentication management
│   │   ├── otpRetriever.js      # OTP retrieval (IMAP/manual)
│   │   ├── geminiService.js     # Gemini API integration
│   │   └── dataFormatter.js     # Output formatting (JSON/CSV)
│   ├── utils/
│   │   ├── logger.js            # Winston logger setup
│   │   ├── storage.js           # File-based storage
│   │   └── rateLimiter.js       # Rate limiting middleware
│   └── config/
│       └── default.json         # Configuration file
├── storage/
│   ├── jobs/                    # Scraping job data
│   └── results/                 # Extracted results
├── logs/                        # Application logs
├── .env.example                 # Environment variables template
├── package.json
└── README.md
```

## Authentication Selectors

The scraper automatically detects common form fields, but you can specify custom selectors:

- `usernameSelector`: CSS selector for username/email field
- `passwordSelector`: CSS selector for password field
- `emailSelector`: CSS selector for email field (OTP flow)
- `otpSelector`: CSS selector for OTP/code input field
- `submitSelector`: CSS selector for submit button

## Error Handling

The API returns structured error responses:

```json
{
  "error": "Error type",
  "message": "Detailed error message"
}
```

Common errors:
- `400`: Bad request (invalid input)
- `404`: Resource not found
- `500`: Internal server error
- `429`: Rate limit exceeded

## Logging

Logs are written to:
- Console (with colors)
- File: `logs/app.log` (JSON format)

Log levels: `error`, `warn`, `info`, `debug`

## Rate Limiting

- API endpoints: 100 requests per 15 minutes per IP
- Scraping endpoints: 10 requests per minute per IP
- Between requests: Configurable delay (default: 1 second)

## Session Management

Browser contexts are persisted per session ID. Use the same `sessionId` in options to reuse authentication:

```json
{
  "url": "https://example.com/page1",
  "options": {
    "sessionId": "my-session"
  }
}
```

## Troubleshooting

### Playwright Browser Issues
If you encounter browser installation issues:
```bash
npx playwright install chromium --force
```

### IMAP Connection Issues
- Ensure you're using an app-specific password for Gmail
- Check firewall settings
- Verify IMAP is enabled on your email account

### Gemini API Errors
- Verify your API key is correct
- Check API quota limits
- Ensure content size is within token limits

## License

ISC

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.
