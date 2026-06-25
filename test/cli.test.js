const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const {
  DEFAULT_OUTPUT_PATH,
  parseArgs,
  runCli
} = require('../src/cli');

test('parseArgs defaults to report command', () => {
  assert.deepEqual(parseArgs([]), {
    command: 'report',
    sessionsDir: null,
    outputPath: DEFAULT_OUTPUT_PATH,
    pretty: false,
    yes: false,
    help: false
  });
});

test('parseArgs accepts report options', () => {
  assert.deepEqual(parseArgs(['report', '--sessions', 'custom', '--output', 'out.html', '--yes', '--pretty']), {
    command: 'report',
    sessionsDir: 'custom',
    outputPath: 'out.html',
    pretty: true,
    yes: true,
    help: false
  });
});

test('parseArgs accepts status and watch commands', () => {
  assert.equal(parseArgs(['status']).command, 'status');
  assert.equal(parseArgs(['watch']).command, 'watch');
});

test('parseArgs rejects unknown commands and options', () => {
  assert.throws(() => parseArgs(['serve']), /Unknown command: serve/);
  assert.throws(() => parseArgs(['report', '--wat']), /Unknown argument: --wat/);
});

test('runCli asks for confirmation before report unless --yes is used', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-usage-lens-cli-'));
  const output = [];

  const result = await runCli(['report', '--sessions', dir, '--output', path.join(dir, 'report.html')], {
    stdout: { write: (chunk) => output.push(chunk) },
    stderr: { write: (chunk) => output.push(chunk) },
    confirm: async () => false
  });

  assert.equal(result, 1);
  assert.match(output.join(''), /No report was generated/);
});

test('runCli supports watch placeholder without starting a server', async () => {
  const output = [];

  const result = await runCli(['watch'], {
    stdout: { write: (chunk) => output.push(chunk) },
    stderr: { write: (chunk) => output.push(chunk) },
    confirm: async () => true
  });

  assert.equal(result, 0);
  assert.match(output.join(''), /watch mode is planned/i);
  assert.match(output.join(''), /No local server was started/);
});
