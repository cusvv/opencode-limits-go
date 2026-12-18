# opencode-limits-go

[![Release](https://img.shields.io/github/v/release/cusvv/opencode-limits-go?style=flat-square)](https://github.com/cusvv/opencode-limits-go/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/cusvv/opencode-limits-go/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/cusvv/opencode-limits-go/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/opencode-limits-go?style=flat-square)](https://www.npmjs.com/package/opencode-limits-go)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)
[![OpenCode](https://img.shields.io/badge/OpenCode-v2.6%2B-111827?style=flat-square)](https://opencode.ai)
[![Language](https://img.shields.io/badge/Lang-EN%20%7C%20RU-16a34a?style=flat-square)](#localization)

**OpenCode Go** quota monitor plugin for **OpenCode v2.6+** (TUI & Psychoscript Desktop GUI).

Live usage across all three OpenCode Go windows — **5-hour rolling**, **weekly**, and **monthly** — with risk verdicts, pace estimation, a 5h trend sparkline, threshold & reset alerts, deep strip/dialog customization, English/Russian localization, and checksum-verified GitHub updates.

---

## Screenshots

<p align="center">
  <img src="docs/limits-dialog.png" alt="Desktop GUI limits dialog with 5h trend sparkline and topbar indicator" width="760" />
</p>

<details>
<summary>Desktop settings dialog</summary>
<br />
<p align="center">
  <img src="docs/settings-dialog.png" alt="Compact settings dialog with live preview and presets" width="520" />
</p>
</details>

TUI is intentionally one line in the sidebar:

```text
5h ██░░ 42% · 1w █░░░ 31% · 1m ███░ 78% (3d 4h)
```

---

## Highlights

### Quota & pace intelligence
- **All OpenCode Go windows**: `5h` / `1w` / `1m` percentages, reset timestamps, countdowns, recent deltas (`+X%`), and a risk-ranked tightest window.
- **Risk verdicts**: each window says whether it will survive until reset, or roughly when it will hit 100%. A 5h window about to reset no longer hides a weekly window that will actually run out first.
- **Smart pace & 5h sparkline**: combines window-average and snapshot history to flag coding bursts with a warning icon and renders a real 5h+ trend inside the dialog.
- **Budget to reset**: safe hourly/daily spend, current pace, and projected usage at reset, shown in the dialog, tooltip, TUI detail, composer menu, and analytics panel.
- **Analytics panel**: a dedicated session tab with 14-day usage history, forecast-to-reset indicators, reset markers, a 28-day weekday×hour burn heatmap, a last-7-days peak/reset summary, current budgets, and model spend for today and the last 7 days (history kept up to 40 days); export history to CSV or JSON via the native save dialog.
- **Composer pill**: optional compact quota indicator above the message composer with a detail popover (enable it as a widget placement).
- **Multi-account**: lists discovered credentials (OAuth, API keys, env, config, CLI/auth.json) and lets you pick the active one in Settings or TUI; history, alerts, and limits stay separated per account.
- **Quick access**: `/limits-analytics` command, View menu items (limits, analytics, settings, check updates, copy diagnostics), and an OpenCode Go row in Settings → Plugins.
- **Model picker integration**: publishes Go usage to the Desktop model picker header and badges OpenCode Go models when the tightest window reaches its warning threshold.
- **OpenCode Zen & today**: active Console budgets (`$spent / $limit`), today's Go tokens / Zen USD spend, top models, and a **last-7-days** slice.
- **Reset-aligned cold start**: persists the last valid snapshot for 0 ms startup, refreshes 3 seconds after any window resets, respects `Retry-After` on `429`/`503`, and slows background polling 3× when minimized.

### Alerts that reach you
- Threshold toasts (`50%` / `70%` / `80%` / `90%` / `100%`), quota-reset recovery toasts, fast-burn spike alerts, **"won't survive until reset"** warnings, and **budget overrun** alerts, with **separate thresholds for 5h / 1w / 1m** and per-type toggles (including budget alerts).
- **System notifications** when the app is not focused — **off by default**, opt-in, only for 100% quota (max once per 10 minutes), and suppressible during quiet hours. In-app toasts remain separate.
- Alerts are deduplicated per account/window/reset, persisted in TUI storage across `/reload`, and never fire on stale disk-cache data.

### Deep customization
- **Desktop GUI**: pick any combination of placements (bottom, session header, titlebar, composer pill; **default: titlebar only**), titlebar detail modes (full, tightest window, percentages only), window selection, auto-focus, auto-hide below `50%` / `70%` / `80%`, four bar palettes, three densities, indicator styles (`Bar + %`, text, bars), remaining-% mode, reset countdown modes, 24h/12h clocks, per-block dialog toggles, account selector, and account identity display (full / masked / hidden).
- **TUI**: bars, remaining-% mode, window filter, account selector, per-window alert thresholds, alert types (including budget), quiet hours, fast-burn sensitivity, mute, hide-strip, plain ASCII, language override, account identity display, and persisted alert state.
- **GUI ↔ TUI sync**: window filters, `% left`, alerts, per-window thresholds, alert types, quiet hours, active account, burn-spike sensitivity, account identity display, and language sync via plugin RPC (or `options` in `opencode.json`).

### Credentials and updates
- Works with OpenCode Console **OAuth** (`opencode`), saved **API keys** (`opencode-go` / `opencode`), env vars (`OPENCODE_GO_API_KEY`, `OPENCODE_API_KEY`, `OPENCODE_ZEN_API_KEY`), plugin options, `opencode auth export`, and legacy `auth.json`; multiple discovered credentials can be switched in Settings/TUI without exposing tokens.
- Tokens never leave the server process — never sent over RPC, never shown in the UI, and redacted from logs.
- **Git checkouts (`.git`) are never overwritten** by the updater. Manual release folders (zip/tar extract, even under `local-plugins`) self-update from a release that ships `SHA256SUMS`, with a version check, fail-closed archive-listing preflight, an owner-token process lock, size caps, and `package.json` written last. Package-installed plugins update through OpenCode itself: the **Update now** button (or auto-update) calls the server's plugin update endpoint, which installs the package update and reloads the plugin — no CLI needed.

---

## Installation

Requires **OpenCode v2.6.0+** — Desktop 2.6.x loads the Psychoscript GUI (`gui/plugin.toml`, contract 1.22); the legacy Electron `.cjs` bundle was removed in 2.6 — an active OpenCode Go credential (`opencode auth login` or `OPENCODE_API_KEY`), and **Node.js >= 20** for installation/development. The optional TUI entrypoint depends on `@opentui/core` and inherits its engines: **Node >= 26.4 or Bun >= 1.3.14**. CI runs on Node 24 to typecheck, test, and build, and does not execute the TUI or Desktop runtime.

### Option 1: OpenCode CLI (recommended)

```sh
opencode plugin add opencode-limits-go
# or directly from GitHub:
opencode plugin add github:cusvv/opencode-limits-go
```

Restart **OpenCode Desktop** (or run `/reload` in open TUI sessions).

### Option 2: Clone with Git

```sh
# macOS / Linux
git clone https://github.com/cusvv/opencode-limits-go.git ~/.config/opencode/local-plugins/opencode-limits-go
cd ~/.config/opencode/local-plugins/opencode-limits-go && npm install
```

```powershell
# Windows (PowerShell)
git clone https://github.com/cusvv/opencode-limits-go.git "$env:USERPROFILE\.config\opencode\local-plugins\opencode-limits-go"
cd "$env:USERPROFILE\.config\opencode\local-plugins\opencode-limits-go"; npm install
```

`npm install` is required for the TUI entrypoint (`solid-js` and `@opentui/solid`). The Desktop GUI is plain Psychoscript CommonJS (`gui/plugin.toml` + `gui/*.js`, with prebuilt `gui/core.js`), so it needs no build step at install time. Node >= 20 is needed for installation/development; the TUI runtime additionally requires `@opentui/core` engines (Node >= 26.4 or Bun >= 1.3.14).

### Option 3: Release archive

Download `opencode-limits-go.zip` or `opencode-limits-go.tar.gz` plus `SHA256SUMS` from [Releases](https://github.com/cusvv/opencode-limits-go/releases), verify with `sha256sum -c SHA256SUMS` (Windows: `certutil -hashfile opencode-limits-go.zip SHA256`), and extract to:
- **Windows**: `%USERPROFILE%\.config\opencode\local-plugins\opencode-limits-go`
- **macOS / Linux**: `~/.config/opencode/local-plugins/opencode-limits-go`

Then run `npm install` in that directory, as for the git clone.

### Enable in `opencode.json` (Options 2 & 3)

Add `./local-plugins/opencode-limits-go` to `plugins` in `~/.config/opencode/opencode.json` (Windows: `%USERPROFILE%\.config\opencode\opencode.json`):

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    "./local-plugins/opencode-limits-go"
  ]
}
```

Optional defaults:

```jsonc
{
  "plugins": [
    {
      "package": "./local-plugins/opencode-limits-go",
      "options": {
        "token": "{env:OPENCODE_GO_API_KEY}",
        "showRemaining": false,
        "warnThreshold": 80,
        "burnSpikePct": 20,
        "langOverride": "auto",
        "autoUpdate": true
      }
    }
  ]
}
```

Restart **OpenCode Desktop** and run `/reload` in open TUI sessions.

---

## Usage & shortcuts

| Action | Shortcut / command |
|---|---|
| Show limits dialog / popup | `/limits` or `Ctrl+Shift+L` (or click the status strip in Desktop) |
| Open analytics panel | `/limits-analytics` or **View → OpenCode Go analytics** |
| Quick settings | `/limits-settings`, gear button in Desktop, **View → OpenCode Go limits: settings**, or **Settings → OpenCode Go limits** |
| Menubar checks | **View → Check OpenCode Go updates / Copy OpenCode Go diagnostics** |
| Filter TUI sidebar windows | `/limits-windows` |

The TUI keybind can be rebound in OpenCode's keymap; `/limits` always works.

### Desktop vs TUI

| Capability | Desktop GUI | TUI |
|---|---|---|
| Three windows, pace, budget, sparkline, Zen stats | Yes | Yes (popup) |
| Analytics panel (history, forecast, export, heatmap, model spend) | Yes (`AddPanel` tab) | No |
| Model picker usage & Go model badges | Yes | No |
| Composer pill popover | Yes (placement) | No |
| Menubar items / Settings > Plugins row | Yes | No |
| Multi-account selector | Yes | Yes |
| System notifications | Yes | Yes |
| Bars / remaining % / window filter | Yes | Yes |
| Per-window thresholds / alert types / quiet hours / mute | Yes | Yes |
| Account identity (full / masked / hidden) | Yes | Yes |
| Hide strip / plain ASCII | Placements off | Settings |
| Palettes, density, auto-hide, 12h clock | Yes | No (24h only) |
| Settings sync with the other UI | Yes | Yes |

### Defaults

| Setting | Default |
|---|---|
| Placement (Desktop) | Titlebar only, always visible; composer pill is opt-in |
| TUI strip | All three windows, text only, visible |
| Poll interval | 90s (3× slower when Desktop is minimized) |
| Alert thresholds | 80% and 100% for each window (5h / 1w / 1m) |
| Alert types / quiet hours | All types on (including budget overrun); quiet hours off (22:00–08:00 when enabled) |
| System notifications | Off; when enabled, 100% only, max once per 10 min |
| Account identity | Full; mask or hide in dialog settings (shared with TUI) |
| Fast-burn spike | +20% in 5–30 min |
| Auto-update | On for manual release folders and package installs; git checkouts update with `git pull` |
| Language | Follow OpenCode UI (TUI falls back to `OPENCODE_LANG`/`LC_ALL`/`LANG`) |

### Verify via CLI

```sh
opencode plugin list
opencode api post /api/rpc/opencode-limits-go/status --data '{"input":{"force":true}}'
```

A healthy response has `"ok": true` and a non-empty `rows` array with language-neutral values (`label`: `5h`/`1w`/`1m`, `resetsIn`: `""` or `"?"`). A failure has `"ok": false` and an authoritative machine-readable `errorCode` (`NO_TOKEN`, `AUTH`, `RATE_LIMIT`, `OFFLINE`, `BAD_RESPONSE`, `CREDENTIALS_CHANGED`, `INTERNAL`); the legacy `error` field repeats that code. `lang` is deprecated and ignored — the UI localizes the card on render. Example:

```json
{ "ok": false, "errorCode": "AUTH", "error": "AUTH", "errorDetail": "HTTP 401: invalid token", "tight": "" }
```

---

## Troubleshooting

**Plugin not listed in `opencode plugin list`**
- Check the `plugins` entry and restart the app. Local installs must point at the directory containing `package.json`.
- Run `npm install` in the plugin directory if the TUI strip never appears but Desktop works.

**Desktop GUI missing after updating OpenCode**
- OpenCode 2.6 dropped legacy Electron `.cjs` GUI bundles. This version ships the GUI as a Psychoscript plugin (`gui/plugin.toml`, exported as `./gui-experimental`). Fully restart OpenCode Desktop after installing; reloading config in a running app does not re-resolve the package manifest.
- Verify the manifest and `gui/init.js` are present in the plugin directory, and that OpenCode is v2.6.0 or newer.

**`NO_TOKEN` / `401` / `403`**
- Run `opencode auth login`, or set `OPENCODE_API_KEY` / `OPENCODE_GO_API_KEY` and restart.
- In Desktop, the error dialog has **Copy login cmd**, **Console**, and **Retry**.

**Offline / `429` / `503`**
- The last good snapshot is shown with a stale marker and its age. The plugin honors `Retry-After` and backs off; no action is usually needed.

**Logs and diagnostics**
- Log: `%TEMP%\opencode-limits-go\limits.log` (Windows) or `/tmp/opencode-limits-go/limits.log` (macOS/Linux).
- Desktop settings include **Diagnostics → Copy info** with version, source, usage, and placement (no tokens).

**Uninstall**
- `opencode plugin remove opencode-limits-go`, or remove the `plugins` entry and delete the plugin directory.

---

## Security

- No telemetry. Network access is limited to the OpenCode Go usage endpoint and GitHub releases.
- Tokens are read server-side and never cross RPC. Credential lookup is time-bounded, and Windows CLI fallback blocks current-directory executable hijacking.
- Logs are created in a private directory (`0700`) with `0600` files and redact bearer/basic tokens, JWTs, JSON secret values, auth headers, and common API-key formats.
- Updates require HTTPS GitHub hosts, `SHA256SUMS`, a matching `package.json` version, a fail-closed archive listing check, and a stale-aware process lock with an owner token. Git checkouts are excluded; package-managed installs go through the OpenCode server's plugin update route.

---

## Localization

Follows your OpenCode UI language (**English** / **Russian**), or can be overridden manually (`Auto` / `EN` / `RU`) in **Settings → Behavior & language** (Desktop) or TUI settings.

---

## Development

```sh
npm install
npm test          # core + server + ui-state + present tests (contract, parity, alerts)
npm run build     # typecheck server/TUI and gui/*.js, then rebuild gui/core.js
```

CI uses Node 24 on Linux, Windows, and macOS. It typechecks/tests/builds the plugin but does not launch the TUI or Desktop runtime; local TUI use must satisfy `@opentui/core` engines (Node >= 26.4 or Bun >= 1.3.14).

### Project architecture

```text
src/
  index.ts              Wiring: plugin setup, RPC handlers, timers
  rpc.ts / rpc/         Portable RPC contract (status, prefs, updates, diagnostics, events)
  tui.tsx, tui/         TUI entrypoint and terminal presentation
  gui-psycho/           GUI i18n copy and core-entry.ts (bundled into gui/core.js)

  core/                 Domain: types, parsing, window risk, pace, alert detection, stats
  present/              Copy/format: labels, durations, errors, alerts, verdicts, TUI text
  i18n/                 EN/RU dictionaries, typed keys, parity
  ui-state/             Single-flight poller, alert reducer, shared-pref application
  settings/             Shared prefs schema, defaults, sanitize, merge

  server/
    api.ts              OpenCode Go HTTP client with Retry-After
    log.ts              Private rotating JSON logger
    platform.ts         Platform helpers (signals, paths)
    service/            Cache, history, identity, prefs, status, events, storage
    credentials/        auth facade + identity/resolver/sources
    updater/            Checksum-verified GitHub release check, install, rollback

gui/                    Psychoscript Desktop GUI (loaded from package export ./gui-experimental)
  plugin.toml           Manifest: id, contract 1.22, entry init.js, app app.js, capabilities server-rpc + workspace-write
  init.js               plugin.defineWindow: commands, dialog, panel, composer pill, settings page/row, slots
  app.js                plugin.defineApp: View menubar items bridged to the focused window via shared store
  state.js              RPC pump, shared/GUI prefs, alerts, Zen stats, update checks
  view.js               ui.* builders: strip, limits dialog, settings page
  format.js             GUI formatting helpers
  core.js               Generated bundle of src/core, src/present, src/ui-state/alerts, i18n
```

---

## License

[MIT](LICENSE)
