# Agent Usage Lens Local Observer Design

Date: 2026-06-25

## Goal

Agent Usage Lens should become a local-first Agent usage observer, not a hosted web app or desktop shell. The product should feel transparent to developer users: it reads known local Agent logs only after an explicit terminal command, keeps all analysis on the machine, and presents results through an interactive HTML report.

The first implemented data source is Codex. Other Agent tools can appear in the interface as disabled placeholders, but they are not parsed in this milestone.

## Product Shape

The product has three command families:

- `report`: one-time local scan that generates a static HTML report.
- `status`: one-time terminal snapshot of current usage and reset windows.
- `watch`: explicit temporary observer for quota reminders and burn-down style usage hints.

The default command should be equivalent to `report`.

```powershell
npx agent-usage-lens
```

The command finds the default Codex sessions path, prints what it will read, states that no data will be uploaded, asks for confirmation, and then generates a local HTML report.

## Trust Model

Agent Usage Lens should avoid the two product shapes that feel suspicious for this audience:

- A Chromium desktop wrapper.
- A local HTTP server started by default.

The default flow should be a short-lived CLI process. It reads local files, writes a static HTML artifact, and exits. A browser is only used to display the generated result.

`watch` may start a local preview or live UI later, but only when the user explicitly runs `agent-usage-lens watch`. It must bind to `127.0.0.1`, print the watched path, and stop cleanly with `Ctrl+C`.

## First Milestone

The first milestone implements the report-oriented foundation:

1. Keep Codex as the only working data source.
2. Convert the current hard-coded local dashboard into a generated report artifact.
3. Add CLI behavior that automatically detects the Codex sessions directory.
4. Ask for terminal confirmation before reading the directory unless the user passes a non-interactive flag.
5. Generate a single report HTML file with embedded usage data that can be opened directly in a normal browser.
6. Keep the existing charts, filters, mobile layout, day comparison, and usage summary.
7. Add visible placeholders for future Agent data sources and usage hints.

The generated report should not depend on `report-data.js` being present beside it. The generated artifact should embed the report data directly or write a paired artifact only when the user explicitly asks for split output. The first milestone may continue using CDN-hosted UI libraries already used by the current page; the session data itself must be embedded locally and never sent to those CDNs.

## Commands

Initial command design:

```powershell
agent-usage-lens
agent-usage-lens report
agent-usage-lens report --sessions "C:\Users\Name\.codex\sessions"
agent-usage-lens report --output agent-usage-report.html
agent-usage-lens report --yes
agent-usage-lens status
agent-usage-lens watch
```

`status` starts as a lightweight snapshot that reuses the same parser and prints the latest known Primary reset data. If the information is not available in the scanned logs, it should say so plainly instead of inventing a quota value.

`watch` is documented in the first milestone but does not need a browser UI yet. When implemented, it should start with terminal output before adding any live web preview.

## Data Source Detection

Codex default paths:

- Windows: `%USERPROFILE%\.codex\sessions`
- macOS/Linux: `~/.codex/sessions`

The CLI should:

- Prefer an explicit `--sessions` path.
- Otherwise use the platform default path.
- Fail with a clear recovery message if the path does not exist.
- Never scan parent directories or unrelated user folders.

Future Agent sources should use adapter modules with the same output shape as Codex.

## Architecture

The current implementation mixes CLI scanning, Codex parsing, report data generation, and browser data serialization in `analyze.js`. This should be split into focused modules:

- `src/adapters/codex.js`: parse Codex JSONL records into usage events.
- `src/report-data.js`: normalize events, summarize totals, and compute report metadata.
- `src/report-html.js`: inject report data into the HTML template and write the final artifact.
- `src/cli.js`: parse commands, detect paths, prompt for confirmation, and call the report/status/watch workflows.
- `report.html`: remain the visual template, but no longer require local `report-data.js` for generated output.

The existing `analyze.js` can remain as a compatibility wrapper during migration.

Unified event shape:

```js
{
  timestamp: number,
  source: "codex",
  inputTokens: number,
  outputTokens: number,
  estimatedApiCostUsd: number,
  primaryUsedPercent: number | null,
  primaryResetsAt: string | null
}
```

The UI can continue using the compact array form internally if that keeps the first milestone smaller, but adapter boundaries should expose named fields.

## UI Design

The report should continue to be the main screen. It should add a restrained desktop-first product frame:

- Header title: Agent Usage Lens.
- Subtitle: local Agent usage analytics and quota signals.
- Source strip: active data source, scanned path, generated time, date range, event count.
- Data source panel: Codex active, Claude Code/Cursor/custom JSONL disabled placeholders.
- Usage hint panel: show current snapshot if available; otherwise explain that live reminders require future `watch` mode.
- Existing analytics grid and charts below.

The generated HTML should include a privacy notice that is specific and short:

> This report was generated locally from the selected session directory. It does not upload data.

Mobile support should remain, but desktop is the primary use case. Mobile layout should be readable rather than optimized for the main workflow.

## Watch Mode Direction

The later `watch` mode should provide the quota reminder experience:

- Codex 5-hour remaining percentage.
- Codex 7-day remaining percentage if inferable.
- Reset countdown.
- Burn-down trend.
- High-consumption warnings.

The first implementation should not claim exact limits when the underlying logs only provide partial rate-limit data. It should label inferred values as inferred and show missing values as unavailable.

## Error Handling

The CLI should handle:

- Sessions directory missing.
- Directory exists but contains no JSONL files.
- JSONL files contain no token count events.
- Some JSONL lines are malformed.
- Output file cannot be written.

Malformed lines should be skipped and counted. Fatal errors should include a direct next step, such as passing `--sessions`.

## Testing

Add or update tests for:

- Codex adapter parsing valid and malformed JSONL lines.
- Platform default path detection with mocked environment variables.
- Report data summary from named usage events.
- HTML generation embedding data without requiring `report-data.js`.
- CLI argument parsing for `report`, `status`, `watch`, `--sessions`, `--output`, and `--yes`.

Keep the existing UI tests for the dashboard controls and day comparison.

## Non-Goals

This milestone does not implement:

- Desktop app packaging.
- A default local HTTP server.
- Cloud sync or upload.
- Claude Code, Cursor, or other Agent parser support.
- Background startup service.
- Browser-based automatic filesystem access.

## Decisions

- The first milestone generates one HTML file with embedded report data, while keeping the existing CDN-hosted Tailwind, ECharts, and Lucide dependencies.
- `watch` should render in the terminal first before any browser UI is added.
- npm publishing is deferred until the local CLI flow is stable. The code can still be structured with a future package entry point in mind.
