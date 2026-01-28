# Installing Playwright Browsers

## Issue
If you see an error like:
```
Executable doesn't exist at /Users/.../Library/Caches/ms-playwright/chromium_headless_shell-1208/...
```

This means Playwright browsers are not installed.

## Solution

Run this command in your terminal (not in the IDE):

```bash
cd /Users/aamez227/Desktop/poc/scraping
npx playwright install chromium
```

This will download and install:
- Chromium browser (~162 MB)
- Chrome Headless Shell (~91 MB)
- FFmpeg (~1 MB)

## Verify Installation

After installation, you can verify it worked:

```bash
npx playwright install chromium
```

If browsers are already installed, it will say "Already installed" or similar.

## Alternative: Install All Browsers

If you want to install all browsers (Chromium, Firefox, WebKit):

```bash
npx playwright install
```

## Troubleshooting

### Network Issues
If you get network errors, check your internet connection and try again.

### Permission Issues
If you get permission errors, you may need to run with sudo (not recommended) or fix directory permissions:

```bash
# Check Playwright cache directory
ls -la ~/Library/Caches/ms-playwright/

# If it doesn't exist, create it
mkdir -p ~/Library/Caches/ms-playwright/
```

### Different Architecture
If you're on Apple Silicon (M1/M2/M3), make sure you're installing the ARM64 version. Playwright should detect this automatically.

## After Installation

Once browsers are installed, restart your server:

```bash
npm start
```

Then try your scraping request again.
