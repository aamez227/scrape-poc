import { chromium } from 'playwright';
import logger from '../utils/logger.js';
import { handleAuthentication } from './authHandler.js';
import { delayRequest } from '../utils/rateLimiter.js';
import config from '../config/loader.js';
import { saveCookies, loadCookies, getCookies } from '../utils/cookieManager.js';

let browser = null;
const contexts = new Map(); // Store browser contexts for session persistence

/**
 * Initialize browser instance
 */
async function getBrowser() {
  if (!browser) {
    try {
      browser = await chromium.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });
      logger.info('Browser launched');
    } catch (error) {
      if (error.message && error.message.includes('Executable doesn\'t exist')) {
        logger.error('Playwright browsers are not installed. Please run: npx playwright install chromium');
        throw new Error('Playwright browsers not installed. Run: npx playwright install chromium');
      }
      throw error;
    }
  }
  return browser;
}

/**
 * Get or create browser context for session persistence
 */
async function getContext(sessionId) {
  const browserInstance = await getBrowser();
  
  if (!contexts.has(sessionId)) {
    const context = await browserInstance.newContext({
      viewport: { width: 1920, height: 1080 },
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    });
    
    // Try to load saved cookies for this session
    const cookiesLoaded = await loadCookies(context, sessionId);
    if (cookiesLoaded) {
      logger.info(`Restored session cookies for: ${sessionId}`);
    }
    
    contexts.set(sessionId, context);
    logger.debug(`Created new browser context for session: ${sessionId}`);
  }
  
  return contexts.get(sessionId);
}

/**
 * Scrape a single page
 */
export async function scrapePage(url, options = {}) {
  const {
    authConfig,
    waitUntil = config.scraper.waitUntil,
    timeout = config.scraper.timeout,
    retryAttempts = config.scraper.retryAttempts,
    sessionId = 'default',
    extractText = true,
    extractHtml = true,
    waitForSelector,
    jobId,
  } = options;

  let attempt = 0;
  let lastError;

  while (attempt < retryAttempts) {
    try {
      if (attempt > 0) {
        const delay = config.scraper.retryDelay * Math.pow(2, attempt - 1);
        logger.info(`Retrying scrape (attempt ${attempt + 1}/${retryAttempts}) after ${delay}ms delay...`);
        await delayRequest(delay);
      }

      // Rate limiting
      await delayRequest();

      const context = await getContext(sessionId);
      const page = await context.newPage();

      try {
        logger.info(`Scraping URL: ${url} (attempt ${attempt + 1})`);

        // Navigate to page
        await page.goto(url, {
          waitUntil,
          timeout,
        });

        // Handle authentication if required
        if (authConfig) {
          const authResult = await handleAuthentication(page, authConfig, jobId);
          
          // If authentication was successful, save cookies for future use
          if (authResult) {
            const context = page.context();
            await saveCookies(context, sessionId);
            
            // Log important cookies (like unkey-session)
            const cookies = await getCookies(context);
            const sessionCookies = cookies.filter(c => 
              c.name.includes('session') || c.name.includes('auth')
            );
            if (sessionCookies.length > 0) {
              logger.info(`Session cookies set: ${sessionCookies.map(c => c.name).join(', ')}`);
            }
          }
          
          // If authentication was successful, check if we need to navigate to target URL
          const currentUrl = page.url();
          const targetUrl = new URL(url);
          const currentUrlObj = new URL(currentUrl);
          
          // If we're not on the target URL (or a sub-path of it), navigate to it
          // (unless redirectAfterAuth is explicitly set to false)
          if (authResult && 
              authConfig.redirectAfterAuth !== false &&
              !currentUrl.startsWith(targetUrl.origin + targetUrl.pathname)) {
            logger.info(`Authentication complete, navigating to target URL: ${url}`);
            await page.goto(url, { waitUntil, timeout });
            await page.waitForLoadState('networkidle');
          } else if (authResult) {
            logger.info(`Authentication complete, already on or near target URL: ${currentUrl}`);
          }
        } else {
          // Even without auth config, save cookies after navigation (for session reuse)
          const context = page.context();
          await saveCookies(context, sessionId);
        }

        // Wait for specific selector if provided
        if (waitForSelector) {
          await page.waitForSelector(waitForSelector, { timeout: 10000 });
        }

        // Wait for page to be fully loaded
        await page.waitForLoadState('networkidle');

        // Extract data
        const result = {
          url,
          timestamp: new Date().toISOString(),
          status: 'success',
        };

        if (extractHtml) {
          result.html = await page.content();
        }

        if (extractText) {
          result.text = await page.evaluate(() => {
            // Remove script and style elements
            const scripts = document.querySelectorAll('script, style');
            scripts.forEach(el => el.remove());
            
            // Get text content
            return document.body.innerText || document.body.textContent || '';
          });
        }

        // Extract title
        result.title = await page.title();

        // Extract metadata
        result.metadata = await page.evaluate(() => {
          const meta = {};
          const metaTags = document.querySelectorAll('meta');
          metaTags.forEach(tag => {
            const name = tag.getAttribute('name') || tag.getAttribute('property');
            const content = tag.getAttribute('content');
            if (name && content) {
              meta[name] = content;
            }
          });
          return meta;
        });

        // Extract links
        result.links = await page.evaluate(() => {
          const links = [];
          const anchorTags = document.querySelectorAll('a[href]');
          anchorTags.forEach(a => {
            links.push({
              text: a.innerText.trim(),
              href: a.href,
            });
          });
          return links;
        });

        logger.info(`Successfully scraped: ${url}`);
        return result;
      } finally {
        await page.close();
      }
    } catch (error) {
      lastError = error;
      attempt++;
      logger.warn(`Scrape attempt ${attempt} failed:`, error.message);
      
      if (attempt >= retryAttempts) {
        logger.error(`Failed to scrape ${url} after ${retryAttempts} attempts`);
        throw new Error(`Scraping failed after ${retryAttempts} attempts: ${error.message}`);
      }
    }
  }

  throw lastError;
}

/**
 * Scrape multiple pages
 */
export async function scrapePages(urls, options = {}) {
  const results = [];
  
  for (const url of urls) {
    try {
      const result = await scrapePage(url, options);
      results.push(result);
    } catch (error) {
      logger.error(`Error scraping ${url}:`, error);
      results.push({
        url,
        status: 'error',
        error: error.message,
        timestamp: new Date().toISOString(),
      });
    }
  }
  
  return results;
}

/**
 * Close browser and cleanup
 */
export async function closeBrowser() {
  if (browser) {
    await browser.close();
    browser = null;
    contexts.clear();
    logger.info('Browser closed');
  }
}

/**
 * Clear session context
 */
export async function clearSession(sessionId) {
  const context = contexts.get(sessionId);
  if (context) {
    await context.close();
    contexts.delete(sessionId);
    logger.info(`Cleared session: ${sessionId}`);
  }
}

// Cleanup on process exit
process.on('SIGINT', async () => {
  await closeBrowser();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await closeBrowser();
  process.exit(0);
});
