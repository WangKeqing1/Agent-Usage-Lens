const assert = require('node:assert/strict');
const test = require('node:test');

const {
  buildHourlyTokens,
  formatDateKey,
  getAdjacentDate,
  getAvailableDates,
  normalizeCompareDate
} = require('../activity-utils');

function event(year, monthIndex, day, hour, input, output) {
  return [new Date(year, monthIndex, day, hour).getTime(), input, output, 0, null, null];
}

test('formatDateKey returns a stable local date key', () => {
  assert.equal(formatDateKey(new Date(2026, 5, 25, 10, 30).getTime()), '2026-06-25');
});

test('getAvailableDates returns sorted unique dates with data', () => {
  const events = [
    event(2026, 5, 25, 10, 1, 1),
    event(2026, 5, 24, 11, 1, 1),
    event(2026, 5, 25, 12, 1, 1)
  ];

  assert.deepEqual(getAvailableDates(events), ['2026-06-24', '2026-06-25']);
});

test('buildHourlyTokens aggregates one selected day into 24 buckets', () => {
  const events = [
    event(2026, 5, 24, 10, 10, 1),
    event(2026, 5, 24, 10, 20, 2),
    event(2026, 5, 25, 10, 100, 10)
  ];

  const hourly = buildHourlyTokens(events, '2026-06-24');

  assert.equal(hourly.length, 24);
  assert.equal(hourly[10], 33);
  assert.equal(hourly.reduce((sum, value) => sum + value, 0), 33);
});

test('buildHourlyTokens aggregates all events when date is all', () => {
  const events = [
    event(2026, 5, 24, 10, 10, 1),
    event(2026, 5, 25, 11, 100, 10)
  ];

  const hourly = buildHourlyTokens(events, 'all');

  assert.equal(hourly[10], 11);
  assert.equal(hourly[11], 110);
});

test('getAdjacentDate moves between available dates and clamps at edges', () => {
  const dates = ['2026-06-20', '2026-06-22', '2026-06-25'];

  assert.equal(getAdjacentDate(dates, '2026-06-22', -1), '2026-06-20');
  assert.equal(getAdjacentDate(dates, '2026-06-22', 1), '2026-06-25');
  assert.equal(getAdjacentDate(dates, '2026-06-20', -1), '2026-06-20');
  assert.equal(getAdjacentDate(dates, 'all', 1), 'all');
});

test('normalizeCompareDate clears invalid comparison dates', () => {
  assert.equal(normalizeCompareDate('all', '2026-06-24'), 'none');
  assert.equal(normalizeCompareDate('2026-06-24', '2026-06-24'), 'none');
  assert.equal(normalizeCompareDate('2026-06-24', 'none'), 'none');
  assert.equal(normalizeCompareDate('2026-06-24', '2026-06-25'), '2026-06-25');
});
