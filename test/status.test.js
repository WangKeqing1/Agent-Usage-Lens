const assert = require('node:assert/strict');
const test = require('node:test');

const {
  formatStatusSnapshot,
  getLatestPrimarySnapshot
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
