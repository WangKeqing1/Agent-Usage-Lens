(function initBrowserImport(root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.AgentUsageBrowserImport = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function createBrowserImportApi() {
  const COST_PER_1M_INPUT = 5.0;
  const COST_PER_1M_OUTPUT = 15.0;
  const MAX_SCAN_DEPTH = 8;
  const MAX_JSONL_FILES = 5000;

  const CLAUDE_PRICING_PER_1M = [
    { pattern: /fable/i, input: 10, cacheWrite: 12.5, cacheRead: 1, output: 50 },
    { pattern: /opus/i, input: 5, cacheWrite: 6.25, cacheRead: 0.5, output: 25 },
    { pattern: /sonnet/i, input: 3, cacheWrite: 3.75, cacheRead: 0.3, output: 15 },
    { pattern: /haiku/i, input: 1, cacheWrite: 1.25, cacheRead: 0.1, output: 5 }
  ];

  function roundCost(value) {
    return Math.round(value * 1000000) / 1000000;
  }

  function toNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
  }

  function sumNumericValues(value) {
    if (typeof value === 'number' || typeof value === 'string') {
      return toNumber(value);
    }

    if (Array.isArray(value)) {
      return value.reduce((sum, item) => sum + sumNumericValues(item), 0);
    }

    if (value && typeof value === 'object') {
      return Object.values(value).reduce((sum, item) => sum + sumNumericValues(item), 0);
    }

    return 0;
  }

  function getCacheCreationInputTokens(usage) {
    if (Object.hasOwn(usage, 'cache_creation_input_tokens')) {
      return toNumber(usage.cache_creation_input_tokens);
    }

    return sumNumericValues(usage.cache_creation);
  }

  function getClaudePricingForModel(model) {
    const modelName = String(model || '');
    return CLAUDE_PRICING_PER_1M.find((pricing) => pricing.pattern.test(modelName)) || null;
  }

  function estimateClaudeApiCostUsd({ model, usage }) {
    const pricing = getClaudePricingForModel(model);
    if (!pricing || !usage) {
      return 0;
    }

    const inputTokens = toNumber(usage.input_tokens);
    const cacheWriteTokens = getCacheCreationInputTokens(usage);
    const cacheReadTokens = toNumber(usage.cache_read_input_tokens);
    const outputTokens = toNumber(usage.output_tokens);

    return roundCost(
      (inputTokens / 1000000) * pricing.input +
      (cacheWriteTokens / 1000000) * pricing.cacheWrite +
      (cacheReadTokens / 1000000) * pricing.cacheRead +
      (outputTokens / 1000000) * pricing.output
    );
  }

  function parseJson(line) {
    try {
      return JSON.parse(line);
    } catch {
      return null;
    }
  }

  function parseCodexJsonlLine(line) {
    const data = parseJson(line);
    if (!data || data.type !== 'event_msg' || data.payload?.type !== 'token_count') {
      return null;
    }

    const usage = data.payload.info?.last_token_usage;
    const primary = data.payload.rate_limits?.primary;
    if (!usage || !primary) {
      return null;
    }

    const timestamp = new Date(data.timestamp).getTime();
    if (!Number.isFinite(timestamp)) {
      return null;
    }

    const inputTokens = usage.input_tokens || 0;
    const outputTokens = usage.output_tokens || 0;

    return {
      timestamp,
      source: 'codex',
      inputTokens,
      outputTokens,
      estimatedApiCostUsd: roundCost(
        (inputTokens / 1000000) * COST_PER_1M_INPUT +
        (outputTokens / 1000000) * COST_PER_1M_OUTPUT
      ),
      primaryUsedPercent: primary.used_percent ?? null,
      primaryResetsAt: primary.resets_at ?? null
    };
  }

  function parseClaudeCodeJsonlLine(line) {
    const data = parseJson(line);
    if (!data) {
      return null;
    }

    const usage = data.message?.usage || data.usage;
    if (!usage || typeof usage !== 'object') {
      return null;
    }

    const timestamp = new Date(data.timestamp).getTime();
    if (!Number.isFinite(timestamp)) {
      return null;
    }

    const inputTokens =
      toNumber(usage.input_tokens) +
      getCacheCreationInputTokens(usage) +
      toNumber(usage.cache_read_input_tokens);
    const outputTokens = toNumber(usage.output_tokens);
    const model = data.message?.model || data.model;

    if (inputTokens === 0 && outputTokens === 0) {
      return null;
    }

    return {
      timestamp,
      source: 'claude-code',
      inputTokens,
      outputTokens,
      estimatedApiCostUsd: estimateClaudeApiCostUsd({ model, usage }),
      primaryUsedPercent: null,
      primaryResetsAt: null
    };
  }

  function parseJsonlText(text, sourceType) {
    const parser = sourceType === 'claude-code'
      ? parseClaudeCodeJsonlLine
      : parseCodexJsonlLine;

    return String(text || '')
      .split(/\r?\n/)
      .map((line) => parser(line))
      .filter(Boolean);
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
      inputTokens: row[1] || 0,
      outputTokens: row[2] || 0,
      estimatedApiCostUsd: row[3] || 0,
      primaryUsedPercent: row[4] ?? null,
      primaryResetsAt: row[5] ?? null,
      source: row[6] || 'codex'
    };
  }

  function normalizeEvent(event, sourceType = 'codex') {
    if (Array.isArray(event)) {
      const normalized = usageEventFromCompact(event);
      return {
        ...normalized,
        source: event[6] || sourceType
      };
    }

    return {
      timestamp: event.timestamp,
      source: event.source || sourceType,
      inputTokens: event.inputTokens || 0,
      outputTokens: event.outputTokens || 0,
      estimatedApiCostUsd: event.estimatedApiCostUsd || 0,
      primaryUsedPercent: event.primaryUsedPercent ?? null,
      primaryResetsAt: event.primaryResetsAt ?? null
    };
  }

  function summarizeEvents(events) {
    const normalized = events.map((event) => normalizeEvent(event)).sort((a, b) => a.timestamp - b.timestamp);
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

  function buildSourceData(sourceType, source = {}) {
    const sortedEvents = (source.events || [])
      .map((event) => normalizeEvent(event, sourceType))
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

  function emptySource(sourceType) {
    return {
      label: sourceType === 'claude-code' ? 'Claude Code' : 'Codex',
      sourceDir: null,
      available: false,
      events: []
    };
  }

  function buildBrowserReportData({ existingReportData = {}, importedSource, generatedAt = new Date() }) {
    const sources = {
      codex: emptySource('codex'),
      'claude-code': emptySource('claude-code'),
      ...(existingReportData.sources || {})
    };

    sources[importedSource.sourceType] = {
      label: importedSource.label || emptySource(importedSource.sourceType).label,
      sourceDir: importedSource.sourceDir || null,
      available: true,
      events: importedSource.events || []
    };

    return buildMultiSourceReportData({
      generatedAt,
      sources
    });
  }

  async function collectJsonlFilesFromHandle(directoryHandle, options = {}) {
    const {
      depth = 0,
      maxDepth = MAX_SCAN_DEPTH,
      maxFiles = MAX_JSONL_FILES,
      path = ''
    } = options;
    const files = [];

    if (!directoryHandle || typeof directoryHandle.entries !== 'function') {
      throw new Error('Directory handle does not support recursive scanning.');
    }

    for await (const [name, handle] of directoryHandle.entries()) {
      if (files.length >= maxFiles) {
        break;
      }

      const entryPath = path ? `${path}/${name}` : name;
      if (handle.kind === 'file' && name.toLowerCase().endsWith('.jsonl')) {
        files.push({ path: entryPath, handle });
      } else if (handle.kind === 'directory' && depth < maxDepth) {
        const nested = await collectJsonlFilesFromHandle(handle, {
          depth: depth + 1,
          maxDepth,
          maxFiles: maxFiles - files.length,
          path: entryPath
        });
        files.push(...nested);
      }
    }

    return files;
  }

  async function collectEventsFromDirectoryHandle(directoryHandle, sourceType) {
    const files = await collectJsonlFilesFromHandle(directoryHandle);
    const events = [];

    for (const fileEntry of files) {
      const file = await fileEntry.handle.getFile();
      const text = await file.text();
      events.push(...parseJsonlText(text, sourceType));
    }

    return {
      events: events.sort((a, b) => a.timestamp - b.timestamp),
      fileCount: files.length
    };
  }

  return {
    buildBrowserReportData,
    collectEventsFromDirectoryHandle,
    collectJsonlFilesFromHandle,
    parseClaudeCodeJsonlLine,
    parseCodexJsonlLine,
    parseJsonlText
  };
});
