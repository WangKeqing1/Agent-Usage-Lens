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

test('activity comparison controls adapt on narrow screens', () => {
  const html = fs.readFileSync('report.html', 'utf8');

  assert.equal(html.includes('class="activity-date-row"'), false);
  assert.match(html, /class="activity-select-grid"/);
  assert.match(html, /class="activity-chart-shell"/);
  assert.match(html, /class="icon-button activity-nav-button [^"]+"/);
  assert.match(html, /class="panel activity-panel"/);
  assert.match(html, /container:\s*activity-panel \/ inline-size/);
  assert.match(html, /@container activity-panel \(max-width: 520px\)/);
  assert.match(html, /\.activity-select-grid\s*\{[\s\S]*?grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(html, /\.bit-select-menu\s*\{[\s\S]*?position:\s*fixed/);
  assert.match(html, /function positionBitSelectMenu/);
  assert.equal(html.includes('--activity-menu-gap'), false);
  assert.match(html, /function getRadarLayout/);
});

test('mobile global filters live in a fixed settings drawer', () => {
  const html = fs.readFileSync('report.html', 'utf8');

  assert.match(html, /class="mobile-report-header"/);
  assert.match(html, /id="mobileSettingsButton"/);
  assert.match(html, /id="mobileSettingsDrawer"/);
  assert.match(html, /class="mobile-drawer-panel"/);
  assert.match(html, /class="controls desktop-controls"/);
  assert.match(html, /id="mobileRegionSelect"/);
  assert.match(html, /id="mobilePlatformSelect"/);
  assert.match(html, /id="mobilePlanSelect"/);
  assert.match(html, /id="mobileCurrencySelect"/);
  assert.match(html, /id="mobileLangSelect"/);
  assert.match(html, /function openMobileSettings/);
  assert.match(html, /function closeMobileSettings/);
  assert.match(html, /function setMirroredOptions/);
  assert.match(html, /@media \(max-width: 620px\)[\s\S]*?\.desktop-controls\s*\{[\s\S]*?display:\s*none/);
});

test('report presents Agent Usage Lens product framing and local privacy context', () => {
  const html = fs.readFileSync('report.html', 'utf8');

  assert.match(html, /Agent Usage Lens/);
  assert.match(html, /id="sourcePath"/);
  assert.match(html, /id="sourceType"/);
  assert.match(html, /id="privacyNotice"/);
  assert.match(html, /generated locally from the selected source directories/i);
});

test('report shows multi-source view cards and usage hint panel', () => {
  const html = fs.readFileSync('report.html', 'utf8');

  assert.match(html, /data-source-card="combined"/);
  assert.match(html, /Combined/);
  assert.match(html, /class="source-card source-card-active" data-source-card="combined"/);
  assert.match(html, /data-source-card="codex"/);
  assert.match(html, /Claude Code/);
  assert.match(html, /Cursor/);
  assert.match(html, /Custom JSONL/);
  assert.match(html, /class="usage-hint-panel"/);
  assert.match(html, /id="primaryRemaining"/);
  assert.match(html, /id="primaryReset"/);
});

test('report guides users to browser-import Codex and Claude Code log directories', () => {
  const html = fs.readFileSync('report.html', 'utf8');

  assert.match(html, /id="browserImportPanel"/);
  assert.match(html, /id="chooseCodexDirectory"/);
  assert.match(html, /id="chooseClaudeDirectory"/);
  assert.match(html, /showDirectoryPicker/);
  assert.match(html, /C:\\Users\\&lt;you&gt;\\.codex\\sessions/);
  assert.match(html, /C:\\Users\\&lt;you&gt;\\.claude\\projects/);
  assert.match(html, /function importDirectorySource/);
  assert.match(html, /function applyImportedReportData/);
});

test('report uses source cards as view filters over one embedded report', () => {
  const html = fs.readFileSync('report.html', 'utf8');

  assert.match(html, /data-source-card="codex"/);
  assert.match(html, /data-source-card="claude-code"/);
  assert.match(html, /let currentSourceView = 'combined'/);
  assert.match(html, /function getViewEvents/);
  assert.match(html, /function setViewSource/);
  assert.match(html, /function initSourceCards/);
  assert.match(html, /function updateSourceCards/);
  assert.doesNotMatch(html, /data-source-card="claude-code" aria-disabled="true"[\s\S]*?<strong>Planned<\/strong>/);
});

test('report uses Claude-specific plan options and replaces quota panels with cost views for Claude Code', () => {
  const html = fs.readFileSync('report.html', 'utf8');

  assert.match(html, /CLAUDE_PLANS/);
  assert.match(html, /claudePlanPro/);
  assert.match(html, /function isClaudeCodeSource/);
  assert.match(html, /apiCost/);
  assert.match(html, /avgDailyCost/);
  assert.match(html, /costTrendTitle/);
  assert.match(html, /id="hitsSymbol"/);
  assert.match(html, /function updateSourceSpecificMetricLabels/);
  assert.match(html, /function getCostTrendSeries/);
  assert.match(html, /function updateCostTrendChart/);
});
