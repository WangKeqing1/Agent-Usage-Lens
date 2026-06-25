const assert = require('node:assert/strict');
const test = require('node:test');

const {
  buildBrowserReportData,
  parseClaudeCodeJsonlLine,
  parseCodexJsonlLine,
  parseJsonlText
} = require('../browser-import');

test('parseCodexJsonlLine reads Codex token usage events in the browser importer', () => {
  const event = parseCodexJsonlLine(JSON.stringify({
    timestamp: '2026-06-25T02:00:00.000Z',
    type: 'event_msg',
    payload: {
      type: 'token_count',
      info: {
        last_token_usage: {
          input_tokens: 100,
          output_tokens: 30
        }
      },
      rate_limits: {
        primary: {
          used_percent: 42,
          resets_at: 1782359349
        }
      }
    }
  }));

  assert.deepEqual(event, {
    timestamp: Date.parse('2026-06-25T02:00:00.000Z'),
    source: 'codex',
    inputTokens: 100,
    outputTokens: 30,
    estimatedApiCostUsd: 0.00095,
    primaryUsedPercent: 42,
    primaryResetsAt: 1782359349
  });
});

test('parseClaudeCodeJsonlLine reads Claude Code usage and cache tokens in the browser importer', () => {
  const event = parseClaudeCodeJsonlLine(JSON.stringify({
    timestamp: '2026-06-25T04:00:00.000Z',
    type: 'assistant',
    message: {
      model: 'claude-opus-4-8',
      usage: {
        input_tokens: 10,
        cache_creation_input_tokens: 20,
        cache_read_input_tokens: 30,
        output_tokens: 7
      }
    }
  }));

  assert.deepEqual(event, {
    timestamp: Date.parse('2026-06-25T04:00:00.000Z'),
    source: 'claude-code',
    inputTokens: 60,
    outputTokens: 7,
    estimatedApiCostUsd: 0.000365,
    primaryUsedPercent: null,
    primaryResetsAt: null
  });
});

test('parseJsonlText keeps only matching source events', () => {
  const text = [
    '{"bad"',
    JSON.stringify({ type: 'assistant', timestamp: '2026-06-25T01:00:00.000Z', message: { usage: { input_tokens: 1 } } }),
    JSON.stringify({
      timestamp: '2026-06-25T02:00:00.000Z',
      type: 'event_msg',
      payload: {
        type: 'token_count',
        info: { last_token_usage: { input_tokens: 2, output_tokens: 3 } },
        rate_limits: { primary: { used_percent: 10, resets_at: 1 } }
      }
    })
  ].join('\n');

  assert.equal(parseJsonlText(text, 'codex').length, 1);
  assert.equal(parseJsonlText(text, 'claude-code').length, 1);
});

test('buildBrowserReportData merges imported source data with existing report sources', () => {
  const report = buildBrowserReportData({
    existingReportData: {
      sources: {
        'claude-code': {
          label: 'Claude Code',
          sourceDir: 'existing claude',
          available: true,
          events: [[Date.parse('2026-06-25T04:00:00.000Z'), 60, 7, 0.000365, null, null, 'claude-code']]
        }
      }
    },
    importedSource: {
      sourceType: 'codex',
      label: 'Codex',
      sourceDir: 'Browser-selected: sessions',
      events: [{
        timestamp: Date.parse('2026-06-25T02:00:00.000Z'),
        source: 'codex',
        inputTokens: 100,
        outputTokens: 30,
        estimatedApiCostUsd: 0.00095,
        primaryUsedPercent: 42,
        primaryResetsAt: 1782359349
      }]
    },
    generatedAt: new Date('2026-06-25T05:00:00.000Z')
  });

  assert.equal(report.sourceType, 'all');
  assert.equal(report.summary.eventCount, 2);
  assert.equal(report.sources.codex.summary.eventCount, 1);
  assert.equal(report.sources['claude-code'].summary.eventCount, 1);
  assert.deepEqual(report.events.map((event) => event[6]), ['codex', 'claude-code']);
});
