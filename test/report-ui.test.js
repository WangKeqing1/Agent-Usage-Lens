const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');

test('report uses custom bit select controls instead of native selects', () => {
  const html = fs.readFileSync('report.html', 'utf8');

  assert.equal(html.includes('<select'), false);
  assert.match(html, /class="[^"]*bit-select-host/);
  assert.match(html, /function createBitSelect/);
  assert.match(html, /\.bit-select-menu/);
});
