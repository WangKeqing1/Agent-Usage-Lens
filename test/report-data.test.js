const assert = require('node:assert/strict');
const test = require('node:test');

const {
  buildMultiSourceReportData,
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
    1,
    'codex'
  ]);
});

test('buildMultiSourceReportData preserves every supported source in one report', () => {
  const report = buildMultiSourceReportData({
    generatedAt: new Date('2026-06-25T03:00:00.000Z'),
    sources: {
      codex: {
        label: 'Codex',
        sourceDir: 'codex-dir',
        available: true,
        events: [{
          timestamp: Date.parse('2026-06-24T01:00:00.000Z'),
          source: 'codex',
          inputTokens: 10,
          outputTokens: 5,
          estimatedApiCostUsd: 0.000125,
          primaryUsedPercent: 10,
          primaryResetsAt: 1
        }]
      },
      'claude-code': {
        label: 'Claude Code',
        sourceDir: 'claude-dir',
        available: true,
        events: [{
          timestamp: Date.parse('2026-06-25T01:00:00.000Z'),
          source: 'claude-code',
          inputTokens: 20,
          outputTokens: 7,
          estimatedApiCostUsd: 0.000205,
          primaryUsedPercent: null,
          primaryResetsAt: null
        }]
      }
    }
  });

  assert.equal(report.sourceType, 'all');
  assert.equal(report.sources.codex.summary.eventCount, 1);
  assert.equal(report.sources['claude-code'].summary.eventCount, 1);
  assert.equal(report.summary.eventCount, 2);
  assert.deepEqual(report.events.map((event) => event[6]), ['codex', 'claude-code']);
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
