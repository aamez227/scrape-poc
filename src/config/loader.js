import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

let configCache = null;

export function loadConfig() {
  if (configCache) {
    return configCache;
  }

  const configPath = path.join(__dirname, 'default.json');
  const configData = fs.readFileSync(configPath, 'utf8');
  configCache = JSON.parse(configData);
  return configCache;
}

export default loadConfig();
