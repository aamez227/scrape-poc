import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { scrapePage } from '../services/scraper.js';
import { saveJob, getJob, updateJob, saveResult } from '../utils/storage.js';
import { storeManualOTP } from '../services/authHandler.js';
import logger from '../utils/logger.js';
import { scrapeLimiter } from '../utils/rateLimiter.js';

const router = express.Router();

/**
 * @swagger
 * /api/scrape:
 *   post:
 *     summary: Start a new web scraping job
 *     tags: [Scraping]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - url
 *             properties:
 *               url:
 *                 type: string
 *                 example: "https://example.com"
 *                 description: Single URL to scrape
 *               urls:
 *                 type: array
 *                 items:
 *                   type: string
 *                 description: Multiple URLs to scrape
 *               authConfig:
 *                 type: object
 *                 properties:
 *                   type:
 *                     type: string
 *                     enum: [username_password, email_otp]
 *                   credentials:
 *                     type: object
 *               options:
 *                 type: object
 *                 properties:
 *                   sessionId:
 *                     type: string
 *                     description: Session ID for cookie persistence
 *     responses:
 *       202:
 *         description: Scraping job started
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 jobId:
 *                   type: string
 *                 status:
 *                   type: string
 *                 message:
 *                   type: string
 *       400:
 *         description: Bad request
 */
router.post('/', scrapeLimiter, async (req, res) => {
  try {
    const { url, urls, authConfig, options = {} } = req.body;

    if (!url && !urls) {
      return res.status(400).json({
        error: 'URL or URLs are required',
        message: 'Please provide either "url" (single) or "urls" (array) in the request body',
      });
    }

    const jobId = uuidv4();
    const targetUrls = urls || [url];

    // Validate URLs
    for (const targetUrl of targetUrls) {
      try {
        new URL(targetUrl);
      } catch {
        return res.status(400).json({
          error: 'Invalid URL',
          message: `"${targetUrl}" is not a valid URL`,
        });
      }
    }

    // Create job record
    const job = {
      jobId,
      urls: targetUrls,
      authConfig,
      options,
      status: 'pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    saveJob(jobId, job);

    // Start scraping asynchronously
    scrapePage(targetUrls[0], { ...options, authConfig, jobId })
      .then(async (result) => {
        // Handle multiple URLs if provided
        let results = [result];
        if (targetUrls.length > 1) {
          const { scrapePages } = await import('../services/scraper.js');
          results = await scrapePages(targetUrls.slice(1), { ...options, authConfig, jobId });
        }

        const updatedJob = {
          ...job,
          status: 'completed',
          results,
          completedAt: new Date().toISOString(),
        };

        updateJob(jobId, updatedJob);
        saveResult(jobId, results);

        logger.info(`Job ${jobId} completed successfully`);
      })
      .catch((error) => {
        const updatedJob = {
          ...job,
          status: 'failed',
          error: error.message,
          failedAt: new Date().toISOString(),
        };

        updateJob(jobId, updatedJob);
        logger.error(`Job ${jobId} failed:`, error);
      });

    res.status(202).json({
      jobId,
      status: 'pending',
      message: 'Scraping job started',
      urls: targetUrls,
    });
  } catch (error) {
    logger.error('Error starting scrape job:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * @swagger
 * /api/scrape/{jobId}:
 *   get:
 *     summary: Get scraping job status and result
 *     tags: [Scraping]
 *     parameters:
 *       - in: path
 *         name: jobId
 *         required: true
 *         schema:
 *           type: string
 *         description: Job ID
 *     responses:
 *       200:
 *         description: Job details
 *       404:
 *         description: Job not found
 */
router.get('/:jobId', async (req, res) => {
  try {
    const { jobId } = req.params;
    const job = getJob(jobId);

    if (!job) {
      return res.status(404).json({
        error: 'Job not found',
        message: `Job with ID ${jobId} does not exist`,
      });
    }

    res.json(job);
  } catch (error) {
    logger.error('Error getting job:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * @swagger
 * /api/scrape/{jobId}/otp:
 *   post:
 *     summary: Submit OTP manually for email/OTP authentication
 *     tags: [Scraping]
 *     parameters:
 *       - in: path
 *         name: jobId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - otp
 *             properties:
 *               otp:
 *                 type: string
 *                 example: "123456"
 *     responses:
 *       200:
 *         description: OTP received
 *       404:
 *         description: Job not found
 */
router.post('/:jobId/otp', async (req, res) => {
  try {
    const { jobId } = req.params;
    const { otp } = req.body;

    if (!otp) {
      return res.status(400).json({
        error: 'OTP required',
        message: 'Please provide "otp" in the request body',
      });
    }

    const job = getJob(jobId);
    if (!job) {
      return res.status(404).json({
        error: 'Job not found',
        message: `Job with ID ${jobId} does not exist`,
      });
    }

    if (job.status !== 'pending') {
      return res.status(400).json({
        error: 'Invalid job status',
        message: `Job is in ${job.status} status, cannot accept OTP`,
      });
    }

    storeManualOTP(jobId, otp);

    res.json({
      success: true,
      message: 'OTP received and stored',
      jobId,
    });
  } catch (error) {
    logger.error('Error storing OTP:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error.message,
    });
  }
});


export default router;
