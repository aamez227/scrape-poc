import express from 'express';
import { extractWithGemini, extractStructuredData } from '../services/geminiService.js';
import { formatData } from '../services/dataFormatter.js';
import logger from '../utils/logger.js';
import { apiLimiter } from '../utils/rateLimiter.js';

const router = express.Router();

/**
 * @swagger
 * /api/extract:
 *   post:
 *     summary: Extract information from content using Gemini AI
 *     tags: [Extraction]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - content
 *               - prompt
 *             properties:
 *               content:
 *                 type: string
 *                 description: Content to analyze
 *               prompt:
 *                 type: string
 *                 description: Extraction prompt
 *               outputFormat:
 *                 type: string
 *                 enum: [json, csv, console]
 *                 default: json
 *               options:
 *                 type: object
 *     responses:
 *       200:
 *         description: Extraction successful
 *       400:
 *         description: Bad request
 */
router.post('/', apiLimiter, async (req, res) => {
  try {
    const { content, prompt, outputFormat = 'json', options = {} } = req.body;

    if (!content) {
      return res.status(400).json({
        error: 'Content required',
        message: 'Please provide "content" in the request body',
      });
    }

    if (!prompt) {
      return res.status(400).json({
        error: 'Prompt required',
        message: 'Please provide "prompt" in the request body',
      });
    }

    logger.info('Starting AI extraction...');

    // Extract data using Gemini
    const extractedData = await extractWithGemini(content, prompt, options);

    // Format output based on requested format
    let formattedOutput;
    if (outputFormat === 'csv') {
      const csvPath = await formatData(extractedData, 'csv');
      formattedOutput = csvPath;
    } else {
      formattedOutput = await formatData(extractedData, outputFormat);
    }

    res.json({
      success: true,
      extracted: extractedData,
      formatted: formattedOutput,
      format: outputFormat,
    });
  } catch (error) {
    logger.error('Error in extraction:', error);
    res.status(500).json({
      error: 'Extraction failed',
      message: error.message,
    });
  }
});

/**
 * @swagger
 * /api/extract/structured:
 *   post:
 *     summary: Extract structured data from content
 *     tags: [Extraction]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - content
 *             properties:
 *               content:
 *                 type: string
 *               extractionPrompt:
 *                 type: string
 *               outputFormat:
 *                 type: string
 *                 enum: [json, csv]
 *                 default: json
 *     responses:
 *       200:
 *         description: Structured extraction successful
 */
router.post('/structured', apiLimiter, async (req, res) => {
  try {
    const { content, extractionPrompt, outputFormat = 'json' } = req.body;

    if (!content) {
      return res.status(400).json({
        error: 'Content required',
        message: 'Please provide "content" in the request body',
      });
    }

    logger.info('Starting structured data extraction...');

    const extractedData = await extractStructuredData(content, extractionPrompt);
    const formattedOutput = await formatData(extractedData, outputFormat);

    res.json({
      success: true,
      data: extractedData,
      formatted: formattedOutput,
      format: outputFormat,
    });
  } catch (error) {
    logger.error('Error in structured extraction:', error);
    res.status(500).json({
      error: 'Structured extraction failed',
      message: error.message,
    });
  }
});

export default router;
