# SPEC — opencode-limits-go

## Purpose

OpenCode v2.6+ plugin (Node >= 20) showing OpenCode Go quota (5h / 1w / 1m) in Desktop GUI and TUI, with pace, risk verdicts, budget/alerts, analytics, multi-account support, and OpenCode Zen/today stats. Cards are language-neutral; UIs localize on render.

## Layers

- `src/core/` — domain: types, parsing, window risk math, pace, alert detectors, stats. No Node, IO, or user copy.
- `src/present/` — copy and formatting: labels, durations, errors, alert/verdict/pace strings, TUI sidebar/detail.
- `src/i18n/` — EN/RU dictionaries, typed keys, `message()`; EN/RU parity.
- `src/ui-state/` — framework-agnostic single-flight poller, alert reducer, shared-pref application.
- `src/settings/` — one shared prefs schema, defaults, sanitize, merge.
- `src/rpc/` — RPC contract (`src/rpc.ts` re-exports it); only server↔UI boundary.
- `src/server/service/` — cache, history, identity, prefs, status, events, storage.
- `src/server/credentials/` — `auth.ts` facade + identity/resolver/sources.
- `src/server/updater/` — release check, archive validation, install/rollback.
- `src/server/api.ts`, `log.ts`, `platform.ts` — HTTP, logging, platform helpers.
- `gui/` - Psychoscript desktop GUI: `plugin.toml` (contract 1.22, `server-rpc` + `workspace-write`), `init.js` window contributions, `app.js` menubar contributions + store action bridge, `state.js` RPC/polling/alerts, `view.js` `ui.*` builders, `format.js`, generated `core.js`.
- `src/gui-psycho/` — `core-entry.ts` bundled by esbuild into `gui/core.js` (reuses tested core/present/alerts/i18n); `i18n.ts` GUI copy.
- `src/tui/` — terminal UI presentation; `src/index.ts` — wiring, timers, RPC handlers.

## Contract

- `status` returns a language-neutral `LimitCard`:
  - rows: `label` = `5h|1w|1m`, `resetsAt` = numeric date or `"?"`, `resetsIn` = `""`/`"?"`, with `key`/`resetsAtMs` additive;
  - `tight` = `""` (deprecated, UI computes risk);
  - `error` = deprecated machine code, equal to `errorCode`; `errorCode`/`errorDetail` are authoritative (detail is technical, never UI copy);
  - `lang` input is deprecated and ignored;
  - `accountId` = stable HMAC credential fingerprint; `revision` = credential epoch.
- Events: `changed {reason: credentials|reset|usage, accountId?, revision?}`, `updated {version}`, `prefsChanged {prefs, autoUpdate}`.
- `getPrefs`/`setPrefs` exchange shared prefs; `diagnostics` exposes cache/history/prefs/updater summary, never secrets.
- `history` returns `{ snapshots }` (compacted history of the active account, no account identity) for analytics/export.
- `accounts` returns `{ accounts: [{ id, org, email, source }] }` where `id` is the HMAC credential fingerprint (never the token); `activeAccount` (shared pref, `""` = auto/first) selects which credential `status` uses.
- `status` cards include `snapshots` of the card's account only; switching `activeAccount` invalidates cache/lastGood and emits `changed {reason:"usage"}`.
- Desktop GUI calls the server through `Server.RpcAsync("opencode-limits-go", ...)`, reads Zen stats through `/api/experimental/*`, and subscribes to no custom RPC events (polls prefs with status and on focus/visibility).
- Desktop GUI publishes Go usage to the model picker via `Models.SetGoUsage` and badges `opencode-go` catalog models via `Models.SetBadges` while `showModelPicker` is on.

## Quota windows

- Risk ranks by projected usage at reset (`used / elapsedRatio`), not raw percent.
- `windowVerdict` returns `exhausted | tight | fits`; UI shows actionable verdicts only.
- Hot pace needs `projectedPct >= 105` and `timeToFull < remaining`; `limited` is exhausted regardless of reported percent.
- Early-window pace is suppressed until 1% elapsed and `used >= 35`; recent snapshot bursts can override the average.

## Cache and accounts

- `lastGood:v1` is row-validated on load; invalid entries are dropped.
- Credential/config events clear disk cache via storage `remove` or a sentinel fallback, so an old account is never shown as current.
- `history:v2` stores snapshots with per-window `resets` and a per-account map (`accounts`, keyed by HMAC account id); snapshots from another reset are ignored for delta/spike.
- History retention is 40 days: full points for 24h, hourly for up to 8 days, 6-hour buckets after that, capped at 1,200 points; each account keeps its own history, credential invalidation clears it.
- The server retries when the credential epoch changes and never returns the old account's success.

## Settings

- `src/settings/prefs.ts` is the single schema/defaults/sanitize/merge source.
- Shared prefs priority: storage > plugin options > defaults.
- `autoUpdate` is server-owned with options > storage — an intentional exception to the shared-prefs order.
- A failed pref push shows an error and pulls the server value back; UI never silently keeps a rejected value.
- Shared alert prefs add per-window thresholds (`warnRolling`, `warnWeekly`, `warnMonthly`; legacy `warnThreshold` migrates to all three when per-window keys are absent), alert type toggles (`alertThreshold`, `alertReset`, `alertTight`, `alertSpike`, `alertBudget`), quiet hours (`quietEnabled`, `quietStart`, `quietEnd`), and `activeAccount`.
- GUI-only prefs: placements (any subset of `bottom`, `top`, `titlebar`, `composer`; default `["titlebar"]`; legacy `placement` strings migrate), `titlebarCompact` (`full|tightest|percent`), strip style/labels/windows, palette, density, auto-hide, time/reset format, dialog toggles (including `dialogBudget`), `showModelPicker`, poll interval; persisted in `Store.Value("prefs")` (one shared object per app).
- `identityDisplay` is shared: `full`, `masked` (email local part becomes the first character plus `******`), or `hidden` (org/email are replaced with a localized label in GUI/TUI titles).

## Alerts

- One reducer (`ui-state/alerts.ts`) for GUI and TUI; texts come from `present`.
- Persistence is per surface: TUI storage, GUI store; account change clears state.
- Stale cards and disabled alerts do not mutate dedupe state.
- Threshold/reset/spike/risk/budget alerts are in-app toasts, individually toggleable by type; thresholds are per window. Budget alerts fire once per window reset when pace exceeds the safe budget. OS notifications are opt-in, 100%-only, throttled to one per 10 minutes, and suppressed during quiet hours (in-app toasts stay on).
- Budget-to-reset math lives in core (`windowBudget`): safe spend per hour (5h) or day (weekly/monthly), current pace, and projected usage at reset, shown in dialog/tooltip/TUI detail/composer menu/analytics.
- Analytics helpers in core compute daily history buckets, reset events, a weekday×hour burn heatmap, and a 7-day peak/reset summary; the GUI panel adds forecast-to-reset indicators, CSV/JSON export, and Zen model stats.

## Polling

- Single-flight requests; forced refreshes are queued and coalesced.
- `seq` guards drop stale results; `invalidate()` aborts and resolves waiters; 30s client timeout.
- Credential change invalidates, clears card/zen state, resets the poller, and forces a reload.

## Credentials, updates, logging

- Credentials are server-side only, never over RPC/UI, and redacted in logs (Bearer/Basic/JWT/prefixed keys/headers/JSON secrets).
- Resolution is bounded (8s host hooks, 8s CLI) under a 25s `status` deadline. CLI export is cached 10 minutes single-flight; `dropCli` clears cache and in-flight probe.
- Windows CLI fallback uses `NoDefaultCurrentDirectoryInExePath=1` and a home cwd. 429/5xx are token-specific.
- Git checkouts (`.git`) are never overwritten. Manual release-folder installs (no `.git`) self-update via the checksum-verified release installer.
- Package-installed plugins are updated through the OpenCode server's `POST /api/plugin/update` from the Desktop GUI (`Plugins.ListAsync` resolves the package target); the server reloads affected locations. Direct server RPC install still refuses package-manager paths.
- Release installs require HTTPS GitHub allowlist, `SHA256SUMS`, matching archive version, owner-token lock, fail-closed listing preflight, size caps, `package.json` copied last, and rollback. Check cache is honored for dev/PM installs.
- Logs: private `0700` dir, `0600` file, `O_NOFOLLOW` where available, 256 KB rotation, write failures ignored.

## UI behavior

- GUI and TUI share thresholds 50/70/80/90/100; `0` disables the warning level and keeps 100.
- All user copy comes from `i18n`/`present`; UI never renders a machine error code as a sentence (`cardErrorText`).
- Strip is a native button with `aria-label`; toggles use `aria-pressed`; sparkline uses `role="img"`.
- TUI strip is compact below 76 columns, hideable, plain-ASCII capable, and resize-reactive.
- Desktop GUI contributions: commands `limits`/`analytics`/`settings` (`/limits`, `/limits-analytics`, `/limits-settings`), `limits` dialog, settings page `opencode-limits-go`, analytics panel `analytics` (`AddPanel`, loads history on focus), composer pill (`AddComposerPill`, popover with rows/budget/actions), Settings > Plugins row (`AddSetting`), app menubar items (`AddMenubarItem` in `app.js`, actions bridged to the focused window via shared `Store.Value("menuAction")`), slots `window.bottom`, `session.header`, and `titlebar.end`, each shown when its placement is enabled. Destructive resets use `Dialog.ConfirmAsync`; settings search entries cover every row.
- Export uses `Workspace.SaveFileAsAsync` (capability `workspace-write`) with clipboard fallback; CSV/JSON include only usage snapshots, never account identity or tokens.
- Psychoscript runtime constraints: CommonJS modules only (`gui/package.json` type commonjs), no build at load time; `gui/core.js` is generated and exported as a plain object (no export getters).

## Testing

- `npm test` runs core/server/ui-state/present and GUI manifest tests (141 tests): parsing, risk/pace, budget/analytics/forecast, alerts/history/multi-account, auth sources + CLI cache, redaction, HTTP retry, updater checksums/listing/lock/rollback/dev guards, host plugin target resolution, RPC contract, EN/RU parity.
- `npm run build` typechecks TypeScript + `gui/*.js` against contract 1.22 and regenerates `gui/core.js`; CI runs on Linux/Windows/macOS and asserts `gui/core.js` is current on Linux.

## Known limits

- Multi-account selection is explicit via `activeAccount` (primary/env/CLI credentials discovered); auto mode still shows the first working credential.
- The updater verifies a SHA-256 manifest, not a cryptographic signature.
- Runtime requirements differ: OpenCode Desktop 2.6.x loads the Psychoscript GUI (contract 1.22; the legacy Electron `.cjs` bundle was dropped in 2.6); server + TUI need Node >= 20, and the optional TUI entrypoint needs `npm install` (`solid-js`/`@opentui/solid`) and inherits `@opentui/core` engines (Node >= 26.4 or Bun >= 1.3.14). CI builds/tests on Node 24 without running TUI or Desktop.
- RPC exposure and auth are controlled by the OpenCode host.
