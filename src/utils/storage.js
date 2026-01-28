import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import config from '../config/loader.js';
import logger from './logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const basePath = process.env.STORAGE_PATH || config.storage.basePath;
const jobsPath = path.resolve(basePath, 'jobs');
const resultsPath = path.resolve(basePath, 'results');
const cookiesPath = path.resolve(basePath, 'cookies');

// Ensure storage directories exist
[basePath, jobsPath, resultsPath, cookiesPath].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
    logger.info(`Created storage directory: ${dir}`);
  }
});

/**
 * Save a scraping job
 */
export function saveJob(jobId, jobData) {
  try {
    const filePath = path.join(jobsPath, `${jobId}.json`);
    fs.writeFileSync(filePath, JSON.stringify(jobData, null, 2));
    logger.debug(`Saved job: ${jobId}`);
    return true;
  } catch (error) {
    logger.error(`Error saving job ${jobId}:`, error);
    throw error;
  }
}

/**
 * Get a scraping job
 */
export function getJob(jobId) {
  try {
    const filePath = path.join(jobsPath, `${jobId}.json`);
    if (!fs.existsSync(filePath)) {
      return null;
    }
    const data = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    logger.error(`Error reading job ${jobId}:`, error);
    return null;
  }
}

/**
 * Update a scraping job
 */
export function updateJob(jobId, updates) {
  try {
    const job = getJob(jobId);
    if (!job) {
      throw new Error(`Job ${jobId} not found`);
    }
    const updatedJob = { ...job, ...updates, updatedAt: new Date().toISOString() };
    saveJob(jobId, updatedJob);
    return updatedJob;
  } catch (error) {
    logger.error(`Error updating job ${jobId}:`, error);
    throw error;
  }
}

/**
 * List all jobs
 */
export function listJobs() {
  try {
    const files = fs.readdirSync(jobsPath);
    return files
      .filter(file => file.endsWith('.json'))
      .map(file => {
        const jobId = file.replace('.json', '');
        return getJob(jobId);
      })
      .filter(job => job !== null)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  } catch (error) {
    logger.error('Error listing jobs:', error);
    return [];
  }
}

/**
 * Save scraping result
 */
export function saveResult(jobId, resultData, format = 'json') {
  try {
    const fileName = `${jobId}.${format}`;
    const filePath = path.join(resultsPath, fileName);
    
    if (format === 'json') {
      fs.writeFileSync(filePath, JSON.stringify(resultData, null, 2));
    } else {
      fs.writeFileSync(filePath, resultData);
    }
    
    logger.debug(`Saved result: ${fileName}`);
    return filePath;
  } catch (error) {
    logger.error(`Error saving result for job ${jobId}:`, error);
    throw error;
  }
}

/**
 * Get result file path
 */
export function getResultPath(jobId, format = 'json') {
  const fileName = `${jobId}.${format}`;
  const filePath = path.join(resultsPath, fileName);
  return fs.existsSync(filePath) ? filePath : null;
}

/**
 * Delete a job and its result
 */
export function deleteJob(jobId) {
  try {
    const jobPath = path.join(jobsPath, `${jobId}.json`);
    if (fs.existsSync(jobPath)) {
      fs.unlinkSync(jobPath);
    }
    
    // Delete result files
    ['json', 'csv'].forEach(format => {
      const resultPath = getResultPath(jobId, format);
      if (resultPath) {
        fs.unlinkSync(resultPath);
      }
    });
    
    logger.info(`Deleted job: ${jobId}`);
    return true;
  } catch (error) {
    logger.error(`Error deleting job ${jobId}:`, error);
    throw error;
  }
}
