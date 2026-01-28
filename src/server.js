import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import swaggerUi from 'swagger-ui-express';
import swaggerJsdoc from 'swagger-jsdoc';
import scrapeRoutes from './routes/scrape.js';
import extractRoutes from './routes/extract.js';
import queryRoutes from './routes/query.js';
import jobsRoutes from './routes/jobs.js';
import logger from './utils/logger.js';
import { closeBrowser } from './services/scraper.js';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Swagger configuration
const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Web Scraping POC with AI Extraction API',
      version: '1.0.0',
      description: 'A comprehensive web scraping API with AI-powered data extraction using Google Gemini',
      contact: {
        name: 'API Support',
      },
    },
    servers: [
      {
        url: `http://localhost:${PORT}`,
        description: 'Development server',
      },
    ],
    tags: [
      { name: 'Scraping', description: 'Web scraping operations' },
      { name: 'Extraction', description: 'AI-powered data extraction' },
      { name: 'Query', description: 'Query scraped data with AI' },
      { name: 'Jobs', description: 'Job management' },
    ],
  },
  apis: ['./src/routes/*.js', './src/server.js'],
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Request logging middleware
app.use((req, res, next) => {
  logger.info(`${req.method} ${req.path}`);
  next();
});

/**
 * @swagger
 * /health:
 *   get:
 *     summary: Health check endpoint
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: Service is healthy
 */
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'scraping-poc',
  });
});

// Swagger UI
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: 'Scraping POC API Documentation',
}));

// API routes
app.use('/api/scrape', scrapeRoutes);
app.use('/api/extract', extractRoutes);
app.use('/api/query', queryRoutes);
app.use('/api/jobs', jobsRoutes);

/**
 * @swagger
 * /:
 *   get:
 *     summary: API information and endpoints
 *     tags: [Info]
 *     responses:
 *       200:
 *         description: API information
 */
app.get('/', (req, res) => {
  res.json({
    name: 'Web Scraping POC with AI Extraction',
    version: '1.0.0',
    description: 'A comprehensive web scraping API with AI-powered data extraction',
    endpoints: {
      health: '/health',
      scrape: {
        start: 'POST /api/scrape',
        status: 'GET /api/scrape/:jobId',
        submitOTP: 'POST /api/scrape/:jobId/otp',
      },
      extract: {
        extract: 'POST /api/extract',
        structured: 'POST /api/extract/structured',
      },
      query: {
        query: 'POST /api/query',
        description: 'Query scraped data with AI prompts',
      },
      jobs: {
        list: 'GET /api/jobs',
        downloadResult: 'GET /api/jobs/:jobId/result/:format',
      },
      docs: {
        swagger: 'GET /api-docs',
        description: 'Interactive API documentation',
      },
    },
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  logger.error('Unhandled error:', err);
  res.status(err.status || 500).json({
    error: 'Internal server error',
    message: err.message || 'An unexpected error occurred',
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Not found',
    message: `Route ${req.method} ${req.path} not found`,
  });
});

// Start server
app.listen(PORT, () => {
  logger.info(`Server running on port ${PORT}`);
  logger.info(`Health check: http://localhost:${PORT}/health`);
  logger.info(`API docs: http://localhost:${PORT}/api-docs`);
  logger.info(`Root endpoint: http://localhost:${PORT}/`);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down gracefully...');
  await closeBrowser();
  process.exit(0);
});

process.on('SIGINT', async () => {
  logger.info('SIGINT received, shutting down gracefully...');
  await closeBrowser();
  process.exit(0);
});

export default app;
