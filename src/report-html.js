const fs = require('node:fs');
const path = require('node:path');

const { serializeReportData } = require('./report-data');

const DEFAULT_TEMPLATE_PATH = path.join(__dirname, '..', 'report.html');
const DEFAULT_ACTIVITY_UTILS_PATH = path.join(__dirname, '..', 'activity-utils.js');
const DEFAULT_BROWSER_IMPORT_PATH = path.join(__dirname, '..', 'browser-import.js');

function renderReportHtml({
  template,
  reportData,
  activityUtilsScript = '',
  browserImportScript = '',
  pretty = false
}) {
  const helperScript = activityUtilsScript
    ? `<script>\n${activityUtilsScript}\n</script>`
    : '';
  const browserScript = browserImportScript
    ? `<script>\n${browserImportScript}\n</script>`
    : '';
  const dataScript = `<script>\n${serializeReportData(reportData, { pretty })}</script>`;
  const injectedScripts = [helperScript, browserScript, dataScript].filter(Boolean).join('\n');
  const withoutExternalScripts = template
    .replace(/\s*<script\s+src=["']\.\/activity-utils\.js["']><\/script>/, '')
    .replace(/\s*<script\s+src=["']\.\/browser-import\.js["']><\/script>/, '')
    .replace(/\s*<script\s+src=["']\.\/report-data\.js["']><\/script>/, '');
  const dashboardScriptNeedles = [
    '<script>\n    const activity = window.CodexActivity;',
    '<script>const reportData = window.CODEX_REPORT_DATA'
  ];

  for (const needle of dashboardScriptNeedles) {
    if (withoutExternalScripts.includes(needle)) {
      return withoutExternalScripts.replace(needle, `${injectedScripts}\n\n  ${needle}`);
    }
  }

  if (withoutExternalScripts.includes('</head>')) {
    return withoutExternalScripts.replace('</head>', `  ${injectedScripts}\n</head>`);
  }

  return `${injectedScripts}\n${withoutExternalScripts}`;
}

function renderReportHtmlFromFile({
  templatePath = DEFAULT_TEMPLATE_PATH,
  activityUtilsPath = DEFAULT_ACTIVITY_UTILS_PATH,
  browserImportPath = DEFAULT_BROWSER_IMPORT_PATH,
  reportData,
  pretty = false
}) {
  return renderReportHtml({
    template: fs.readFileSync(templatePath, 'utf8'),
    activityUtilsScript: fs.readFileSync(activityUtilsPath, 'utf8'),
    browserImportScript: fs.readFileSync(browserImportPath, 'utf8'),
    reportData,
    pretty
  });
}

module.exports = {
  DEFAULT_ACTIVITY_UTILS_PATH,
  DEFAULT_BROWSER_IMPORT_PATH,
  DEFAULT_TEMPLATE_PATH,
  renderReportHtml,
  renderReportHtmlFromFile
};
