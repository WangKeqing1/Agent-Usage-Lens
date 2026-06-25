# Agent Usage Lens Local Observer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert Agent Usage Lens into a CLI-first local observer that scans Codex logs, generates a single HTML report with embedded data, and exposes terminal `status` plus a safe `watch` placeholder.

**Architecture:** Split the current monolithic `analyze.js` into focused CommonJS modules under `src/`: a Codex adapter, report-data normalization, status snapshot helpers, HTML generation, path detection, and CLI orchestration. Keep `report.html` as the visual template, but make generated reports inject `window.CODEX_REPORT_DATA` directly instead of depending on `report-data.js`.

**Tech Stack:** Node.js CommonJS, built-in `node:test`, static HTML/CSS/JS, ECharts/Tailwind/Lucide via existing CDN usage.

---

## File Structure

- Create `src/adapters/codex.js`: Codex JSONL discovery, line parsing, file collection, and conversion between named usage events and compact dashboard rows.
- Create `src/report-data.js`: pricing constants, report summary, report data builder, and browser serialization.
- Create `src/status.js`: latest quota snapshot extraction and human-readable status formatting.
- Create `src/paths.js`: Codex default session path detection and explicit path resolution.
- Create `src/report-html.js`: read the report template, remove the `report-data.js` script tag, and inject embedded report data.
- Create `src/cli.js`: command parsing and orchestration for `report`, `status`, and `watch`.
- Modify `analyze.js`: keep it as a compatibility wrapper that delegates to `src/cli.js` and re-exports existing public helpers.
- Modify `report.html`: add Agent Usage Lens product frame, data source placeholders, usage hint panel, and generated-report-friendly empty messages.
- Modify `README.md`: document the local-first trust model and commands.
- Add tests under `test/`: adapter, report-data, status, paths, report-html, and CLI behavior.

---

### Task 1: Extract Codex Adapter and Report Data Modules

**Files:**
- Create: `src/adapters/codex.js`
- Create: `src/report-data.js`
- Modify: `analyze.js`
- Modify: `test/analyze.test.js`
- Create: `test/codex-adapter.test.js`
- Create: `test/report-data.test.js`

- [ ] **Step 1: Write failing Codex adapter tests**

Create `test/codex-adapter.test.js` with:

```js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const {
  COST_PER_1M_INPUT,
  COST_PER_1M_OUTPUT
} = require('../src/report-data');

const {
  compactUsageEvent,
  findJsonlFiles,
  parseTokenCountLine,
  usageEventFromCompact
} = require('../src/adapters/codex');

function makeTokenEvent(overrides = {}) {
  const primary = Object.hasOwn(overrides, 'primary')
    ? overrides.primary
    : {
      used_percent: 42,
      resets_at: 1782359349
    };

  return JSON.stringify({
    timestamp: overrides.timestamp || '2026-06-25T02:00:00.000Z',
    type: 'event_msg',
    payload: {
      type: 'token_count',
      info: {
        last_token_usage: {
          input_tokens: overrides.inputTokens ?? 1000000,
          output_tokens: overrides.outputTokens ?? 1000000,
          total_tokens: overrides.totalTokens ?? 2000000
        }
      },
      rate_limits: {
        primary
      }
    }
  });
}

test('parseTokenCountLine returns a named Codex usage event', () => {
  assert.deepEqual(parseTokenCountLine(makeTokenEvent()), {
    timestamp: Date.parse('2026-06-25T02:00:00.000Z'),
    source: 'codex',
    inputTokens: 1000000,
    outputTokens: 1000000,
    estimatedApiCostUsd: COST_PER_1M_INPUT + COST_PER_1M_OUTPUT,
    primaryUsedPercent: 42,
    primaryResetsAt: 1782359349
  });
});

test('parseTokenCountLine skips malformed and irrelevant lines', () => {
  assert.equal(parseTokenCountLine('{bad json'), null);
  assert.equal(parseTokenCountLine(JSON.stringify({ type: 'event_msg', payload: { type: 'other' } })), null);
  assert.equal(parseTokenCountLine(makeTokenEvent({ primary: null })), null);
});

test('compactUsageEvent preserves the existing dashboard row shape', () => {
  const event = parseTokenCountLine(makeTokenEvent());

  assert.deepEqual(compactUsageEvent(event), [
    Date.parse('2026-06-25T02:00:00.000Z'),
    1000000,
    1000000,
    COST_PER_1M_INPUT + COST_PER_1M_OUTPUT,
    42,
    1782359349
  ]);
});

test('usageEventFromCompact restores a named event from dashboard rows', () => {
  assert.deepEqual(usageEventFromCompact([
    Date.parse('2026-06-25T02:00:00.000Z'),
    12,
    34,
    0.00057,
    80,
    1782359349
  ]), {
    timestamp: Date.parse('2026-06-25T02:00:00.000Z'),
    source: 'codex',
    inputTokens: 12,
    outputTokens: 34,
    estimatedApiCostUsd: 0.00057,
    primaryUsedPercent: 80,
    primaryResetsAt: 1782359349
  });
});

test('findJsonlFiles recursively finds jsonl files in deterministic path order', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-usage-lens-'));
  const nested = path.join(dir, 'nested');
  fs.mkdirSync(nested);
  fs.writeFileSync(path.join(dir, 'b.jsonl'), '');
  fs.writeFileSync(path.join(nested, 'a.jsonl'), '');
  fs.writeFileSync(path.join(dir, 'ignore.txt'), '');

  assert.deepEqual(
    findJsonlFiles(dir).map((file) => path.relative(dir, file).replaceAll(path.sep, '/')),
    ['b.jsonl', 'nested/a.jsonl']
  );
});
```

- [ ] **Step 2: Write failing report-data tests**

Create `test/report-data.test.js` with:

```js
const assert = require('node:assert/strict');
const test = require('node:test');

const {
  buildReportData,
  serializeReportData,
  summarizeEvents
} = require('../src/report-data');

test('summarizeEvents computes counts, ranges, tokens, and cost from named events', () => {
  const events = [
    {
      timestamp: Date.parse('2026-06-24T01:00:00.000Z'),
      source: 'codex',
      inputTokens: 10,
      outputTokens: 5,
      estimatedApiCostUsd: 0.000125,
      primaryUsedPercent: 10,
      primaryResetsAt: 1
    },
    {
      timestamp: Date.parse('2026-06-25T01:00:00.000Z'),
      source: 'codex',
      inputTokens: 20,
      outputTokens: 7,
      estimatedApiCostUsd: 0.000205,
      primaryUsedPercent: 20,
      primaryResetsAt: 1
    }
  ];

  assert.deepEqual(summarizeEvents(events), {
    eventCount: 2,
    firstEventAt: '2026-06-24T01:00:00.000Z',
    lastEventAt: '2026-06-25T01:00:00.000Z',
    inputTokens: 30,
    outputTokens: 12,
    totalTokens: 42,
    estimatedApiCostUsd: 0.00033
  });
});

test('buildReportData sorts named events and emits compact dashboard rows', () => {
  const events = [
    {
      timestamp: Date.parse('2026-06-25T01:00:00.000Z'),
      source: 'codex',
      inputTokens: 20,
      outputTokens: 7,
      estimatedApiCostUsd: 0.000205,
      primaryUsedPercent: 20,
      primaryResetsAt: 1
    },
    {
      timestamp: Date.parse('2026-06-24T01:00:00.000Z'),
      source: 'codex',
      inputTokens: 10,
      outputTokens: 5,
      estimatedApiCostUsd: 0.000125,
      primaryUsedPercent: 10,
      primaryResetsAt: 1
    }
  ];

  const report = buildReportData({
    events,
    generatedAt: new Date('2026-06-25T03:00:00.000Z'),
    sourceDir: 'C:\\Users\\Administrator\\.codex\\sessions'
  });

  assert.equal(report.generatedAt, '2026-06-25T03:00:00.000Z');
  assert.equal(report.sourceDir, 'C:\\Users\\Administrator\\.codex\\sessions');
  assert.equal(report.sourceType, 'codex');
  assert.equal(report.summary.eventCount, 2);
  assert.deepEqual(report.events[0], [
    Date.parse('2026-06-24T01:00:00.000Z'),
    10,
    5,
    0.000125,
    10,
    1
  ]);
});

test('serializeReportData emits a window assignment that can run in a browser', () => {
  const report = buildReportData({
    events: [],
    generatedAt: new Date('2026-06-25T03:00:00.000Z'),
    sourceDir: 'sessions'
  });

  const output = serializeReportData(report, { pretty: false });

  assert.match(output, /^window\.CODEX_REPORT_DATA = /);
  assert.match(output, /;\n$/);
  assert.doesNotThrow(() => new Function('window', output)({}));
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run:

```powershell
node --test test/codex-adapter.test.js test/report-data.test.js
```

Expected: FAIL with module-not-found errors for `../src/adapters/codex` and `../src/report-data`.

- [ ] **Step 4: Implement `src/adapters/codex.js`**

Create `src/adapters/codex.js`:

```js
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');

const {
  COST_PER_1M_INPUT,
  COST_PER_1M_OUTPUT,
  roundCost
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

function compactUsageEvent(event) {
  return [
    event.timestamp,
    event.inputTokens || 0,
    event.outputTokens || 0,
    event.estimatedApiCostUsd || 0,
    event.primaryUsedPercent ?? null,
    event.primaryResetsAt ?? null
  ];
}

function usageEventFromCompact(row) {
  return {
    timestamp: row[0],
    source: 'codex',
    inputTokens: row[1] || 0,
    outputTokens: row[2] || 0,
    estimatedApiCostUsd: row[3] || 0,
    primaryUsedPercent: row[4] ?? null,
    primaryResetsAt: row[5] ?? null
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
```

- [ ] **Step 5: Implement `src/report-data.js`**

Create `src/report-data.js`:

```js
const COST_PER_1M_INPUT = 5.0;
const COST_PER_1M_OUTPUT = 15.0;

function roundCost(value) {
  return Math.round(value * 1000000) / 1000000;
}

function compactUsageEvent(event) {
  return [
    event.timestamp,
    event.inputTokens || 0,
    event.outputTokens || 0,
    event.estimatedApiCostUsd || 0,
    event.primaryUsedPercent ?? null,
    event.primaryResetsAt ?? null
  ];
}

function usageEventFromCompact(row) {
  return {
    timestamp: row[0],
    source: 'codex',
    inputTokens: row[1] || 0,
    outputTokens: row[2] || 0,
    estimatedApiCostUsd: row[3] || 0,
    primaryUsedPercent: row[4] ?? null,
    primaryResetsAt: row[5] ?? null
  };
}

function normalizeEvent(event) {
  if (Array.isArray(event)) {
    return usageEventFromCompact(event);
  }

  return {
    timestamp: event.timestamp,
    source: event.source || 'codex',
    inputTokens: event.inputTokens || 0,
    outputTokens: event.outputTokens || 0,
    estimatedApiCostUsd: event.estimatedApiCostUsd || 0,
    primaryUsedPercent: event.primaryUsedPercent ?? null,
    primaryResetsAt: event.primaryResetsAt ?? null
  };
}

function summarizeEvents(events) {
  const normalized = events.map(normalizeEvent).sort((a, b) => a.timestamp - b.timestamp);
  const totals = normalized.reduce(
    (acc, event) => {
      acc.inputTokens += event.inputTokens || 0;
      acc.outputTokens += event.outputTokens || 0;
      acc.estimatedApiCostUsd += event.estimatedApiCostUsd || 0;
      return acc;
    },
    {
      inputTokens: 0,
      outputTokens: 0,
      estimatedApiCostUsd: 0
    }
  );

  return {
    eventCount: normalized.length,
    firstEventAt: normalized.length ? new Date(normalized[0].timestamp).toISOString() : null,
    lastEventAt: normalized.length ? new Date(normalized[normalized.length - 1].timestamp).toISOString() : null,
    inputTokens: totals.inputTokens,
    outputTokens: totals.outputTokens,
    totalTokens: totals.inputTokens + totals.outputTokens,
    estimatedApiCostUsd: roundCost(totals.estimatedApiCostUsd)
  };
}

function buildReportData({ events, generatedAt = new Date(), sourceDir, sourceType = 'codex' }) {
  const sortedEvents = events
    .map(normalizeEvent)
    .sort((a, b) => a.timestamp - b.timestamp);

  return {
    generatedAt: generatedAt.toISOString(),
    sourceType,
    sourceDir,
    pricing: {
      inputPerMillionUsd: COST_PER_1M_INPUT,
      outputPerMillionUsd: COST_PER_1M_OUTPUT
    },
    summary: summarizeEvents(sortedEvents),
    events: sortedEvents.map(compactUsageEvent)
  };
}

function serializeReportData(reportData, { pretty = false } = {}) {
  const json = JSON.stringify(reportData, null, pretty ? 2 : 0);
  return `window.CODEX_REPORT_DATA = ${json};\n`;
}

module.exports = {
  COST_PER_1M_INPUT,
  COST_PER_1M_OUTPUT,
  buildReportData,
  compactUsageEvent,
  normalizeEvent,
  roundCost,
  serializeReportData,
  summarizeEvents,
  usageEventFromCompact
};
```

- [ ] **Step 6: Re-export conversion helpers from the Codex adapter**

Update the top of `src/adapters/codex.js` so it imports the conversion helpers from `src/report-data.js`:

```js
const {
  COST_PER_1M_INPUT,
  COST_PER_1M_OUTPUT,
  compactUsageEvent,
  roundCost,
  usageEventFromCompact
} = require('../report-data');
```

Final rule:

- `src/adapters/codex.js` imports constants and `roundCost` from `src/report-data.js`.
- `src/report-data.js` must not import `src/adapters/codex.js`.
- `src/report-data.js` defines `compactUsageEvent` and `usageEventFromCompact`.
- `src/adapters/codex.js` re-exports those conversion helpers for backward-compatible tests.

- [ ] **Step 7: Modify `analyze.js` compatibility exports**

Replace the implementation body in `analyze.js` with a compatibility wrapper:

```js
const {
  DEFAULT_OUTPUT_PATH,
  DEFAULT_SESSIONS_DIR,
  main,
  parseArgs
} = require('./src/cli');

const {
  collectEventsFromDirectory,
  collectEventsFromFile,
  findJsonlFiles,
  parseTokenCountLine
} = require('./src/adapters/codex');

const {
  COST_PER_1M_INPUT,
  COST_PER_1M_OUTPUT,
  buildReportData,
  serializeReportData,
  summarizeEvents
} = require('./src/report-data');

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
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
  main,
  parseArgs,
  parseTokenCountLine,
  serializeReportData,
  summarizeEvents
};
```

This will fail until `src/cli.js` exists in Task 2; do not commit after this step yet.

- [ ] **Step 8: Run module tests**

Run:

```powershell
node --test test/codex-adapter.test.js test/report-data.test.js
```

Expected: PASS.

---

### Task 2: Add Path Detection and CLI Argument Parsing

**Files:**
- Create: `src/paths.js`
- Create: `src/cli.js`
- Create: `test/paths.test.js`
- Create: `test/cli.test.js`
- Modify: `test/analyze.test.js`

- [ ] **Step 1: Write failing path detection tests**

Create `test/paths.test.js`:

```js
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const {
  getDefaultCodexSessionsDir,
  resolveSessionsDir
} = require('../src/paths');

test('getDefaultCodexSessionsDir uses USERPROFILE on Windows', () => {
  assert.equal(
    getDefaultCodexSessionsDir({
      platform: 'win32',
      env: { USERPROFILE: 'C:\\Users\\Ada' },
      homedir: () => 'ignored'
    }),
    'C:\\Users\\Ada\\.codex\\sessions'
  );
});

test('getDefaultCodexSessionsDir uses home directory on macOS and Linux', () => {
  assert.equal(
    getDefaultCodexSessionsDir({
      platform: 'linux',
      env: {},
      homedir: () => '/home/ada'
    }),
    path.join('/home/ada', '.codex', 'sessions')
  );
});

test('resolveSessionsDir prefers explicit path', () => {
  assert.equal(
    resolveSessionsDir({
      explicitSessionsDir: 'custom-sessions',
      platform: 'win32',
      env: { USERPROFILE: 'C:\\Users\\Ada' },
      homedir: () => 'ignored'
    }),
    'custom-sessions'
  );
});
```

- [ ] **Step 2: Write failing CLI parsing tests**

Create `test/cli.test.js`:

```js
const assert = require('node:assert/strict');
const test = require('node:test');

const {
  DEFAULT_OUTPUT_PATH,
  parseArgs
} = require('../src/cli');

test('parseArgs defaults to report command', () => {
  assert.deepEqual(parseArgs([]), {
    command: 'report',
    sessionsDir: null,
    outputPath: DEFAULT_OUTPUT_PATH,
    pretty: false,
    yes: false,
    help: false
  });
});

test('parseArgs accepts report options', () => {
  assert.deepEqual(parseArgs(['report', '--sessions', 'custom', '--output', 'out.html', '--yes', '--pretty']), {
    command: 'report',
    sessionsDir: 'custom',
    outputPath: 'out.html',
    pretty: true,
    yes: true,
    help: false
  });
});

test('parseArgs accepts status and watch commands', () => {
  assert.equal(parseArgs(['status']).command, 'status');
  assert.equal(parseArgs(['watch']).command, 'watch');
});

test('parseArgs rejects unknown commands and options', () => {
  assert.throws(() => parseArgs(['serve']), /Unknown command: serve/);
  assert.throws(() => parseArgs(['report', '--wat']), /Unknown argument: --wat/);
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run:

```powershell
node --test test/paths.test.js test/cli.test.js
```

Expected: FAIL with module-not-found errors.

- [ ] **Step 4: Implement `src/paths.js`**

Create `src/paths.js`:

```js
const os = require('node:os');
const path = require('node:path');

function getDefaultCodexSessionsDir({
  platform = process.platform,
  env = process.env,
  homedir = os.homedir
} = {}) {
  if (platform === 'win32') {
    const userHome = env.USERPROFILE || homedir();
    return path.join(userHome, '.codex', 'sessions');
  }

  return path.join(homedir(), '.codex', 'sessions');
}

function resolveSessionsDir({
  explicitSessionsDir,
  platform = process.platform,
  env = process.env,
  homedir = os.homedir
} = {}) {
  return explicitSessionsDir || getDefaultCodexSessionsDir({ platform, env, homedir });
}

module.exports = {
  getDefaultCodexSessionsDir,
  resolveSessionsDir
};
```

- [ ] **Step 5: Implement `src/cli.js` parse surface**

Create the initial `src/cli.js`:

```js
const fs = require('node:fs');

const { collectEventsFromDirectory } = require('./adapters/codex');
const { buildReportData, serializeReportData } = require('./report-data');
const { resolveSessionsDir } = require('./paths');

const DEFAULT_OUTPUT_PATH = 'agent-usage-report.html';
const DEFAULT_SESSIONS_DIR = resolveSessionsDir();

function parseArgs(argv) {
  const options = {
    command: 'report',
    sessionsDir: null,
    outputPath: DEFAULT_OUTPUT_PATH,
    pretty: false,
    yes: false,
    help: false
  };

  const args = [...argv];
  if (['report', 'status', 'watch'].includes(args[0])) {
    options.command = args.shift();
  } else if (args[0] && !args[0].startsWith('-')) {
    throw new Error(`Unknown command: ${args[0]}`);
  }

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--sessions') {
      options.sessionsDir = args[++i];
    } else if (arg === '--output') {
      options.outputPath = args[++i];
    } else if (arg === '--pretty') {
      options.pretty = true;
    } else if (arg === '--yes' || arg === '-y') {
      options.yes = true;
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return options;
}

function printHelp(output = process.stdout) {
  output.write([
    'Usage: agent-usage-lens [command] [options]',
    '',
    'Commands:',
    '  report   Generate a local static HTML report (default)',
    '  status   Print the latest known Codex quota snapshot',
    '  watch    Start explicit temporary observation mode (planned)',
    '',
    'Options:',
    '  --sessions <path>  Codex sessions directory',
    `  --output <path>    Output HTML file, default: ${DEFAULT_OUTPUT_PATH}`,
    '  --pretty           Pretty-print embedded report data',
    '  -y, --yes          Skip confirmation prompts',
    '  -h, --help         Show help',
    ''
  ].join('\n'));
}

async function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  if (options.help) {
    printHelp();
    return;
  }

  const sessionsDir = resolveSessionsDir({ explicitSessionsDir: options.sessionsDir });
  if (!fs.existsSync(sessionsDir)) {
    throw new Error(`Sessions directory not found: ${sessionsDir}\nPass --sessions <path> to choose a Codex sessions directory.`);
  }

  const events = await collectEventsFromDirectory(sessionsDir);
  const reportData = buildReportData({
    events,
    generatedAt: new Date(),
    sourceDir: sessionsDir
  });

  fs.writeFileSync(options.outputPath, serializeReportData(reportData, { pretty: options.pretty }));
}

module.exports = {
  DEFAULT_OUTPUT_PATH,
  DEFAULT_SESSIONS_DIR,
  main,
  parseArgs,
  printHelp
};
```

This temporary implementation still writes JS data instead of HTML; Task 4 replaces it with generated HTML.

- [ ] **Step 6: Update `test/analyze.test.js` imports**

Keep the existing `test/analyze.test.js`, but update expectations so legacy exports still work:

```js
const {
  COST_PER_1M_INPUT,
  COST_PER_1M_OUTPUT,
  buildReportData,
  findJsonlFiles,
  parseArgs,
  parseTokenCountLine,
  serializeReportData,
  summarizeEvents
} = require('../analyze');
```

For `parseTokenCountLine returns a compact event`, either rename the assertion to expect a named event or wrap with `compactUsageEvent` from `../src/adapters/codex`. Prefer moving compact-row assertions to `test/codex-adapter.test.js` and keeping `test/analyze.test.js` focused on compatibility exports.

- [ ] **Step 7: Run parser and path tests**

Run:

```powershell
node --test test/codex-adapter.test.js test/report-data.test.js test/paths.test.js test/cli.test.js
```

Expected: PASS.

---

### Task 3: Add Confirmation, Status Snapshot, and Watch Placeholder Workflows

**Files:**
- Create: `src/status.js`
- Modify: `src/cli.js`
- Create: `test/status.test.js`
- Modify: `test/cli.test.js`

- [ ] **Step 1: Write failing status tests**

Create `test/status.test.js`:

```js
const assert = require('node:assert/strict');
const test = require('node:test');

const {
  getLatestPrimarySnapshot,
  formatStatusSnapshot
} = require('../src/status');

test('getLatestPrimarySnapshot returns remaining percentage and reset date', () => {
  const reportData = {
    events: [
      [Date.parse('2026-06-25T01:00:00.000Z'), 1, 1, 0.1, 20, 1782359349],
      [Date.parse('2026-06-25T02:00:00.000Z'), 1, 1, 0.1, 74, 1782362949]
    ]
  };

  assert.deepEqual(getLatestPrimarySnapshot(reportData), {
    available: true,
    usedPercent: 74,
    remainingPercent: 26,
    resetsAt: 1782362949,
    resetsAtIso: new Date(1782362949 * 1000).toISOString()
  });
});

test('getLatestPrimarySnapshot returns unavailable when no quota data exists', () => {
  assert.deepEqual(getLatestPrimarySnapshot({ events: [[1, 2, 3, 4, null, null]] }), {
    available: false,
    reason: 'No Primary quota data was found in the scanned Codex events.'
  });
});

test('formatStatusSnapshot prints useful terminal text', () => {
  assert.match(formatStatusSnapshot({
    available: true,
    usedPercent: 74,
    remainingPercent: 26,
    resetsAt: 1782362949,
    resetsAtIso: '2026-06-25T03:29:09.000Z'
  }), /Codex Primary remaining: 26%/);
});
```

- [ ] **Step 2: Write failing CLI workflow tests**

Append to `test/cli.test.js`:

```js
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { runCli } = require('../src/cli');

test('runCli asks for confirmation before report unless --yes is used', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-usage-lens-cli-'));
  const output = [];

  const result = await runCli(['report', '--sessions', dir, '--output', path.join(dir, 'report.html')], {
    stdout: { write: (chunk) => output.push(chunk) },
    stderr: { write: (chunk) => output.push(chunk) },
    confirm: async () => false
  });

  assert.equal(result, 1);
  assert.match(output.join(''), /No report was generated/);
});

test('runCli supports watch placeholder without starting a server', async () => {
  const output = [];

  const result = await runCli(['watch'], {
    stdout: { write: (chunk) => output.push(chunk) },
    stderr: { write: (chunk) => output.push(chunk) },
    confirm: async () => true
  });

  assert.equal(result, 0);
  assert.match(output.join(''), /watch mode is planned/i);
  assert.match(output.join(''), /No local server was started/);
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run:

```powershell
node --test test/status.test.js test/cli.test.js
```

Expected: FAIL for missing `src/status.js` and missing `runCli`.

- [ ] **Step 4: Implement `src/status.js`**

Create `src/status.js`:

```js
function getLatestPrimarySnapshot(reportData) {
  const events = Array.isArray(reportData?.events) ? reportData.events : [];
  const latest = [...events]
    .reverse()
    .find((event) => event[4] !== null && event[4] !== undefined);

  if (!latest) {
    return {
      available: false,
      reason: 'No Primary quota data was found in the scanned Codex events.'
    };
  }

  const usedPercent = Math.max(0, Math.min(100, Number(latest[4]) || 0));
  const remainingPercent = Math.max(0, Math.round((100 - usedPercent) * 100) / 100);
  const resetsAt = latest[5] ?? null;

  return {
    available: true,
    usedPercent,
    remainingPercent,
    resetsAt,
    resetsAtIso: resetsAt ? new Date(resetsAt * 1000).toISOString() : null
  };
}

function formatStatusSnapshot(snapshot) {
  if (!snapshot.available) {
    return `${snapshot.reason}\n`;
  }

  const resetText = snapshot.resetsAtIso
    ? `Reset: ${snapshot.resetsAtIso}`
    : 'Reset: unavailable';

  return [
    `Codex Primary remaining: ${snapshot.remainingPercent}%`,
    `Used: ${snapshot.usedPercent}%`,
    resetText,
    ''
  ].join('\n');
}

module.exports = {
  formatStatusSnapshot,
  getLatestPrimarySnapshot
};
```

- [ ] **Step 5: Implement confirmation and `runCli` in `src/cli.js`**

Extend `src/cli.js` with:

```js
const readline = require('node:readline/promises');
const { stdin: defaultStdin, stdout: defaultStdout } = require('node:process');
const { formatStatusSnapshot, getLatestPrimarySnapshot } = require('./status');

async function promptForConfirmation({ stdin = defaultStdin, stdout = defaultStdout } = {}) {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  try {
    const answer = await rl.question('Continue? [Y/n] ');
    return !/^n(o)?$/i.test(answer.trim());
  } finally {
    rl.close();
  }
}

function printTrustNotice({ output, sessionsDir }) {
  output.write([
    `Found Codex sessions: ${sessionsDir}`,
    '',
    'This tool will read this directory locally and generate a static HTML report.',
    'No server will be started. No data will be uploaded.',
    ''
  ].join('\n'));
}

async function buildCodexReport({ sessionsDir, generatedAt = new Date() }) {
  const events = await collectEventsFromDirectory(sessionsDir);
  return buildReportData({
    events,
    generatedAt,
    sourceDir: sessionsDir
  });
}

async function runCli(argv = process.argv.slice(2), deps = {}) {
  const stdout = deps.stdout || process.stdout;
  const stderr = deps.stderr || process.stderr;
  const confirm = deps.confirm || promptForConfirmation;
  const existsSync = deps.existsSync || fs.existsSync;
  const writeFileSync = deps.writeFileSync || fs.writeFileSync;

  const options = parseArgs(argv);
  if (options.help) {
    printHelp(stdout);
    return 0;
  }

  if (options.command === 'watch') {
    stdout.write('watch mode is planned. No local server was started.\n');
    return 0;
  }

  const sessionsDir = resolveSessionsDir({ explicitSessionsDir: options.sessionsDir });
  if (!existsSync(sessionsDir)) {
    stderr.write(`Sessions directory not found: ${sessionsDir}\nPass --sessions <path> to choose a Codex sessions directory.\n`);
    return 1;
  }

  if (!options.yes) {
    printTrustNotice({ output: stdout, sessionsDir });
    const confirmed = await confirm({ stdin: deps.stdin, stdout });
    if (!confirmed) {
      stdout.write('No report was generated.\n');
      return 1;
    }
  }

  const reportData = await buildCodexReport({ sessionsDir });

  if (options.command === 'status') {
    stdout.write(formatStatusSnapshot(getLatestPrimarySnapshot(reportData)));
    return 0;
  }

  const { renderReportHtmlFromFile } = require('./report-html');
  const html = renderReportHtmlFromFile({
    reportData,
    pretty: options.pretty
  });
  writeFileSync(options.outputPath, html);
  stdout.write(`Report written to ${options.outputPath}\n`);
  stdout.write(`Events: ${reportData.summary.eventCount}\n`);
  return 0;
}
```

Export the new helpers:

```js
module.exports = {
  DEFAULT_OUTPUT_PATH,
  DEFAULT_SESSIONS_DIR,
  buildCodexReport,
  main,
  parseArgs,
  printHelp,
  promptForConfirmation,
  runCli
};
```

Make `main` delegate to `runCli` and set `process.exitCode` when it returns a non-zero code.

- [ ] **Step 6: Run workflow tests**

Run:

```powershell
node --test test/status.test.js test/cli.test.js
```

Expected: PASS. These tests do not execute the report-writing branch, so `src/report-html.js` can be added in Task 4.

---

### Task 4: Generate Single HTML Reports With Embedded Data

**Files:**
- Create: `src/report-html.js`
- Create: `test/report-html.test.js`
- Modify: `src/cli.js`

- [ ] **Step 1: Write failing HTML generation tests**

Create `test/report-html.test.js`:

```js
const assert = require('node:assert/strict');
const test = require('node:test');

const {
  renderReportHtml
} = require('../src/report-html');

test('renderReportHtml removes report-data.js and embeds report data', () => {
  const template = [
    '<html><head>',
    '<script src="./activity-utils.js"></script>',
    '<script src="./report-data.js"></script>',
    '</head><body></body></html>'
  ].join('');

  const html = renderReportHtml({
    template,
    reportData: {
      generatedAt: '2026-06-25T03:00:00.000Z',
      sourceType: 'codex',
      sourceDir: 'sessions',
      summary: { eventCount: 0 },
      events: []
    }
  });

  assert.equal(html.includes('./report-data.js'), false);
  assert.match(html, /window\.CODEX_REPORT_DATA = /);
  assert.match(html, /sourceDir/);
});

test('renderReportHtml injects before the inline dashboard script', () => {
  const template = '<script src="./report-data.js"></script><script>const reportData = window.CODEX_REPORT_DATA || null;</script>';
  const html = renderReportHtml({ template, reportData: { events: [] } });

  assert.ok(
    html.indexOf('window.CODEX_REPORT_DATA') < html.indexOf('const reportData = window.CODEX_REPORT_DATA')
  );
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run:

```powershell
node --test test/report-html.test.js
```

Expected: FAIL with module-not-found for `../src/report-html`.

- [ ] **Step 3: Implement `src/report-html.js`**

Create `src/report-html.js`:

```js
const fs = require('node:fs');
const path = require('node:path');

const { serializeReportData } = require('./report-data');

const DEFAULT_TEMPLATE_PATH = path.join(__dirname, '..', 'report.html');

function renderReportHtml({ template, reportData, pretty = false }) {
  const dataScript = `<script>\n${serializeReportData(reportData, { pretty })}</script>`;
  const withoutExternalData = template.replace(/\s*<script\s+src=["']\.\/report-data\.js["']><\/script>/, '');
  const inlineScriptNeedle = '<script>\n    const activity = window.CodexActivity;';

  if (withoutExternalData.includes(inlineScriptNeedle)) {
    return withoutExternalData.replace(inlineScriptNeedle, `${dataScript}\n\n  ${inlineScriptNeedle}`);
  }

  return withoutExternalData.replace('</head>', `  ${dataScript}\n</head>`);
}

function renderReportHtmlFromFile({
  templatePath = DEFAULT_TEMPLATE_PATH,
  reportData,
  pretty = false
}) {
  return renderReportHtml({
    template: fs.readFileSync(templatePath, 'utf8'),
    reportData,
    pretty
  });
}

module.exports = {
  DEFAULT_TEMPLATE_PATH,
  renderReportHtml,
  renderReportHtmlFromFile
};
```

- [ ] **Step 4: Wire report HTML generation in `src/cli.js`**

Ensure the `report` branch in `runCli` calls:

```js
const html = renderReportHtmlFromFile({
  reportData,
  pretty: options.pretty
});
writeFileSync(options.outputPath, html);
```

The CLI should no longer write `window.CODEX_REPORT_DATA` alone to the output path.

- [ ] **Step 5: Run HTML and CLI tests**

Run:

```powershell
node --test test/report-html.test.js test/cli.test.js
```

Expected: PASS.

---

### Task 5: Add Product Frame, Data Source Placeholders, and Usage Hint Panel

**Files:**
- Modify: `report.html`
- Modify: `test/report-ui.test.js`

- [ ] **Step 1: Write failing UI structure tests**

Append to `test/report-ui.test.js`:

```js
test('report presents Agent Usage Lens product framing and local privacy context', () => {
  const html = fs.readFileSync('report.html', 'utf8');

  assert.match(html, /Agent Usage Lens/);
  assert.match(html, /id="sourcePath"/);
  assert.match(html, /id="sourceType"/);
  assert.match(html, /id="privacyNotice"/);
  assert.match(html, /generated locally from the selected session directory/i);
});

test('report shows future data source placeholders and usage hint panel', () => {
  const html = fs.readFileSync('report.html', 'utf8');

  assert.match(html, /class="source-card source-card-active"/);
  assert.match(html, /Claude Code/);
  assert.match(html, /Cursor/);
  assert.match(html, /Custom JSONL/);
  assert.match(html, /class="usage-hint-panel"/);
  assert.match(html, /id="primaryRemaining"/);
  assert.match(html, /id="primaryReset"/);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run:

```powershell
node --test test/report-ui.test.js
```

Expected: FAIL because the new UI frame does not exist.

- [ ] **Step 3: Update visible product copy**

In `report.html`, change the desktop and mobile headers:

```html
<div class="eyebrow" data-i18n="eyebrow">Local Agent Observer</div>
<h1 data-i18n="title">Agent Usage Lens</h1>
<p class="subtitle" data-i18n="subtitle">本地 Agent 使用分析与额度信号报告</p>
```

For the mobile `strong`, use the same `data-i18n="title"` text.

Update the i18n values:

```js
eyebrow: 'Local Agent Observer',
title: 'Agent Usage Lens',
subtitle: '本地 Agent 使用分析与额度信号报告',
```

English:

```js
eyebrow: 'Local Agent Observer',
title: 'Agent Usage Lens',
subtitle: 'Local Agent usage analytics and quota signals',
```

- [ ] **Step 4: Add source and privacy panels above metrics**

Insert this HTML after the mobile settings drawer and before `emptyState`:

```html
<section class="source-overview" aria-label="Report source overview">
  <article class="source-summary-panel">
    <div>
      <div class="panel-kicker">Active source</div>
      <h2 id="sourceType">Codex</h2>
      <p id="sourcePath">--</p>
    </div>
    <p class="privacy-notice" id="privacyNotice">This report was generated locally from the selected session directory. It does not upload data.</p>
  </article>

  <article class="usage-hint-panel">
    <div>
      <div class="panel-kicker">Quota signal</div>
      <h2 id="primaryRemaining">Primary: --</h2>
      <p id="primaryReset">Reset: --</p>
    </div>
    <p class="usage-hint-note">Live reminders will require explicit watch mode.</p>
  </article>
</section>

<section class="source-grid" aria-label="Data sources">
  <article class="source-card source-card-active">
    <span>Codex</span>
    <strong>Active</strong>
  </article>
  <article class="source-card" aria-disabled="true">
    <span>Claude Code</span>
    <strong>Planned</strong>
  </article>
  <article class="source-card" aria-disabled="true">
    <span>Cursor</span>
    <strong>Planned</strong>
  </article>
  <article class="source-card" aria-disabled="true">
    <span>Custom JSONL</span>
    <strong>Planned</strong>
  </article>
</section>
```

- [ ] **Step 5: Add responsive styles for the new panels**

Add CSS near the panel styles:

```css
.source-overview {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(280px, 0.75fr);
  gap: 14px;
}

.source-summary-panel,
.usage-hint-panel,
.source-card {
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  box-shadow: var(--shadow);
}

.source-summary-panel,
.usage-hint-panel {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  min-width: 0;
  padding: 16px;
}

.panel-kicker {
  color: var(--muted);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0;
  text-transform: uppercase;
}

.source-summary-panel h2,
.usage-hint-panel h2 {
  margin: 4px 0;
  font-size: 20px;
}

#sourcePath,
#primaryReset,
.privacy-notice,
.usage-hint-note {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

#sourcePath {
  overflow-wrap: anywhere;
}

.privacy-notice,
.usage-hint-note {
  max-width: 360px;
}

.source-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.source-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 58px;
  padding: 12px;
  color: var(--muted);
}

.source-card-active {
  border-color: rgba(103, 232, 249, 0.48);
  color: var(--text);
  background: linear-gradient(135deg, rgba(103, 232, 249, 0.12), rgba(129, 140, 248, 0.08)), var(--surface);
}

.source-card strong {
  color: var(--accent);
  font-size: 12px;
}

.source-card[aria-disabled="true"] strong {
  color: var(--quiet);
}

@media (max-width: 860px) {
  .source-overview,
  .source-grid {
    grid-template-columns: 1fr;
  }

  .source-summary-panel,
  .usage-hint-panel {
    flex-direction: column;
  }
}
```

- [ ] **Step 6: Update meta and quota panel script**

Add this helper near `updateMeta()`:

```js
function updateSourceOverview() {
  const sourceName = reportData?.sourceType === 'codex' ? 'Codex' : (reportData?.sourceType || 'Codex');
  const sourceDir = reportData?.sourceDir || '--';
  setNodeText('sourceType', sourceName);
  setNodeText('sourcePath', sourceDir);

  const latestQuotaEvent = [...rawEvents].reverse().find((event) => event[4] !== null && event[4] !== undefined);
  if (!latestQuotaEvent) {
    setNodeText('primaryRemaining', currentLang === 'zh' ? 'Primary: 暂无数据' : 'Primary: unavailable');
    setNodeText('primaryReset', currentLang === 'zh' ? '重置: --' : 'Reset: --');
    return;
  }

  const used = Math.max(0, Math.min(100, Number(latestQuotaEvent[4]) || 0));
  const remaining = Math.max(0, Math.round((100 - used) * 100) / 100);
  const reset = latestQuotaEvent[5] ? formatDateTime(new Date(latestQuotaEvent[5] * 1000).toISOString()) : '--';
  setNodeText('primaryRemaining', `Primary: ${remaining}%`);
  setNodeText('primaryReset', `${currentLang === 'zh' ? '重置' : 'Reset'}: ${reset}`);
}
```

Call `updateSourceOverview()` from `updateMeta()` after the existing metadata updates.

- [ ] **Step 7: Run UI tests**

Run:

```powershell
node --test test/report-ui.test.js
```

Expected: PASS.

---

### Task 6: Update CLI Compatibility, README, and Legacy Tests

**Files:**
- Modify: `analyze.js`
- Modify: `README.md`
- Modify: `test/analyze.test.js`

- [ ] **Step 1: Update legacy analyzer tests for new defaults**

In `test/analyze.test.js`, update the parse test to:

```js
test('parseArgs supports defaults and explicit sessions/output/pretty options', () => {
  assert.deepEqual(parseArgs(['report', '--sessions', 'custom', '--output', 'report.html', '--pretty']), {
    command: 'report',
    sessionsDir: 'custom',
    outputPath: 'report.html',
    pretty: true,
    yes: false,
    help: false
  });
});
```

If the old compact event test remains in this file, move it to `test/codex-adapter.test.js` or adjust it to call `compactUsageEvent(parseTokenCountLine(...))`.

- [ ] **Step 2: Ensure `analyze.js` compatibility wrapper runs**

Run:

```powershell
node analyze.js --help
```

Expected output includes:

```text
Usage: agent-usage-lens [command] [options]
```

- [ ] **Step 3: Update README**

Replace the README with:

````md
# Agent Usage Lens

Local-first analytics for Agent usage, token spend, and quota signals.

## Why This Shape

Agent Usage Lens does not run as a desktop shell and does not start a local HTTP service by default. The normal flow is a short-lived CLI command that reads Codex session logs, writes a static HTML report, and exits.

No data is uploaded.

## Usage

Generate a local report:

```powershell
node analyze.js report --yes
```

Use an explicit sessions directory:

```powershell
node analyze.js report --sessions "C:\Users\Administrator\.codex\sessions" --output agent-usage-report.html --yes
```

Print the latest known quota snapshot:

```powershell
node analyze.js status --yes
```

Preview the future observer mode:

```powershell
node analyze.js watch
```

## Default Codex Paths

- Windows: `%USERPROFILE%\.codex\sessions`
- macOS/Linux: `~/.codex/sessions`

## Development

Run tests:

```powershell
node --test
```

The generated report keeps the current CDN-hosted Tailwind, ECharts, and Lucide dependencies. Session data is embedded into the generated HTML file and is not sent to those CDNs.
````

- [ ] **Step 4: Run README-related CLI checks**

Run:

```powershell
node analyze.js watch
```

Expected output includes:

```text
watch mode is planned. No local server was started.
```

- [ ] **Step 5: Run legacy tests**

Run:

```powershell
node --test test/analyze.test.js
```

Expected: PASS.

---

### Task 7: Final Verification and Commit

**Files:**
- All files modified in Tasks 1-6.

- [ ] **Step 1: Run the full test suite**

Run:

```powershell
node --test
```

Expected: all tests pass.

- [ ] **Step 2: Generate a sample report from the local Codex path when available**

Run:

```powershell
node analyze.js report --yes --output agent-usage-report.html
```

Expected:

```text
Report written to agent-usage-report.html
Events: <number>
```

If the default Codex path does not exist, run the same command with a temporary fixture sessions directory and record that the default-path smoke test was skipped.

- [ ] **Step 3: Verify generated HTML parses and embeds data**

Run:

```powershell
node -e "const fs=require('fs'); const html=fs.readFileSync('agent-usage-report.html','utf8'); if(!html.includes('window.CODEX_REPORT_DATA')) throw new Error('missing embedded data'); if(html.includes('./report-data.js')) throw new Error('still depends on report-data.js'); console.log('generated report ok')"
```

Expected:

```text
generated report ok
```

- [ ] **Step 4: Check Git status**

Run:

```powershell
git status --short
```

Expected: only intentional files from this plan are modified or created. `agent-usage-report.html` should not be committed unless the repository intentionally tracks generated examples.

- [ ] **Step 5: Commit implementation**

Stage the source, tests, report template, README, and plan updates:

```powershell
git add analyze.js README.md report.html src test docs/superpowers/plans/2026-06-25-agent-usage-lens-local-observer.md
git commit -m "feat: add local observer report workflow" -m "- split Codex parsing and report generation into focused modules" -m "- add CLI report, status, and watch command surfaces" -m "- generate HTML reports with embedded local data"
```

Expected: one feature commit with no generated private report data.
