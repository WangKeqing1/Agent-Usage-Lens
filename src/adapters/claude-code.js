const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');

const { roundCost } = require('../report-data');

const CLAUDE_PRICING_PER_1M = [
  { pattern: /fable/i, input: 10, cacheWrite: 12.5, cacheRead: 1, output: 50 },
  { pattern: /opus/i, input: 5, cacheWrite: 6.25, cacheRead: 0.5, output: 25 },
  { pattern: /sonnet/i, input: 3, cacheWrite: 3.75, cacheRead: 0.3, output: 15 },
  { pattern: /haiku/i, input: 1, cacheWrite: 1.25, cacheRead: 0.1, output: 5 }
];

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

function sumNumericValues(value) {
  if (typeof value === 'number' || typeof value === 'string') {
    return toNumber(value);
  }

  if (Array.isArray(value)) {
    return value.reduce((sum, item) => sum + sumNumericValues(item), 0);
  }

  if (value && typeof value === 'object') {
    return Object.values(value).reduce((sum, item) => sum + sumNumericValues(item), 0);
  }

  return 0;
}

function getCacheCreationInputTokens(usage) {
  if (Object.hasOwn(usage, 'cache_creation_input_tokens')) {
    return toNumber(usage.cache_creation_input_tokens);
  }

  return sumNumericValues(usage.cache_creation);
}

function getClaudePricingForModel(model) {
  const modelName = String(model || '');
  return CLAUDE_PRICING_PER_1M.find((pricing) => pricing.pattern.test(modelName)) || null;
}

function estimateClaudeApiCostUsd({ model, usage }) {
  const pricing = getClaudePricingForModel(model);
  if (!pricing || !usage) {
    return 0;
  }

  const inputTokens = toNumber(usage.input_tokens);
  const cacheWriteTokens = getCacheCreationInputTokens(usage);
  const cacheReadTokens = toNumber(usage.cache_read_input_tokens);
  const outputTokens = toNumber(usage.output_tokens);

  return roundCost(
    (inputTokens / 1000000) * pricing.input +
    (cacheWriteTokens / 1000000) * pricing.cacheWrite +
    (cacheReadTokens / 1000000) * pricing.cacheRead +
    (outputTokens / 1000000) * pricing.output
  );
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
  const model = data.message?.model || data.model;

  if (inputTokens === 0 && outputTokens === 0) {
    return null;
  }

  return {
    timestamp,
    source: 'claude-code',
    inputTokens,
    outputTokens,
    estimatedApiCostUsd: estimateClaudeApiCostUsd({ model, usage }),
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
  CLAUDE_PRICING_PER_1M,
  collectEventsFromDirectory,
  collectEventsFromFile,
  estimateClaudeApiCostUsd,
  findJsonlFiles,
  getClaudePricingForModel,
  parseUsageLine
};
