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
    sourceType: 'codex',
    sessionsDir: null,
    outputPath: DEFAULT_OUTPUT_PATH,
    pretty: false,
    yes: false,
    help: false
  });
});

test('parseArgs accepts report options', () => {
  assert.deepEqual(parseArgs(['report', '--source', 'claude-code', '--sessions', 'custom', '--output', 'out.html', '--yes', '--pretty']), {
    command: 'report',
    sourceType: 'claude-code',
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
  assert.throws(() => parseArgs(['report', '--source', 'cursor']), /Unknown source: cursor/);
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

test('runCli generates a Claude Code report from explicit sessions path', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-usage-lens-cli-claude-'));
  const outputPath = path.join(dir, 'report.html');
  const output = [];
  fs.writeFileSync(path.join(dir, 'session.jsonl'), JSON.stringify({
    timestamp: '2026-06-25T04:00:00.000Z',
    type: 'assistant',
    message: {
      model: 'claude-opus-4-8',
      usage: {
        input_tokens: 10,
        cache_creation_input_tokens: 20,
        cache_read_input_tokens: 30,
        output_tokens: 7
      }
    }
  }));

  const result = await runCli(['report', '--source', 'claude-code', '--sessions', dir, '--output', outputPath, '--yes'], {
    stdout: { write: (chunk) => output.push(chunk) },
    stderr: { write: (chunk) => output.push(chunk) }
  });

  assert.equal(result, 0);
  assert.match(output.join(''), /Events: 1/);
  const html = fs.readFileSync(outputPath, 'utf8');
  assert.match(html, /"sourceType":"claude-code"/);
  assert.match(html, /\[1782360000000,60,7,0\.000365,null,null\]/);
});
