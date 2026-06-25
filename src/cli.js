const fs = require('node:fs');
const readline = require('node:readline/promises');
const { stdin: defaultStdin, stdout: defaultStdout } = require('node:process');

const { collectEventsFromDirectory: collectCodexEventsFromDirectory } = require('./adapters/codex');
const { collectEventsFromDirectory: collectClaudeCodeEventsFromDirectory } = require('./adapters/claude-code');
const { buildMultiSourceReportData } = require('./report-data');
const {
  getDefaultClaudeCodeProjectsDir,
  resolveSessionsDir
} = require('./paths');
const { formatStatusSnapshot, getLatestPrimarySnapshot } = require('./status');

const DEFAULT_OUTPUT_PATH = 'agent-usage-report.html';
const DEFAULT_SESSIONS_DIR = resolveSessionsDir();
const DEFAULT_CLAUDE_PROJECTS_DIR = getDefaultClaudeCodeProjectsDir();
const SOURCE_LABELS = {
  codex: 'Codex',
  'claude-code': 'Claude Code'
};

function parseArgs(argv) {
  const options = {
    command: 'report',
    codexSessionsDir: null,
    claudeProjectsDir: null,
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
      options.codexSessionsDir = args[++i];
    } else if (arg === '--codex-sessions') {
      options.codexSessionsDir = args[++i];
    } else if (arg === '--claude-projects') {
      options.claudeProjectsDir = args[++i];
    } else if (arg === '--source') {
      args[++i];
      throw new Error('--source was removed; reports always include all supported sources. Use --codex-sessions and --claude-projects to override input directories.');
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
    '  --codex-sessions <path>  Codex sessions directory override',
    '  --claude-projects <path>  Claude Code projects directory override',
    '  --sessions <path>        Legacy alias for --codex-sessions',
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

function getSourceLabel(sourceType) {
  return SOURCE_LABELS[sourceType] || sourceType || 'Codex';
}

function printTrustNotice({ output, codexSessionsDir, claudeProjectsDir }) {
  output.write([
    `Codex data path: ${codexSessionsDir}`,
    `Claude Code data path: ${claudeProjectsDir}`,
    '',
    'This tool will read these directories locally and generate a static HTML report.',
    'No server will be started. No data will be uploaded.',
    ''
  ].join('\n'));
}

async function collectSource({ label, sourceDir, collectEventsFromDirectory, existsSync = fs.existsSync }) {
  if (!sourceDir || !existsSync(sourceDir)) {
    return {
      label,
      sourceDir,
      available: false,
      events: []
    };
  }

  return {
    label,
    sourceDir,
    available: true,
    events: await collectEventsFromDirectory(sourceDir)
  };
}

async function buildMultiSourceReport({
  codexSessionsDir = DEFAULT_SESSIONS_DIR,
  claudeProjectsDir = DEFAULT_CLAUDE_PROJECTS_DIR,
  generatedAt = new Date(),
  existsSync = fs.existsSync
} = {}) {
  const [codex, claudeCode] = await Promise.all([
    collectSource({
      label: getSourceLabel('codex'),
      sourceDir: codexSessionsDir,
      collectEventsFromDirectory: collectCodexEventsFromDirectory,
      existsSync
    }),
    collectSource({
      label: getSourceLabel('claude-code'),
      sourceDir: claudeProjectsDir,
      collectEventsFromDirectory: collectClaudeCodeEventsFromDirectory,
      existsSync
    })
  ]);

  return buildMultiSourceReportData({
    generatedAt,
    sources: {
      codex,
      'claude-code': claudeCode
    }
  });
}

async function buildReport({ codexSessionsDir, claudeProjectsDir, generatedAt = new Date(), existsSync = fs.existsSync } = {}) {
  return buildMultiSourceReport({
    codexSessionsDir,
    claudeProjectsDir,
    generatedAt,
    existsSync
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

  const codexSessionsDir = resolveSessionsDir({ explicitSessionsDir: options.codexSessionsDir });
  const claudeProjectsDir = options.claudeProjectsDir || DEFAULT_CLAUDE_PROJECTS_DIR;

  if (!options.yes) {
    printTrustNotice({ output: stdout, codexSessionsDir, claudeProjectsDir });
    const confirmed = await confirm({ stdin: deps.stdin, stdout });
    if (!confirmed) {
      stdout.write('No report was generated.\n');
      return 1;
    }
  }

  const reportData = await buildReport({ codexSessionsDir, claudeProjectsDir, existsSync });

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
  DEFAULT_CLAUDE_PROJECTS_DIR,
  DEFAULT_SESSIONS_DIR,
  buildReport,
  buildMultiSourceReport,
  main,
  parseArgs,
  printHelp,
  promptForConfirmation,
  runCli
};
