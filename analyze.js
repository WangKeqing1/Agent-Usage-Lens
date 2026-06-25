const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');

const COST_PER_1M_INPUT = 5.0;
const COST_PER_1M_OUTPUT = 15.0;
const DEFAULT_SESSIONS_DIR = 'C:\\Users\\Administrator\\.codex\\sessions';
const DEFAULT_OUTPUT_PATH = 'report-data.js';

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
  const cost =
    (inputTokens / 1000000) * COST_PER_1M_INPUT +
    (outputTokens / 1000000) * COST_PER_1M_OUTPUT;

  return [
    new Date(data.timestamp).getTime(),
    inputTokens,
    outputTokens,
    cost,
    primary.used_percent ?? null,
    primary.resets_at ?? null
  ];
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

  return events.sort((a, b) => a[0] - b[0]);
}

function roundCost(value) {
  return Math.round(value * 1000000) / 1000000;
}

function summarizeEvents(events) {
  const totals = events.reduce(
    (acc, event) => {
      acc.inputTokens += event[1] || 0;
      acc.outputTokens += event[2] || 0;
      acc.estimatedApiCostUsd += event[3] || 0;
      return acc;
    },
    {
      inputTokens: 0,
      outputTokens: 0,
      estimatedApiCostUsd: 0
    }
  );

  return {
    eventCount: events.length,
    firstEventAt: events.length ? new Date(events[0][0]).toISOString() : null,
    lastEventAt: events.length ? new Date(events[events.length - 1][0]).toISOString() : null,
    inputTokens: totals.inputTokens,
    outputTokens: totals.outputTokens,
    totalTokens: totals.inputTokens + totals.outputTokens,
    estimatedApiCostUsd: roundCost(totals.estimatedApiCostUsd)
  };
}

function buildReportData({ events, generatedAt = new Date(), sourceDir }) {
  const sortedEvents = [...events].sort((a, b) => a[0] - b[0]);

  return {
    generatedAt: generatedAt.toISOString(),
    sourceDir,
    pricing: {
      inputPerMillionUsd: COST_PER_1M_INPUT,
      outputPerMillionUsd: COST_PER_1M_OUTPUT
    },
    summary: summarizeEvents(sortedEvents),
    events: sortedEvents
  };
}

function serializeReportData(reportData, { pretty = false } = {}) {
  const json = JSON.stringify(reportData, null, pretty ? 2 : 0);
  return `window.CODEX_REPORT_DATA = ${json};\n`;
}

function parseArgs(argv) {
  const options = {
    sessionsDir: DEFAULT_SESSIONS_DIR,
    outputPath: DEFAULT_OUTPUT_PATH,
    pretty: false
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--sessions') {
      options.sessionsDir = argv[++i];
    } else if (arg === '--output') {
      options.outputPath = argv[++i];
    } else if (arg === '--pretty') {
      options.pretty = true;
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return options;
}

function printHelp() {
  console.log([
    'Usage: node analyze.js [options]',
    '',
    'Options:',
    '  --sessions <path>  Codex sessions directory',
    '  --output <path>    Output data JS file, default: report-data.js',
    '  --pretty           Pretty-print generated data',
    '  -h, --help         Show help'
  ].join('\n'));
}

async function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  if (options.help) {
    printHelp();
    return;
  }

  if (!fs.existsSync(options.sessionsDir)) {
    throw new Error(`Sessions directory not found: ${options.sessionsDir}`);
  }

  console.log(`Scanning directory: ${options.sessionsDir}`);
  const events = await collectEventsFromDirectory(options.sessionsDir);
  const reportData = buildReportData({
    events,
    generatedAt: new Date(),
    sourceDir: options.sessionsDir
  });

  fs.writeFileSync(options.outputPath, serializeReportData(reportData, { pretty: options.pretty }));
  console.log(`Report data written to ${options.outputPath}`);
  console.log(`Events: ${reportData.summary.eventCount}`);
  console.log(`Estimated API cost: $${reportData.summary.estimatedApiCostUsd.toFixed(2)}`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = {
  COST_PER_1M_INPUT,
  COST_PER_1M_OUTPUT,
  DEFAULT_OUTPUT_PATH,
  DEFAULT_SESSIONS_DIR,
  buildReportData,
  collectEventsFromDirectory,
  collectEventsFromFile,
  findJsonlFiles,
  parseArgs,
  parseTokenCountLine,
  serializeReportData,
  summarizeEvents
};
