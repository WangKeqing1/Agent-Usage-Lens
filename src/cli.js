const fs = require('node:fs');
const readline = require('node:readline/promises');
const { stdin: defaultStdin, stdout: defaultStdout } = require('node:process');

const { collectEventsFromDirectory } = require('./adapters/codex');
const { buildReportData } = require('./report-data');
const { resolveSessionsDir } = require('./paths');
const { formatStatusSnapshot, getLatestPrimarySnapshot } = require('./status');

const DEFAULT_OUTPUT_PATH = 'agent-usage-report.html';
const DEFAULT_SESSIONS_DIR = resolveSessionsDir();

function parseArgs(argv) {
  const options = {
    command: 'report',
    sessionsDir: null,
    outputPath: DEFAULT_OUTPUT_PATH,
    pretty: false,
    yes: false,
    help: false
  };

  const args = [...argv];
  if (['report', 'status', 'watch'].includes(args[0])) {
    options.command = args.shift();
  } else if (args[0] && !args[0].startsWith('-')) {
    throw new Error(`Unknown command: ${args[0]}`);
  }

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--sessions') {
      options.sessionsDir = args[++i];
    } else if (arg === '--output') {
      options.outputPath = args[++i];
    } else if (arg === '--pretty') {
      options.pretty = true;
    } else if (arg === '--yes' || arg === '-y') {
      options.yes = true;
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return options;
}

function printHelp(output = process.stdout) {
  output.write([
    'Usage: agent-usage-lens [command] [options]',
    '',
    'Commands:',
    '  report   Generate a local static HTML report (default)',
    '  status   Print the latest known Codex quota snapshot',
    '  watch    Start explicit temporary observation mode (planned)',
    '',
    'Options:',
    '  --sessions <path>  Codex sessions directory',
    `  --output <path>    Output HTML file, default: ${DEFAULT_OUTPUT_PATH}`,
    '  --pretty           Pretty-print embedded report data',
    '  -y, --yes          Skip confirmation prompts',
    '  -h, --help         Show help',
    ''
  ].join('\n'));
}

async function promptForConfirmation({ stdin = defaultStdin, stdout = defaultStdout } = {}) {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  try {
    const answer = await rl.question('Continue? [Y/n] ');
    return !/^n(o)?$/i.test(answer.trim());
  } finally {
    rl.close();
  }
}

function printTrustNotice({ output, sessionsDir }) {
  output.write([
    `Found Codex sessions: ${sessionsDir}`,
    '',
    'This tool will read this directory locally and generate a static HTML report.',
    'No server will be started. No data will be uploaded.',
    ''
  ].join('\n'));
}

async function buildCodexReport({ sessionsDir, generatedAt = new Date() }) {
  const events = await collectEventsFromDirectory(sessionsDir);
  return buildReportData({
    events,
    generatedAt,
    sourceDir: sessionsDir
  });
}

async function runCli(argv = process.argv.slice(2), deps = {}) {
  const stdout = deps.stdout || process.stdout;
  const stderr = deps.stderr || process.stderr;
  const confirm = deps.confirm || promptForConfirmation;
  const existsSync = deps.existsSync || fs.existsSync;
  const writeFileSync = deps.writeFileSync || fs.writeFileSync;

  const options = parseArgs(argv);
  if (options.help) {
    printHelp(stdout);
    return 0;
  }

  if (options.command === 'watch') {
    stdout.write('watch mode is planned. No local server was started.\n');
    return 0;
  }

  const sessionsDir = resolveSessionsDir({ explicitSessionsDir: options.sessionsDir });
  if (!existsSync(sessionsDir)) {
    stderr.write(`Sessions directory not found: ${sessionsDir}\nPass --sessions <path> to choose a Codex sessions directory.\n`);
    return 1;
  }

  if (!options.yes) {
    printTrustNotice({ output: stdout, sessionsDir });
    const confirmed = await confirm({ stdin: deps.stdin, stdout });
    if (!confirmed) {
      stdout.write('No report was generated.\n');
      return 1;
    }
  }

  const reportData = await buildCodexReport({ sessionsDir });

  if (options.command === 'status') {
    stdout.write(formatStatusSnapshot(getLatestPrimarySnapshot(reportData)));
    return 0;
  }

  const { renderReportHtmlFromFile } = require('./report-html');
  const html = renderReportHtmlFromFile({
    reportData,
    pretty: options.pretty
  });
  writeFileSync(options.outputPath, html);
  stdout.write(`Report written to ${options.outputPath}\n`);
  stdout.write(`Events: ${reportData.summary.eventCount}\n`);
  return 0;
}

async function main(argv = process.argv.slice(2)) {
  const exitCode = await runCli(argv);
  if (exitCode) {
    process.exitCode = exitCode;
  }
}

module.exports = {
  DEFAULT_OUTPUT_PATH,
  DEFAULT_SESSIONS_DIR,
  buildCodexReport,
  main,
  parseArgs,
  printHelp,
  promptForConfirmation,
  runCli
};
