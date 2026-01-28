# Scraping Examples

This directory contains example configurations for scraping different websites.

## Unkey Dashboard Scraping

### Overview
This example demonstrates how to scrape the Unkey dashboard (https://app.unkey.com) which uses email/OTP authentication.

### Authentication Flow
1. Navigate to sign-in page: `https://app.unkey.com/auth/sign-in`
2. Enter email address
3. Receive OTP code (via email)
4. Enter OTP code
5. Access protected route: `https://app.unkey.com/meher/apis`

### Step-by-Step Guide

#### 1. Start the Scraping Server
```bash
npm start
```

#### 2. Start a Scraping Job

**Option A: Manual OTP (Recommended for testing)**

```bash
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
```

**Response:**
```json
{
  "jobId": "uuid-here",
  "status": "pending",
  "message": "Scraping job started",
  "urls": ["https://app.unkey.com/meher/apis"]
}
```

#### 3. Submit OTP When Prompted

The scraper will wait for you to submit the OTP. Check your email for the code, then:

```bash
curl -X POST http://localhost:3000/api/scrape/{jobId}/otp \
  -H "Content-Type: application/json" \
  -d '{
    "otp": "123456"
  }'
```

**Response:**
```json
{
  "success": true,
  "message": "OTP received and stored",
  "jobId": "uuid-here"
}
```

#### 4. Check Job Status

```bash
curl http://localhost:3000/api/scrape/{jobId}
```

**Response (when completed):**
```json
{
  "jobId": "uuid-here",
  "urls": ["https://app.unkey.com/meher/apis"],
  "status": "completed",
  "results": [
    {
      "url": "https://app.unkey.com/meher/apis",
      "title": "APIs - Unkey",
      "text": "...scraped text content...",
      "metadata": {...},
      "links": [...]
    }
  ],
  "createdAt": "2026-01-28T...",
  "completedAt": "2026-01-28T..."
}
```

#### 5. Download Results

**JSON Format:**
```bash
curl http://localhost:3000/api/jobs/{jobId}/result/json -o result.json
```

**CSV Format:**
```bash
curl http://localhost:3000/api/jobs/{jobId}/result/csv -o result.csv
```

### Using IMAP for Automatic OTP Retrieval

If you have IMAP configured in your `.env` file, you can use automatic OTP retrieval:

```bash
curl -X POST http://localhost:3000/api/scrape \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://app.unkey.com/meher/apis",
    "authConfig": {
      "type": "email_otp",
      "credentials": {
        "email": "your-email@example.com",
        "otpMethod": "imap",
        "emailSelector": "input[name=\"email\"][type=\"email\"]",
        "otpSelector": "input[data-input-otp=\"true\"]",
        "senderFilter": "noreply@unkey.com",
        "subjectFilter": "verification"
      }
    },
    "options": {
      "sessionId": "unkey-session"
    }
  }'
```

The scraper will automatically:
1. Enter your email
2. Wait for OTP email
3. Extract OTP from email
4. Enter OTP and complete authentication
5. Scrape the protected route

### Extract Data with AI

After scraping, use Gemini AI to extract structured information:

```bash
curl -X POST http://localhost:3000/api/extract \
  -H "Content-Type: application/json" \
  -d '{
    "content": "<paste scraped text content here>",
    "prompt": "Extract all API information from this Unkey dashboard. Include API names, keys, creation dates, status, and usage statistics. Return as structured JSON.",
    "outputFormat": "json"
  }'
```

### Complete Workflow Script

See `unkey-scraping-example.js` and `unkey-scraping-with-ai.js` for complete examples.

### Troubleshooting

**Issue: OTP input not found**
- The scraper looks for `input[data-input-otp="true"]` by default
- You can specify a custom selector: `"otpSelector": "your-custom-selector"`

**Issue: Email field not found**
- Default selector: `input[name="email"][type="email"]`
- Custom selector: `"emailSelector": "your-custom-selector"`

**Issue: Authentication succeeds but protected route not accessible**
- Make sure you're using the same `sessionId` for related requests
- Check if the site requires additional navigation after auth
- Try increasing wait times in options

**Issue: OTP timeout**
- Default timeout is 5 minutes (300000ms)
- Check your email for the OTP code
- Make sure you submit OTP within the timeout period
