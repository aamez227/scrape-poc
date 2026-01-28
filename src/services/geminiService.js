import { GoogleGenAI } from '@google/genai';
import logger from '../utils/logger.js';
import config from '../config/loader.js';

let genAI = null;

/**
 * Initialize Gemini AI client
 */
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY environment variable is not set');
  }

  if (!genAI) {
    // The client gets the API key from the environment variable GEMINI_API_KEY
    genAI = new GoogleGenAI({});
    logger.info('Gemini AI client initialized');
  }

  return genAI;
}

/**
 * Extract information from content using Gemini AI
 */
export async function extractWithGemini(content, prompt, options = {}) {
  const {
    model = config.gemini.model,
    temperature = config.gemini.temperature,
    maxTokens = config.gemini.maxTokens,
  } = options;

  try {
    const client = getGeminiClient();
    
    // Prepare the full prompt
    const fullPrompt = `${prompt}\n\nContent to analyze:\n${content.substring(0, 100000)}`; // Limit content size

    logger.info(`Sending request to Gemini API with model: ${model}...`);
    
    // Use the new API structure: ai.models.generateContent()
    const response = await client.models.generateContent({
      model: model,
      contents: fullPrompt,
    });
    
    const text = response.text;

    logger.info('Successfully received response from Gemini API');

    // Try to parse as JSON if possible
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
    } catch (parseError) {
      logger.debug('Response is not JSON, returning as text');
    }

    return {
      extracted: text,
      raw: text,
    };
  } catch (error) {
    logger.error('Gemini API error:', error);
    
    if (error.message.includes('API_KEY')) {
      throw new Error('Invalid or missing Gemini API key');
    }
    
    if (error.message.includes('quota') || error.message.includes('rate limit')) {
      throw new Error('Gemini API rate limit exceeded. Please try again later.');
    }
    
    if (error.message.includes('not found') || error.message.includes('404')) {
      // Try alternative model names
      const alternativeModels = ['gemini-1.5-flash', 'gemini-2.0-flash', 'gemini-1.5-pro'];
      logger.warn(`Model ${model} not found. Available models: ${alternativeModels.join(', ')}`);
      throw new Error(`Gemini model "${model}" not found. Try one of: ${alternativeModels.join(', ')}`);
    }
    
    throw new Error(`Gemini API error: ${error.message}`);
  }
}

/**
 * Extract structured data from scraped content
 */
export async function extractStructuredData(content, extractionPrompt) {
  const defaultPrompt = extractionPrompt || `Extract relevant information from the following content and return it as structured JSON. 
Include all important details like:
- Key facts and data points
- Important dates and numbers
- Names, titles, and entities
- Main topics and themes
- Any other relevant information

Return the data in a well-structured JSON format.`;

  return await extractWithGemini(content, defaultPrompt);
}

/**
 * Summarize content
 */
export async function summarizeContent(content, maxLength = 500) {
  const prompt = `Please provide a concise summary of the following content in approximately ${maxLength} words. 
Focus on the main points and key information.`;

  return await extractWithGemini(content, prompt);
}

/**
 * Answer questions about content
 */
export async function answerQuestion(content, question) {
  const prompt = `Based on the following content, please answer this question: ${question}
Provide a clear and accurate answer based only on the information provided in the content.`;

  return await extractWithGemini(content, prompt);
}
