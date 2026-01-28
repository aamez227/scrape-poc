import createCsvWriter from 'csv-writer';
import fs from 'fs';
import path from 'path';
import logger from '../utils/logger.js';

/**
 * Format data as JSON
 */
export function formatAsJSON(data, pretty = true) {
  try {
    return JSON.stringify(data, null, pretty ? 2 : 0);
  } catch (error) {
    logger.error('JSON formatting error:', error);
    throw new Error(`Failed to format as JSON: ${error.message}`);
  }
}

/**
 * Format data as CSV
 */
export async function formatAsCSV(data, filePath = null) {
  try {
    // Handle different data structures
    let records = [];
    
    if (Array.isArray(data)) {
      records = data;
    } else if (typeof data === 'object') {
      // If it's a single object, try to extract array or flatten
      if (data.extracted && Array.isArray(data.extracted)) {
        records = data.extracted;
      } else if (data.data && Array.isArray(data.data)) {
        records = data.data;
      } else {
        // Flatten object to single record
        records = [data];
      }
    } else {
      throw new Error('Data must be an object or array');
    }

    if (records.length === 0) {
      throw new Error('No data to format');
    }

    // Get all unique keys from all records
    const allKeys = new Set();
    records.forEach(record => {
      Object.keys(record).forEach(key => allKeys.add(key));
    });

    const headers = Array.from(allKeys).map(key => ({
      id: key,
      title: key,
    }));

    const csvWriter = createCsvWriter.createObjectCsvWriter({
      path: filePath || path.join(process.cwd(), 'output.csv'),
      header: headers,
    });

    await csvWriter.writeRecords(records);

    if (filePath) {
      logger.info(`CSV file created: ${filePath}`);
      return filePath;
    }

    // If no file path, return CSV string
    const csvLines = [];
    csvLines.push(headers.map(h => h.title).join(','));
    
    records.forEach(record => {
      const values = headers.map(header => {
        const value = record[header.id];
        // Escape commas and quotes in CSV
        if (value === null || value === undefined) {
          return '';
        }
        const stringValue = String(value);
        if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
          return `"${stringValue.replace(/"/g, '""')}"`;
        }
        return stringValue;
      });
      csvLines.push(values.join(','));
    });

    return csvLines.join('\n');
  } catch (error) {
    logger.error('CSV formatting error:', error);
    throw new Error(`Failed to format as CSV: ${error.message}`);
  }
}

/**
 * Format data for console output
 */
export function formatForConsole(data) {
  try {
    if (typeof data === 'string') {
      return data;
    }

    if (Array.isArray(data)) {
      return data.map((item, index) => {
        return `\n[${index + 1}]\n${formatForConsole(item)}`;
      }).join('\n');
    }

    if (typeof data === 'object') {
      const lines = [];
      for (const [key, value] of Object.entries(data)) {
        if (value === null || value === undefined) {
          lines.push(`${key}: (empty)`);
        } else if (typeof value === 'object' && !Array.isArray(value)) {
          lines.push(`${key}:`);
          const nested = formatForConsole(value);
          lines.push(nested.split('\n').map(line => `  ${line}`).join('\n'));
        } else if (Array.isArray(value)) {
          lines.push(`${key}: [${value.length} items]`);
          if (value.length > 0 && typeof value[0] === 'object') {
            value.forEach((item, idx) => {
              lines.push(`  [${idx + 1}]`);
              lines.push(formatForConsole(item).split('\n').map(line => `    ${line}`).join('\n'));
            });
          } else {
            lines.push(`  ${value.join(', ')}`);
          }
        } else {
          const stringValue = String(value);
          // Truncate very long values
          if (stringValue.length > 200) {
            lines.push(`${key}: ${stringValue.substring(0, 200)}...`);
          } else {
            lines.push(`${key}: ${stringValue}`);
          }
        }
      }
      return lines.join('\n');
    }

    return String(data);
  } catch (error) {
    logger.error('Console formatting error:', error);
    return JSON.stringify(data, null, 2);
  }
}

/**
 * Format data based on requested format
 */
export async function formatData(data, format, filePath = null) {
  switch (format.toLowerCase()) {
    case 'json':
      return formatAsJSON(data);
    
    case 'csv':
      return await formatAsCSV(data, filePath);
    
    case 'console':
    case 'text':
      return formatForConsole(data);
    
    default:
      throw new Error(`Unsupported format: ${format}. Supported formats: json, csv, console`);
  }
}
