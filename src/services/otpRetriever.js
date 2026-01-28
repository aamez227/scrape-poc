import Imap from 'imap';
import { simpleParser } from 'mailparser';
import logger from '../utils/logger.js';
import config from '../config/loader.js';

const OTP_PATTERNS = [
  /\b\d{4,8}\b/g, // 4-8 digit codes
  /\b[A-Z0-9]{4,8}\b/g, // Alphanumeric codes
];

/**
 * Extract OTP from email text
 */
function extractOTP(text) {
  for (const pattern of OTP_PATTERNS) {
    const matches = text.match(pattern);
    if (matches) {
      // Prefer longer codes, filter out common non-OTP numbers
      const codes = matches.filter(code => {
        const num = parseInt(code);
        // Filter out years, common numbers
        return !(num >= 1900 && num <= 2100) && code.length >= 4;
      });
      if (codes.length > 0) {
        return codes.sort((a, b) => b.length - a.length)[0];
      }
    }
  }
  return null;
}

/**
 * Retrieve OTP via IMAP
 */
export async function retrieveOTPviaIMAP(emailConfig, options = {}) {
  const {
    host = process.env.IMAP_HOST,
    port = parseInt(process.env.IMAP_PORT) || 993,
    user = process.env.IMAP_USER,
    password = process.env.IMAP_PASSWORD,
    tls = process.env.IMAP_TLS !== 'false',
    mailbox = 'INBOX',
    senderFilter,
    subjectFilter,
    maxWait = config.auth.otpTimeout,
    pollInterval = config.auth.otpPollInterval,
  } = { ...emailConfig, ...options };

  if (!host || !user || !password) {
    throw new Error('IMAP configuration is incomplete. Please provide host, user, and password.');
  }

  return new Promise((resolve, reject) => {
    const imap = new Imap({
      user,
      password,
      host,
      port,
      tls,
      tlsOptions: { rejectUnauthorized: false },
    });

    let startTime = Date.now();
    let checkInterval;

    imap.once('ready', () => {
      logger.info('IMAP connection established');
      
      imap.openBox(mailbox, false, (err, box) => {
        if (err) {
          imap.end();
          return reject(err);
        }

        const checkForOTP = () => {
          if (Date.now() - startTime > maxWait) {
            clearInterval(checkInterval);
            imap.end();
            return reject(new Error('OTP timeout: No OTP email received within the timeout period'));
          }

          // Search for recent emails
          const searchCriteria = ['UNSEEN', ['SINCE', new Date(Date.now() - maxWait)]];
          
          if (senderFilter) {
            searchCriteria.push(['FROM', senderFilter]);
          }
          if (subjectFilter) {
            searchCriteria.push(['SUBJECT', subjectFilter]);
          }

          imap.search(searchCriteria, (err, results) => {
            if (err) {
              logger.error('IMAP search error:', err);
              return;
            }

            if (!results || results.length === 0) {
              return; // No emails found yet, will retry
            }

            // Get the most recent email
            const fetch = imap.fetch(results.slice(-1), { bodies: '' });
            
            fetch.on('message', (msg, seqno) => {
              msg.on('body', (stream) => {
                simpleParser(stream, async (err, parsed) => {
                  if (err) {
                    logger.error('Email parsing error:', err);
                    return;
                  }

                  const text = parsed.text || parsed.html || '';
                  const otp = extractOTP(text);

                  if (otp) {
                    clearInterval(checkInterval);
                    imap.end();
                    logger.info(`OTP retrieved via IMAP: ${otp}`);
                    resolve(otp);
                  }
                });
              });
            });

            fetch.once('error', (err) => {
              logger.error('IMAP fetch error:', err);
            });
          });
        };

        // Check immediately, then poll
        checkForOTP();
        checkInterval = setInterval(checkForOTP, pollInterval);
      });
    });

    imap.once('error', (err) => {
      clearInterval(checkInterval);
      reject(err);
    });

    imap.connect();
  });
}

/**
 * Store for manual OTP submissions
 */
const manualOTPStore = new Map();

/**
 * Store OTP for manual retrieval
 */
export function storeManualOTP(jobId, otp) {
  manualOTPStore.set(jobId, {
    otp,
    timestamp: Date.now(),
  });
  logger.info(`Stored manual OTP for job ${jobId}`);
}

/**
 * Retrieve manual OTP (with timeout)
 */
export function retrieveManualOTP(jobId, maxWait = config.auth.otpTimeout) {
  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    
    const checkOTP = () => {
      const stored = manualOTPStore.get(jobId);
      
      if (stored) {
        manualOTPStore.delete(jobId);
        resolve(stored.otp);
        return;
      }

      if (Date.now() - startTime > maxWait) {
        manualOTPStore.delete(jobId);
        reject(new Error('OTP timeout: No manual OTP provided within the timeout period'));
        return;
      }

      setTimeout(checkOTP, config.auth.otpPollInterval);
    };

    checkOTP();
  });
}

/**
 * Clear stored OTP
 */
export function clearManualOTP(jobId) {
  manualOTPStore.delete(jobId);
}
