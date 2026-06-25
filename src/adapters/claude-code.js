const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');

function findJsonlFiles(dirPath, files = []) {
  const entries = fs
    .readdirSync(dirPath, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      findJsonlFiles(fullPath, files);
    } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
      files.push(fullPath);
    }
  }

  return files;
}

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function getCacheCreationInputTokens(usage) {
  if (Object.hasOwn(usage, 'cache_creation_input_tokens')) {
    return toNumber(usage.cache_creation_input_tokens);
  }

  if (typeof usage.cache_creation === 'number') {
    return toNumber(usage.cache_creation);
  }

  if (usage.cache_creation && typeof usage.cache_creation === 'object') {
    return Object.values(usage.cache_creation).reduce((sum, value) => sum + toNumber(value), 0);
  }

  return 0;
}

function parseUsageLine(line) {
  let data;
  try {
    data = JSON.parse(line);
  } catch {
    return null;
  }

  const usage = data.message?.usage || data.usage;
  if (!usage || typeof usage !== 'object') {
    return null;
  }

  const timestamp = new Date(data.timestamp).getTime();
  if (!Number.isFinite(timestamp)) {
    return null;
  }

  const inputTokens =
    toNumber(usage.input_tokens) +
    getCacheCreationInputTokens(usage) +
    toNumber(usage.cache_read_input_tokens);
  const outputTokens = toNumber(usage.output_tokens);

  if (inputTokens === 0 && outputTokens === 0) {
    return null;
  }

  return {
    timestamp,
    source: 'claude-code',
    inputTokens,
    outputTokens,
    estimatedApiCostUsd: 0,
    primaryUsedPercent: null,
    primaryResetsAt: null
  };
}

async function collectEventsFromFile(filePath) {
  const events = [];
  const fileStream = fs.createReadStream(filePath);
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  for await (const line of rl) {
    const event = parseUsageLine(line);
    if (event) {
      events.push(event);
    }
  }

  return events;
}

async function collectEventsFromDirectory(projectsDir) {
  const files = findJsonlFiles(projectsDir);
  const events = [];

  for (const file of files) {
    events.push(...await collectEventsFromFile(file));
  }

  return events.sort((a, b) => a.timestamp - b.timestamp);
}

module.exports = {
  collectEventsFromDirectory,
  collectEventsFromFile,
  findJsonlFiles,
  parseUsageLine
};
