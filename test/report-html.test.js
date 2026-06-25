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

test('renderReportHtml removes activity-utils.js and embeds activity helpers', () => {
  const template = [
    '<html><head>',
    '<script src="./activity-utils.js"></script>',
    '<script src="./report-data.js"></script>',
    '</head><body></body></html>'
  ].join('');

  const html = renderReportHtml({
    template,
    reportData: { events: [] },
    activityUtilsScript: 'window.CodexActivity = { ok: true };'
  });

  assert.equal(html.includes('./activity-utils.js'), false);
  assert.match(html, /window\.CodexActivity = \{ ok: true \};/);
});

test('renderReportHtml removes browser-import.js and embeds browser import helpers', () => {
  const template = [
    '<html><head>',
    '<script src="./browser-import.js"></script>',
    '<script src="./report-data.js"></script>',
    '</head><body></body></html>'
  ].join('');

  const html = renderReportHtml({
    template,
    reportData: { events: [] },
    browserImportScript: 'window.AgentUsageBrowserImport = { ok: true };'
  });

  assert.equal(html.includes('./browser-import.js'), false);
  assert.match(html, /window\.AgentUsageBrowserImport = \{ ok: true \};/);
});

test('renderReportHtml injects before the inline dashboard script', () => {
  const template = '<script src="./report-data.js"></script><script>const reportData = window.CODEX_REPORT_DATA || null;</script>';
  const html = renderReportHtml({ template, reportData: { events: [] } });

  assert.ok(
    html.indexOf('window.CODEX_REPORT_DATA') < html.indexOf('const reportData = window.CODEX_REPORT_DATA')
  );
});
