// Bundled into gui/core.js: the pure domain/presentation code shared by server, TUI, and the Psychoscript GUI.
export {
  accountKey,
  buildSparklinePoints,
  emptyCard,
  estimateWindowPace,
  filterStripRows,
  isAuthError,
  nextResetDelayMs,
  normalizeLocale,
  paceSummary,
  rowWindowKey,
  selectStripRows,
  shouldHideStrip,
  summarizeStatsByProvider,
  windowElapsedRatio,
  windowVerdict,
} from "../core/index.ts"
export {
  cardErrorText,
  cardText,
  displayPercent,
  formatTokensCompact,
  formatUsd,
  identityText,
  maskEmail,
  paceSummaryText,
  relativeAge,
  resetText,
  shortDate,
  shortErrorLabel,
  sourceLabel,
  span,
  windowLabel,
  windowVerdictText,
} from "../present/index.ts"
export { ALERT_STATE_VERSION, createAlertState, reduceAlerts } from "../ui-state/alerts.ts"
export { GUI_I18N } from "../gui-psycho/i18n.ts"
export { SHARED_PREFS_DEFAULTS } from "../settings/prefs.ts"
