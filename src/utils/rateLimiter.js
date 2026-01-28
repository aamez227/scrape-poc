import rateLimit from 'express-rate-limit';
import config from '../config/loader.js';

const delay = parseInt(process.env.RATE_LIMIT_DELAY) || config.scraper.rateLimitDelay;

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

export const scrapeLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10, // Limit each IP to 10 scraping requests per minute
  message: 'Too many scraping requests, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Simple delay function for rate limiting between requests
 */
export function delayRequest(ms = delay) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
