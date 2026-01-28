# Cookie Persistence for Unkey Authentication

## Overview

After successful login to `app.unkey.com`, the following cookies are set:

- **`unkey-session`**: Main session cookie (HttpOnly, Secure, SameSite: Strict)
- **`ext_name`**: Extension identifier cookie

## How It Works

The scraper automatically handles cookie persistence:

1. **During Authentication**: After successful login, cookies (including `unkey-session`) are automatically saved to disk
2. **Session Reuse**: When using the same `sessionId`, saved cookies are automatically loaded
3. **Cookie Storage**: Cookies are stored in `storage/cookies/{sessionId}.json`

## Important Cookie Attributes

### `unkey-session` Cookie
- **HttpOnly**: ✓ Yes - Cannot be accessed via JavaScript (Playwright handles this automatically)
- **Secure**: ✓ Yes - Only sent over HTTPS
- **SameSite**: Strict - Only sent with same-site requests
- **Expires**: ~1 year from creation

### Implications for Scraping

✅ **Good News**: 
- Playwright's browser automation handles HttpOnly cookies automatically
- Cookies persist in the browser context across requests
- Same `sessionId` = same browser context = same cookies

⚠️ **Important**:
- Always use the same `sessionId` for related requests
- Cookies are domain-specific (`app.unkey.com`)
- Cookies expire after their expiration date

## Usage Example

### First Request (Authentication Required)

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

After authentication, cookies are saved to `storage/cookies/unkey-session.json`

### Subsequent Requests (No Authentication Needed)

```bash
curl -X POST http://localhost:3000/api/scrape \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://app.unkey.com/meher/apis",
    "options": {
      "sessionId": "unkey-session"
    }
  }'
```

The scraper will:
1. Load saved cookies from `storage/cookies/unkey-session.json`
2. Use them automatically in the browser context
3. Access the protected route without re-authentication

## Cookie Management

### View Saved Cookies

Cookies are stored as JSON files in `storage/cookies/`:

```bash
cat storage/cookies/unkey-session.json
```

Example output:
```json
[
  {
    "name": "unkey-session",
    "value": "Fe26.2*1*8a8174df9862e9defa60160003e575d8f2ea26abffb2c...",
    "domain": "app.unkey.com",
    "path": "/",
    "expires": 1706544000,
    "httpOnly": true,
    "secure": true,
    "sameSite": "Strict"
  }
]
```

### Clear Cookies

To force re-authentication, delete the cookie file:

```bash
rm storage/cookies/unkey-session.json
```

Or use a different `sessionId`:

```bash
# This will create a new session
curl -X POST http://localhost:3000/api/scrape \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://app.unkey.com/meher/apis",
    "options": {
      "sessionId": "new-session-id"
    }
  }'
```

## Best Practices

1. **Use Descriptive Session IDs**: Use meaningful names like `unkey-production` or `unkey-dev`
2. **Reuse Sessions**: Use the same `sessionId` for all requests to the same site
3. **Monitor Expiration**: Cookies expire after ~1 year, but you can check expiration dates in the cookie files
4. **Secure Storage**: Cookie files contain sensitive session tokens - keep them secure
5. **Clean Up**: Periodically clean up old/unused cookie files

## Troubleshooting

### Issue: "Session expired" or redirected to login

**Solution**: 
- Check if cookies expired: `cat storage/cookies/{sessionId}.json`
- Delete expired cookie file and re-authenticate
- Or use a new `sessionId`

### Issue: Cookies not persisting

**Solution**:
- Ensure `storage/cookies/` directory exists and is writable
- Check logs for cookie save/load errors
- Verify you're using the same `sessionId` for related requests

### Issue: Multiple sessions interfering

**Solution**:
- Use unique `sessionId` values for different accounts/sites
- Each `sessionId` maintains its own browser context and cookies

## Technical Details

### Cookie Storage Format

Cookies are stored as JSON arrays with the following structure:
```json
[
  {
    "name": "cookie-name",
    "value": "cookie-value",
    "domain": ".example.com",
    "path": "/",
    "expires": 1234567890,
    "httpOnly": true,
    "secure": true,
    "sameSite": "Strict"
  }
]
```

### Automatic Cookie Management

The scraper automatically:
- ✅ Saves cookies after authentication
- ✅ Loads cookies when reusing a session
- ✅ Filters out expired cookies
- ✅ Handles HttpOnly cookies (via Playwright)
- ✅ Maintains cookies across multiple requests in the same session
