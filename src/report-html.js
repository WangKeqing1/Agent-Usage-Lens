const fs = require('node:fs');
const path = require('node:path');

const { serializeReportData } = require('./report-data');

const DEFAULT_TEMPLATE_PATH = path.join(__dirname, '..', 'report.html');

function renderReportHtml({ template, reportData, pretty = false }) {
  const dataScript = `<script>\n${serializeReportData(reportData, { pretty })}</script>`;
  const withoutExternalData = template.replace(/\s*<script\s+src=["']\.\/report-data\.js["']><\/script>/, '');
  const dashboardScriptNeedles = [
    '<script>\n    const activity = window.CodexActivity;',
    '<script>const reportData = window.CODEX_REPORT_DATA'
  ];

  for (const needle of dashboardScriptNeedles) {
    if (withoutExternalData.includes(needle)) {
      return withoutExternalData.replace(needle, `${dataScript}\n\n  ${needle}`);
    }
  }

  if (withoutExternalData.includes('</head>')) {
    return withoutExternalData.replace('</head>', `  ${dataScript}\n</head>`);
  }

  return `${dataScript}\n${withoutExternalData}`;
}

function renderReportHtmlFromFile({
  templatePath = DEFAULT_TEMPLATE_PATH,
  reportData,
  pretty = false
}) {
  return renderReportHtml({
    template: fs.readFileSync(templatePath, 'utf8'),
    reportData,
    pretty
  });
}

module.exports = {
  DEFAULT_TEMPLATE_PATH,
  renderReportHtml,
  renderReportHtmlFromFile
};
