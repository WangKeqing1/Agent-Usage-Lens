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
