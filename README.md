# Agent Usage Lens

Local-first analytics for Agent usage, token spend, and quota signals.

## Why This Shape

Agent Usage Lens does not run as a desktop shell and does not start a local HTTP service by default. The normal flow is a short-lived CLI command that reads Codex session logs, writes a static HTML report, and exits.

No data is uploaded.

## Usage

Generate a local report:

```powershell
node analyze.js report --yes
```

Generate a Claude Code report:

```powershell
node analyze.js report --source claude-code --yes
```

Use an explicit sessions directory:

```powershell
node analyze.js report --sessions "C:\Users\Administrator\.codex\sessions" --output agent-usage-report.html --yes
```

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
