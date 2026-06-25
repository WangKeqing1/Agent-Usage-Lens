const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const {
  collectEventsFromDirectory,
  estimateClaudeApiCostUsd,
  findJsonlFiles,
  parseUsageLine
} = require('../src/adapters/claude-code');

function makeClaudeUsageEvent(overrides = {}) {
  return JSON.stringify({
    timestamp: overrides.timestamp || '2026-06-25T04:00:00.000Z',
    type: 'assistant',
    message: {
      model: overrides.model || 'claude-opus-4-8',
      usage: {
        input_tokens: overrides.inputTokens ?? 10,
        cache_creation_input_tokens: overrides.cacheCreationInputTokens ?? 20,
        cache_read_input_tokens: overrides.cacheReadInputTokens ?? 30,
        output_tokens: overrides.outputTokens ?? 7
      }
    }
  });
}

test('parseUsageLine returns a named Claude Code usage event', () => {
  assert.deepEqual(parseUsageLine(makeClaudeUsageEvent()), {
    timestamp: Date.parse('2026-06-25T04:00:00.000Z'),
    source: 'claude-code',
    inputTokens: 60,
    outputTokens: 7,
    estimatedApiCostUsd: 0.000365,
    primaryUsedPercent: null,
    primaryResetsAt: null
  });
});

test('estimateClaudeApiCostUsd prices input, cache write, cache read, and output by model family', () => {
  assert.equal(estimateClaudeApiCostUsd({
    model: 'claude-opus-4-8',
    usage: {
      input_tokens: 1000000,
      cache_creation_input_tokens: 1000000,
      cache_read_input_tokens: 1000000,
      output_tokens: 1000000
    }
  }), 36.75);

  assert.equal(estimateClaudeApiCostUsd({
    model: 'claude-unknown',
    usage: {
      input_tokens: 1000000,
      output_tokens: 1000000
    }
  }), 0);
});

test('parseUsageLine skips malformed, irrelevant, and untimestamped lines', () => {
  assert.equal(parseUsageLine('{bad json'), null);
  assert.equal(parseUsageLine(JSON.stringify({ type: 'user', message: {} })), null);
  assert.equal(parseUsageLine(makeClaudeUsageEvent({ timestamp: 'nope' })), null);
});

test('findJsonlFiles recursively finds Claude Code jsonl files in deterministic path order', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-usage-lens-claude-'));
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

test('collectEventsFromDirectory reads Claude Code usage events sorted by time', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-usage-lens-claude-'));
  fs.writeFileSync(path.join(dir, 'session.jsonl'), [
    makeClaudeUsageEvent({ timestamp: '2026-06-25T05:00:00.000Z', inputTokens: 1, cacheCreationInputTokens: 0, cacheReadInputTokens: 0, outputTokens: 2 }),
    makeClaudeUsageEvent({ timestamp: '2026-06-25T04:00:00.000Z', inputTokens: 3, cacheCreationInputTokens: 0, cacheReadInputTokens: 0, outputTokens: 4 })
  ].join('\n'));

  const events = await collectEventsFromDirectory(dir);

  assert.deepEqual(events.map((event) => [event.timestamp, event.inputTokens, event.outputTokens]), [
    [Date.parse('2026-06-25T04:00:00.000Z'), 3, 4],
    [Date.parse('2026-06-25T05:00:00.000Z'), 1, 2]
  ]);
});
