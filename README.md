# Codex Pro Analytics

Local static dashboard for exploring Codex session token usage, estimated API-equivalent cost, and Primary rate-limit behavior.

## Usage

Generate local data:

```powershell
node analyze.js
```

Open `report.html` directly in a browser. No dev server is required.

## CLI Options

```powershell
node analyze.js --sessions "C:\Users\Administrator\.codex\sessions" --output report-data.js --pretty
```

- `--sessions <path>`: Codex sessions directory.
- `--output <path>`: generated browser data file.
- `--pretty`: pretty-print generated data for inspection.

## Data Privacy

`report-data.js` is generated from local Codex session files and may reveal usage patterns, timestamps, token counts, and estimated costs. It is ignored by Git and should not be shared unless you intentionally want to share that data.

## Development

Run tests:

```powershell
node --test
```

The dashboard uses CDN-hosted Tailwind, ECharts, and Lucide assets. If opened without internet access, charts or icons may not render.

## Troubleshooting

If the page says no report data was found, run `node analyze.js` again and confirm `report-data.js` exists next to `report.html`.
