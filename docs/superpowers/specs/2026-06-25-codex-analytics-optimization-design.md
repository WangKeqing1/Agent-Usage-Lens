# Codex Analytics Optimization Design

Date: 2026-06-25

## Goal

Turn the current one-off Codex usage report into a small maintainable local tool. The report must still open by double-clicking an HTML file on Windows, while improving data loading, project structure, chart readability, and empty/error states.

## Current State

The project has three untracked files:

- `analyze.js` scans `C:\Users\Administrator\.codex\sessions`, extracts `token_count` events, and rewrites `report.html`.
- `template.html` contains the dashboard UI, chart logic, and a placeholder for embedded event data.
- `report.html` is a generated copy of the template with thousands of events embedded inline.

This works, but the generated HTML is large, diffs are noisy, data and view code are coupled, and there is no README, ignore file, or automated test coverage.

## Chosen Approach

Use a static local report with a separate JavaScript data file:

- Keep the double-click workflow.
- Generate `report-data.js` containing `window.CODEX_REPORT_DATA = {...}`.
- Keep the report page as a stable HTML file that loads `report-data.js` with a normal script tag.
- Treat generated report data as disposable output and keep source files readable in Git.

This avoids the browser restrictions that block `fetch("./report-data.json")` from local `file://` pages, while still removing large inline data from the HTML.

## Architecture

### Data Generation

`analyze.js` will become a small CLI:

- Default input: `C:\Users\Administrator\.codex\sessions`.
- Default output: `report-data.js`.
- Optional arguments:
  - `--sessions <path>`
  - `--output <path>`
  - `--pretty`
- Recursively read `.jsonl` files.
- Ignore malformed lines and non-token events.
- Extract each event as `[timestampMs, inputTokens, outputTokens, costUsd, primaryUsedPercent, primaryResetAt]`.
- Sort events by timestamp.
- Emit a summary object with event count, first/last timestamps, total input/output tokens, total tokens, and total estimated API cost.

### Report Page

The HTML page will load data from `report-data.js`:

```html
<script src="./report-data.js"></script>
```

The page will read `window.CODEX_REPORT_DATA`. If the variable is missing or has no events, it will render a clear empty/error state rather than blank charts.

### UI Refresh

Keep a dark analytics dashboard style, but make it calmer and denser:

- Header with report title, update range, and controls.
- Four metric cards: savings, total tokens, estimated 5H limit, depleted count.
- Main charts:
  - Daily input/output tokens.
  - Cumulative estimated savings.
  - 24-hour activity pattern.
  - Primary limit timeline with zoom.
- Improved number formatting for large tokens and currency.
- Better mobile layout with stable chart heights and controls that wrap cleanly.
- Reduced decorative blur so chart data remains the focus.

### Project Files

Add:

- `README.md` with usage and data privacy notes.
- `.gitignore` to ignore generated data and temporary files.
- `test/analyze.test.js` for parser, summarizer, and output-format coverage.

Refactor source into testable functions in `analyze.js`, exporting them when required as a module and running the CLI only when executed directly.

## Data Format

`report-data.js` will look like:

```js
window.CODEX_REPORT_DATA = {
  generatedAt: "2026-06-25T00:00:00.000Z",
  sourceDir: "C:\\Users\\Administrator\\.codex\\sessions",
  pricing: {
    inputPerMillionUsd: 5,
    outputPerMillionUsd: 15
  },
  summary: {
    eventCount: 0,
    firstEventAt: null,
    lastEventAt: null,
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    estimatedApiCostUsd: 0
  },
  events: []
};
```

## Error Handling

- Missing sessions directory: print a readable CLI error and write no output.
- Malformed `.jsonl` lines: skip them.
- Missing template dependencies from CDN: page still shows data-free shell text where possible, but charts require ECharts.
- Missing `report-data.js`: page shows instructions to run `node analyze.js`.
- Empty events: page shows an empty state instead of initializing misleading charts.

## Testing

Use Node's built-in test runner:

```powershell
node --test
```

Coverage targets:

- Recursively finds `.jsonl` files.
- Parses valid `token_count` events.
- Skips malformed JSON and irrelevant events.
- Computes cost and summary correctly.
- Writes a valid `window.CODEX_REPORT_DATA` assignment.

Manual verification:

- Run `node analyze.js`.
- Open `report.html` or `index.html` directly from the filesystem.
- Confirm dashboard renders with existing Codex session data.

## Scope Boundaries

This change will not introduce a bundler, dev server, framework, package manager dependency, database, authentication, or remote upload. It remains a local static reporting utility.
