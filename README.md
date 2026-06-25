# Agent Usage Lens

Local-first analytics for Agent usage, token spend, and quota signals.

## Why This Shape

Agent Usage Lens does not run as a desktop shell and does not start a local HTTP service by default. The normal flow is a short-lived CLI command that reads supported local agent logs, writes a static HTML report, and exits.

No data is uploaded.

## Usage

Generate a local report:

```powershell
node analyze.js report --yes
```

Reports always include all supported sources in one static artifact. The page can switch between Combined, Codex, and Claude Code views without regenerating a single-source report.

In Chrome or Edge, the generated report can also refresh data directly from local folders. Use the browser import buttons and choose these parent directories; the page recursively finds `.jsonl` files:

- Codex: `C:\Users\<you>\.codex\sessions`
- Claude Code: `C:\Users\<you>\.claude\projects`

Use explicit source directories:

```powershell
node analyze.js report --codex-sessions "C:\Users\Administrator\.codex\sessions" --claude-projects "C:\Users\Administrator\.claude\projects" --output agent-usage-report.html --yes
```

`--sessions` is kept as a legacy alias for `--codex-sessions`.

Print the latest known quota snapshot:

```powershell
node analyze.js status --yes
```

Preview the future observer mode:

```powershell
node analyze.js watch
```

## Default Codex Paths

- Windows: `%USERPROFILE%\.codex\sessions`
- macOS/Linux: `~/.codex/sessions`

## Default Claude Code Paths

- Windows: `%USERPROFILE%\.claude\projects`
- macOS/Linux: `~/.claude/projects`

## Development

Run tests:

```powershell
node --test
```

The generated report keeps the current CDN-hosted Tailwind, ECharts, and Lucide dependencies. Session data is embedded into the generated HTML file and is not sent to those CDNs.
