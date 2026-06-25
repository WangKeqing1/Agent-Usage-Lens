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
    codexSessionsDir: null,
    claudeProjectsDir: null,
    outputPath: DEFAULT_OUTPUT_PATH,
    pretty: false,
    yes: false,
    help: false
  });
});

test('parseArgs accepts report options', () => {
  assert.deepEqual(parseArgs(['report', '--codex-sessions', 'codex-custom', '--claude-projects', 'claude-custom', '--output', 'out.html', '--yes', '--pretty']), {
    command: 'report',
    codexSessionsDir: 'codex-custom',
    claudeProjectsDir: 'claude-custom',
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
  assert.throws(() => parseArgs(['report', '--source', 'claude-code']), /--source was removed/);
});

test('runCli asks for confirmation before report unless --yes is used', async () => {
  const codexDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-usage-lens-cli-codex-'));
  const claudeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-usage-lens-cli-claude-'));
  const output = [];

  const result = await runCli(['report', '--codex-sessions', codexDir, '--claude-projects', claudeDir, '--output', path.join(codexDir, 'report.html')], {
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

test('runCli generates one multi-source report from explicit source paths', async () => {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-usage-lens-cli-sources-'));
  const codexDir = path.join(rootDir, 'codex');
  const claudeDir = path.join(rootDir, 'claude');
  const outputPath = path.join(rootDir, 'report.html');
  const output = [];
  fs.mkdirSync(codexDir);
  fs.mkdirSync(claudeDir);
  fs.writeFileSync(path.join(codexDir, 'session.jsonl'), JSON.stringify({
    timestamp: '2026-06-25T02:00:00.000Z',
    type: 'event_msg',
    payload: {
      type: 'token_count',
      info: {
        last_token_usage: {
          input_tokens: 100,
          output_tokens: 30,
          total_tokens: 130
        }
      },
      rate_limits: {
        primary: {
          used_percent: 42,
          resets_at: 1782359349
        }
      }
    }
  }));
  fs.writeFileSync(path.join(claudeDir, 'session.jsonl'), JSON.stringify({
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

  const result = await runCli(['report', '--codex-sessions', codexDir, '--claude-projects', claudeDir, '--output', outputPath, '--yes'], {
    stdout: { write: (chunk) => output.push(chunk) },
    stderr: { write: (chunk) => output.push(chunk) }
  });

  assert.equal(result, 0);
  assert.match(output.join(''), /Events: 2/);
  const html = fs.readFileSync(outputPath, 'utf8');
  assert.match(html, /"sourceType":"all"/);
  assert.match(html, /"codex"/);
  assert.match(html, /"claude-code"/);
  assert.match(html, /\[1782352800000,100,30,0\.00095,42,1782359349,"codex"\]/);
  assert.match(html, /\[1782360000000,60,7,0\.000365,null,null,"claude-code"\]/);
});
