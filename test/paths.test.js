const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const {
  getDefaultCodexSessionsDir,
  resolveSessionsDir
} = require('../src/paths');

test('getDefaultCodexSessionsDir uses USERPROFILE on Windows', () => {
  assert.equal(
    getDefaultCodexSessionsDir({
      platform: 'win32',
      env: { USERPROFILE: 'C:\\Users\\Ada' },
      homedir: () => 'ignored'
    }),
    'C:\\Users\\Ada\\.codex\\sessions'
  );
});

test('getDefaultCodexSessionsDir uses home directory on macOS and Linux', () => {
  assert.equal(
    getDefaultCodexSessionsDir({
      platform: 'linux',
      env: {},
      homedir: () => '/home/ada'
    }),
    path.join('/home/ada', '.codex', 'sessions')
  );
});

test('resolveSessionsDir prefers explicit path', () => {
  assert.equal(
    resolveSessionsDir({
      explicitSessionsDir: 'custom-sessions',
      platform: 'win32',
      env: { USERPROFILE: 'C:\\Users\\Ada' },
      homedir: () => 'ignored'
    }),
    'custom-sessions'
  );
});
