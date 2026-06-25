const COST_PER_1M_INPUT = 5.0;
const COST_PER_1M_OUTPUT = 15.0;

function roundCost(value) {
  return Math.round(value * 1000000) / 1000000;
}

function compactUsageEvent(event) {
  return [
    event.timestamp,
    event.inputTokens || 0,
    event.outputTokens || 0,
    event.estimatedApiCostUsd || 0,
    event.primaryUsedPercent ?? null,
    event.primaryResetsAt ?? null,
    event.source || 'codex'
  ];
}

function usageEventFromCompact(row) {
  return {
    timestamp: row[0],
    source: 'codex',
    inputTokens: row[1] || 0,
    outputTokens: row[2] || 0,
    estimatedApiCostUsd: row[3] || 0,
    primaryUsedPercent: row[4] ?? null,
    primaryResetsAt: row[5] ?? null,
    source: row[6] || 'codex'
  };
}

function normalizeEvent(event) {
  if (Array.isArray(event)) {
    return usageEventFromCompact(event);
  }

  return {
    timestamp: event.timestamp,
    source: event.source || 'codex',
    inputTokens: event.inputTokens || 0,
    outputTokens: event.outputTokens || 0,
    estimatedApiCostUsd: event.estimatedApiCostUsd || 0,
    primaryUsedPercent: event.primaryUsedPercent ?? null,
    primaryResetsAt: event.primaryResetsAt ?? null
  };
}

function normalizeEventForSource(event, sourceType) {
  const normalized = normalizeEvent(event);
  const compactRowWithoutSource = Array.isArray(event) && event[6] === undefined;
  const objectWithoutSource = !Array.isArray(event) && !event.source;

  if (compactRowWithoutSource || objectWithoutSource) {
    return {
      ...normalized,
      source: sourceType || 'codex'
    };
  }

  return normalized;
}

function summarizeEvents(events) {
  const normalized = events.map(normalizeEvent).sort((a, b) => a.timestamp - b.timestamp);
  const totals = normalized.reduce(
    (acc, event) => {
      acc.inputTokens += event.inputTokens || 0;
      acc.outputTokens += event.outputTokens || 0;
      acc.estimatedApiCostUsd += event.estimatedApiCostUsd || 0;
      return acc;
    },
    {
      inputTokens: 0,
      outputTokens: 0,
      estimatedApiCostUsd: 0
    }
  );

  return {
    eventCount: normalized.length,
    firstEventAt: normalized.length ? new Date(normalized[0].timestamp).toISOString() : null,
    lastEventAt: normalized.length ? new Date(normalized[normalized.length - 1].timestamp).toISOString() : null,
    inputTokens: totals.inputTokens,
    outputTokens: totals.outputTokens,
    totalTokens: totals.inputTokens + totals.outputTokens,
    estimatedApiCostUsd: roundCost(totals.estimatedApiCostUsd)
  };
}

function buildReportData({ events, generatedAt = new Date(), sourceDir, sourceType = 'codex' }) {
  const sortedEvents = events
    .map((event) => normalizeEventForSource(event, sourceType))
    .sort((a, b) => a.timestamp - b.timestamp);

  return {
    generatedAt: generatedAt.toISOString(),
    sourceType,
    sourceDir,
    pricing: {
      inputPerMillionUsd: COST_PER_1M_INPUT,
      outputPerMillionUsd: COST_PER_1M_OUTPUT
    },
    summary: summarizeEvents(sortedEvents),
    events: sortedEvents.map(compactUsageEvent)
  };
}

function buildSourceData(sourceType, source = {}) {
  const sortedEvents = (source.events || [])
    .map((event) => normalizeEventForSource(event, sourceType))
    .sort((a, b) => a.timestamp - b.timestamp);

  return {
    sourceType,
    label: source.label || sourceType,
    sourceDir: source.sourceDir || null,
    available: source.available !== false,
    summary: summarizeEvents(sortedEvents),
    events: sortedEvents.map(compactUsageEvent)
  };
}

function buildMultiSourceReportData({ sources = {}, generatedAt = new Date() }) {
  const builtSources = {};
  const combinedEvents = [];

  for (const [sourceType, source] of Object.entries(sources)) {
    const sourceData = buildSourceData(sourceType, source);
    builtSources[sourceType] = sourceData;
    combinedEvents.push(...sourceData.events);
  }

  combinedEvents.sort((a, b) => a[0] - b[0]);

  return {
    generatedAt: generatedAt.toISOString(),
    sourceType: 'all',
    sourceDir: null,
    sources: builtSources,
    pricing: {
      inputPerMillionUsd: COST_PER_1M_INPUT,
      outputPerMillionUsd: COST_PER_1M_OUTPUT
    },
    summary: summarizeEvents(combinedEvents),
    events: combinedEvents
  };
}

function serializeReportData(reportData, { pretty = false } = {}) {
  const json = JSON.stringify(reportData, null, pretty ? 2 : 0);
  return `window.CODEX_REPORT_DATA = ${json};\n`;
}

module.exports = {
  COST_PER_1M_INPUT,
  COST_PER_1M_OUTPUT,
  buildMultiSourceReportData,
  buildReportData,
  compactUsageEvent,
  normalizeEvent,
  roundCost,
  serializeReportData,
  summarizeEvents,
  usageEventFromCompact
};
