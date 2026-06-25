function getLatestPrimarySnapshot(reportData) {
  const events = Array.isArray(reportData?.events) ? reportData.events : [];
  const latest = [...events]
    .reverse()
    .find((event) => event[4] !== null && event[4] !== undefined);

  if (!latest) {
    return {
      available: false,
      reason: 'No Primary quota data was found in the scanned Codex events.'
    };
  }

  const usedPercent = Math.max(0, Math.min(100, Number(latest[4]) || 0));
  const remainingPercent = Math.max(0, Math.round((100 - usedPercent) * 100) / 100);
  const resetsAt = latest[5] ?? null;

  return {
    available: true,
    usedPercent,
    remainingPercent,
    resetsAt,
    resetsAtIso: resetsAt ? new Date(resetsAt * 1000).toISOString() : null
  };
}

function formatStatusSnapshot(snapshot) {
  if (!snapshot.available) {
    return `${snapshot.reason}\n`;
  }

  const resetText = snapshot.resetsAtIso
    ? `Reset: ${snapshot.resetsAtIso}`
    : 'Reset: unavailable';

  return [
    `Codex Primary remaining: ${snapshot.remainingPercent}%`,
    `Used: ${snapshot.usedPercent}%`,
    resetText,
    ''
  ].join('\n');
}

module.exports = {
  formatStatusSnapshot,
  getLatestPrimarySnapshot
};
