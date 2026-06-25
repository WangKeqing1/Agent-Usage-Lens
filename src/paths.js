const os = require('node:os');
const path = require('node:path');

function getDefaultCodexSessionsDir({
  platform = process.platform,
  env = process.env,
  homedir = os.homedir
} = {}) {
  if (platform === 'win32') {
    const userHome = env.USERPROFILE || homedir();
    return path.join(userHome, '.codex', 'sessions');
  }

  return path.join(homedir(), '.codex', 'sessions');
}

function resolveSessionsDir({
  explicitSessionsDir,
  platform = process.platform,
  env = process.env,
  homedir = os.homedir
} = {}) {
  return explicitSessionsDir || getDefaultCodexSessionsDir({ platform, env, homedir });
}

module.exports = {
  getDefaultCodexSessionsDir,
  resolveSessionsDir
};
