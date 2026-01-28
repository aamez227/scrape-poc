import express from 'express';
import path from 'path';
import { getJob, listJobs, getResultPath, saveResult } from '../utils/storage.js';
import { formatData } from '../services/dataFormatter.js';
import logger from '../utils/logger.js';

const router = express.Router();

/**
 * @swagger
 * /api/jobs:
 *   get:
 *     summary: List all scraping jobs with status
 *     tags: [Jobs]
 *     responses:
 *       200:
 *         description: List of all jobs
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 count:
 *                   type: number
 *                 jobs:
 *                   type: array
 *                   items:
 *                     type: object
 */
router.get('/', async (req, res) => {
  try {
    const jobs = listJobs();
    res.json({
      count: jobs.length,
      jobs: jobs.map(job => ({
        jobId: job.jobId,
        urls: job.urls,
        status: job.status,
        createdAt: job.createdAt,
        updatedAt: job.updatedAt,
        completedAt: job.completedAt,
        failedAt: job.failedAt,
        error: job.error,
      })),
    });
  } catch (error) {
    logger.error('Error listing jobs:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * @swagger
 * /api/jobs/{jobId}/result/{format}:
 *   get:
 *     summary: Download scraping result in specified format
 *     tags: [Jobs]
 *     parameters:
 *       - in: path
 *         name: jobId
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: format
 *         required: true
 *         schema:
 *           type: string
 *           enum: [json, csv]
 *     responses:
 *       200:
 *         description: Result file
 *       404:
 *         description: Job not found
 *       400:
 *         description: Job not completed or invalid format
 */
router.get('/:jobId/result/:format', async (req, res) => {
  try {
    const { jobId, format } = req.params;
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
        message: `Job is in ${job.status} status`,
      });
    }

    if (!['json', 'csv'].includes(format.toLowerCase())) {
      return res.status(400).json({
        error: 'Invalid format',
        message: 'Format must be "json" or "csv"',
      });
    }

    let resultPath = getResultPath(jobId, format);
    
    // Generate result file if it doesn't exist
    if (!resultPath) {
      const formatted = await formatData(job.results, format);
      
      if (format === 'csv') {
        // CSV formatter returns file path when filePath is provided
        // We need to save it properly
        const tempPath = path.join(process.cwd(), 'storage', 'results', `${jobId}.csv`);
        resultPath = await formatData(job.results, format, tempPath);
      } else {
        // For JSON, parse and save
        const jsonData = typeof formatted === 'string' ? JSON.parse(formatted) : formatted;
        resultPath = saveResult(jobId, jsonData, format);
      }
    }

    if (!resultPath) {
      return res.status(500).json({
        error: 'Failed to generate result file',
      });
    }

    // Ensure absolute path
    const absolutePath = path.isAbsolute(resultPath) ? resultPath : path.resolve(resultPath);

    // Set appropriate content type
    const contentType = format === 'json' ? 'application/json' : 'text/csv';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${jobId}.${format}"`);

    // Send file
    res.sendFile(absolutePath, (err) => {
      if (err) {
        logger.error('Error sending file:', err);
        if (!res.headersSent) {
          res.status(500).json({
            error: 'Error sending file',
            message: err.message,
          });
        }
      }
    });
  } catch (error) {
    logger.error('Error getting result:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error.message,
    });
  }
});

export default router;
