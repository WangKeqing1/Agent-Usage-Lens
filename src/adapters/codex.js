const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');

const {
  COST_PER_1M_INPUT,
  COST_PER_1M_OUTPUT,
  compactUsageEvent,
  roundCost,
  usageEventFromCompact
} = require('../report-data');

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

function parseTokenCountLine(line) {
  let data;
  try {
    data = JSON.parse(line);
  } catch {
    return null;
  }

  if (data.type !== 'event_msg' || data.payload?.type !== 'token_count') {
    return null;
  }

  const usage = data.payload.info?.last_token_usage;
  const primary = data.payload.rate_limits?.primary;
  if (!usage || !primary) {
    return null;
  }

  const inputTokens = usage.input_tokens || 0;
  const outputTokens = usage.output_tokens || 0;
  const estimatedApiCostUsd = roundCost(
    (inputTokens / 1000000) * COST_PER_1M_INPUT +
    (outputTokens / 1000000) * COST_PER_1M_OUTPUT
  );

  return {
    timestamp: new Date(data.timestamp).getTime(),
    source: 'codex',
    inputTokens,
    outputTokens,
    estimatedApiCostUsd,
    primaryUsedPercent: primary.used_percent ?? null,
    primaryResetsAt: primary.resets_at ?? null
  };
}

async function collectEventsFromFile(filePath) {
  const events = [];
  const fileStream = fs.createReadStream(filePath);
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  for await (const line of rl) {
    const event = parseTokenCountLine(line);
    if (event) {
      events.push(event);
    }
  }

  return events;
}

async function collectEventsFromDirectory(sessionsDir) {
  const files = findJsonlFiles(sessionsDir);
  const events = [];

  for (const file of files) {
    events.push(...await collectEventsFromFile(file));
  }

  return events.sort((a, b) => a.timestamp - b.timestamp);
}

module.exports = {
  collectEventsFromDirectory,
  collectEventsFromFile,
  compactUsageEvent,
  findJsonlFiles,
  parseTokenCountLine,
  usageEventFromCompact
};
