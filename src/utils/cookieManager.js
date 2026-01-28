import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import logger from './logger.js';
import config from '../config/loader.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const basePath = process.env.STORAGE_PATH || config.storage.basePath;
const cookiesDir = path.resolve(basePath, 'cookies');

// Ensure cookies directory exists
if (!fs.existsSync(cookiesDir)) {
  fs.mkdirSync(cookiesDir, { recursive: true });
}

/**
 * Save cookies from a browser context to disk
 */
export async function saveCookies(context, sessionId) {
  try {
    const cookies = await context.cookies();
    const cookieFile = path.join(cookiesDir, `${sessionId}.json`);
    
    fs.writeFileSync(cookieFile, JSON.stringify(cookies, null, 2));
    logger.info(`Saved ${cookies.length} cookies for session: ${sessionId}`);
    
    // Log important cookies
    const importantCookies = cookies.filter(c => 
      c.name.includes('session') || 
      c.name.includes('auth') || 
      c.name.includes('token')
    );
    
    if (importantCookies.length > 0) {
      logger.debug(`Important cookies found: ${importantCookies.map(c => c.name).join(', ')}`);
    }
    
    return cookieFile;
  } catch (error) {
    logger.error(`Error saving cookies for session ${sessionId}:`, error);
    throw error;
  }
}

/**
 * Load cookies from disk and add to browser context
 */
export async function loadCookies(context, sessionId) {
  try {
    const cookieFile = path.join(cookiesDir, `${sessionId}.json`);
    
    if (!fs.existsSync(cookieFile)) {
      logger.debug(`No saved cookies found for session: ${sessionId}`);
      return false;
    }
    
    const cookies = JSON.parse(fs.readFileSync(cookieFile, 'utf8'));
    
    // Filter out expired cookies
    const validCookies = cookies.filter(cookie => {
      if (!cookie.expires) return true; // Session cookies
      return cookie.expires * 1000 > Date.now(); // Convert to milliseconds
    });
    
    if (validCookies.length === 0) {
      logger.debug(`All cookies expired for session: ${sessionId}`);
      return false;
    }
    
    await context.addCookies(validCookies);
    logger.info(`Loaded ${validCookies.length} cookies for session: ${sessionId}`);
    
    return true;
  } catch (error) {
    logger.error(`Error loading cookies for session ${sessionId}:`, error);
    return false;
  }
}

/**
 * Get cookies from a context
 */
export async function getCookies(context) {
  try {
    return await context.cookies();
  } catch (error) {
    logger.error('Error getting cookies:', error);
    return [];
  }
}

/**
 * Clear saved cookies for a session
 */
export function clearCookies(sessionId) {
  try {
    const cookieFile = path.join(cookiesDir, `${sessionId}.json`);
    if (fs.existsSync(cookieFile)) {
      fs.unlinkSync(cookieFile);
      logger.info(`Cleared cookies for session: ${sessionId}`);
      return true;
    }
    return false;
  } catch (error) {
    logger.error(`Error clearing cookies for session ${sessionId}:`, error);
    return false;
  }
}

/**
 * List all saved cookie sessions
 */
export function listCookieSessions() {
  try {
    if (!fs.existsSync(cookiesDir)) {
      return [];
    }
    
    const files = fs.readdirSync(cookiesDir);
    return files
      .filter(file => file.endsWith('.json'))
      .map(file => file.replace('.json', ''));
  } catch (error) {
    logger.error('Error listing cookie sessions:', error);
    return [];
  }
}
