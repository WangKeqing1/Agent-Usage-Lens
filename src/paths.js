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

function getDefaultClaudeCodeProjectsDir({
  platform = process.platform,
  env = process.env,
  homedir = os.homedir
} = {}) {
  if (platform === 'win32') {
    const userHome = env.USERPROFILE || homedir();
    return path.join(userHome, '.claude', 'projects');
  }

  return path.join(homedir(), '.claude', 'projects');
}

function resolveSourceDir({
  sourceType = 'codex',
  explicitSessionsDir,
  platform = process.platform,
  env = process.env,
  homedir = os.homedir
} = {}) {
  if (explicitSessionsDir) {
    return explicitSessionsDir;
  }

  if (sourceType === 'claude-code') {
    return getDefaultClaudeCodeProjectsDir({ platform, env, homedir });
  }

  return getDefaultCodexSessionsDir({ platform, env, homedir });
}

function resolveSessionsDir({
  explicitSessionsDir,
  platform = process.platform,
  env = process.env,
  homedir = os.homedir
} = {}) {
  return resolveSourceDir({
    sourceType: 'codex',
    explicitSessionsDir,
    platform,
    env,
    homedir
  });
}

module.exports = {
  getDefaultClaudeCodeProjectsDir,
  getDefaultCodexSessionsDir,
  resolveSourceDir,
  resolveSessionsDir
};
