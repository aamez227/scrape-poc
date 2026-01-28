import express from 'express';
import { getJob } from '../utils/storage.js';
import { extractWithGemini } from '../services/geminiService.js';
import logger from '../utils/logger.js';
import { apiLimiter } from '../utils/rateLimiter.js';

const router = express.Router();

/**
 * @swagger
 * /api/query:
 *   post:
 *     summary: Query scraped data using Gemini AI with a custom prompt
 *     description: Takes a jobId and prompt, fetches the scraped data from that job, and uses Gemini AI to answer questions based on the scraped content
 *     tags: [Query]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - jobId
 *               - prompt
 *             properties:
 *               jobId:
 *                 type: string
 *                 example: "9e6a9ac4-9c06-415c-a6b2-a2222cf3035c"
 *                 description: Job ID from a completed scraping job
 *               prompt:
 *                 type: string
 *                 example: "What APIs are listed on this page? Extract all API names and their IDs."
 *                 description: Question or prompt to ask about the scraped data
 *               options:
 *                 type: object
 *                 description: Optional Gemini API options
 *     responses:
 *       200:
 *         description: Query successful
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 jobId:
 *                   type: string
 *                 prompt:
 *                   type: string
 *                 response:
 *                   type: object
 *                 sources:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       url:
 *                         type: string
 *                       title:
 *                         type: string
 *       400:
 *         description: Bad request (missing jobId or prompt, or job not completed)
 *       404:
 *         description: Job not found
 *       500:
 *         description: Internal server error
 */
router.post('/', apiLimiter, async (req, res) => {
  try {
    const { jobId, prompt, options = {} } = req.body;

    if (!jobId) {
      return res.status(400).json({
        error: 'Job ID required',
        message: 'Please provide "jobId" in the request body',
      });
    }

    if (!prompt) {
      return res.status(400).json({
        error: 'Prompt required',
        message: 'Please provide "prompt" in the request body',
      });
    }

    // Get the scraping job
    const job = getJob(jobId);
    if (!job) {
      return res.status(404).json({
        error: 'Job not found',
        message: `Job with ID ${jobId} does not exist`,
      });
    }

    if (job.status !== 'completed') {
      return res.status(400).json({
        error: 'Job not completed',
        message: `Job is in ${job.status} status. Please wait for the job to complete.`,
      });
    }

    if (!job.results || job.results.length === 0) {
      return res.status(400).json({
        error: 'No scraped data available',
        message: 'The job completed but has no results to query',
      });
    }

    // Extract text content from scraped results
    const scrapedContent = job.results
      .map(result => {
        if (result.text) {
          return `URL: ${result.url}\n\n${result.text}`;
        }
        return null;
      })
      .filter(Boolean)
      .join('\n\n---\n\n');

    if (!scrapedContent) {
      return res.status(400).json({
        error: 'No text content available',
        message: 'The scraped data does not contain extractable text content',
      });
    }

    logger.info(`Querying scraped data from job ${jobId} with prompt: ${prompt.substring(0, 100)}...`);

    // Use Gemini AI to answer the prompt based on scraped content
    const response = await extractWithGemini(scrapedContent, prompt, options);

    res.json({
      success: true,
      jobId,
      prompt,
      response,
      sources: job.results.map(r => ({
        url: r.url,
        title: r.title,
      })),
    });
  } catch (error) {
    logger.error('Error querying scraped data:', error);
    res.status(500).json({
      error: 'Query failed',
      message: error.message,
    });
  }
});

export default router;
