const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const {
  COST_PER_1M_INPUT,
  COST_PER_1M_OUTPUT,
  DEFAULT_OUTPUT_PATH,
  buildMultiSourceReportData,
  buildReportData,
  findJsonlFiles,
  parseArgs,
  parseTokenCountLine,
  serializeReportData,
  summarizeEvents
} = require('../analyze');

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

test('parseTokenCountLine returns a named event for valid token_count JSON', () => {
  const event = parseTokenCountLine(makeTokenEvent());

  assert.deepEqual(event, {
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

test('summarizeEvents computes counts, ranges, tokens, and cost', () => {
  const events = [
    [Date.parse('2026-06-24T01:00:00.000Z'), 10, 5, 0.000125, 10, 1],
    [Date.parse('2026-06-25T01:00:00.000Z'), 20, 7, 0.000205, 20, 1]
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

test('findJsonlFiles recursively finds jsonl files in deterministic path order', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-report-'));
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

test('buildReportData sorts events and includes summary metadata', () => {
  const events = [
    [Date.parse('2026-06-25T01:00:00.000Z'), 20, 7, 0.000205, 20, 1],
    [Date.parse('2026-06-24T01:00:00.000Z'), 10, 5, 0.000125, 10, 1]
  ];

  const report = buildReportData({
    events,
    generatedAt: new Date('2026-06-25T03:00:00.000Z'),
    sourceDir: 'C:\\Users\\Administrator\\.codex\\sessions'
  });

  assert.equal(report.generatedAt, '2026-06-25T03:00:00.000Z');
  assert.equal(report.sourceDir, 'C:\\Users\\Administrator\\.codex\\sessions');
  assert.equal(report.sourceType, 'codex');
  assert.equal(report.pricing.inputPerMillionUsd, COST_PER_1M_INPUT);
  assert.equal(report.pricing.outputPerMillionUsd, COST_PER_1M_OUTPUT);
  assert.equal(report.summary.eventCount, 2);
  assert.equal(report.events[0][0], Date.parse('2026-06-24T01:00:00.000Z'));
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

test('parseArgs supports defaults and explicit sessions/output/pretty options', () => {
  assert.deepEqual(parseArgs(['report', '--sessions', 'custom', '--output', 'report.html', '--pretty']), {
    command: 'report',
    codexSessionsDir: 'custom',
    claudeProjectsDir: null,
    outputPath: 'report.html',
    pretty: true,
    yes: false,
    help: false
  });

  assert.equal(parseArgs([]).outputPath, DEFAULT_OUTPUT_PATH);
});

test('buildMultiSourceReportData is exported through analyze entrypoint', () => {
  const report = buildMultiSourceReportData({
    sources: {
      codex: { label: 'Codex', sourceDir: 'codex', available: false, events: [] },
      'claude-code': { label: 'Claude Code', sourceDir: 'claude', available: false, events: [] }
    },
    generatedAt: new Date('2026-06-25T03:00:00.000Z')
  });

  assert.equal(report.sourceType, 'all');
  assert.deepEqual(Object.keys(report.sources), ['codex', 'claude-code']);
});
