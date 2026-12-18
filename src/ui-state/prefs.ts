export const SHARED_PREF_KEYS = [
  "rolling",
  "weekly",
  "monthly",
  "showRemaining",
  "alerts",
  "systemNotifications",
  "identityDisplay",
  "warnThreshold",
  "warnRolling",
  "warnWeekly",
  "warnMonthly",
  "alertThreshold",
  "alertReset",
  "alertTight",
  "alertSpike",
  "alertBudget",
  "activeAccount",
  "quietEnabled",
  "quietStart",
  "quietEnd",
  "burnSpikePct",
  "langOverride",
  "autoUpdate",
] as const

export type SharedPrefKey = (typeof SHARED_PREF_KEYS)[number]
export type SharedPrefs = Partial<Record<SharedPrefKey, unknown>>
export type LangChoice = "auto" | "en" | "ru"

export type SharedPrefHandlers = {
  windows?: (value: { rolling?: boolean; weekly?: boolean; monthly?: boolean }) => void
  showRemaining?: (value: boolean) => void
  alerts?: (value: boolean) => void
  systemNotifications?: (value: boolean) => void
  identityDisplay?: (value: string) => void
  warnThreshold?: (value: number) => void
  warnRolling?: (value: number) => void
  warnWeekly?: (value: number) => void
  warnMonthly?: (value: number) => void
  alertThreshold?: (value: boolean) => void
  alertReset?: (value: boolean) => void
  alertTight?: (value: boolean) => void
  alertSpike?: (value: boolean) => void
  alertBudget?: (value: boolean) => void
  activeAccount?: (value: string) => void
  quietEnabled?: (value: boolean) => void
  quietStart?: (value: number) => void
  quietEnd?: (value: number) => void
  burnSpikePct?: (value: number) => void
  langOverride?: (value: LangChoice) => void
  autoUpdate?: (value: boolean) => void
}

/** Keeps only the keys the server shares with both UIs. Values are passed through untouched. */
export function pickSharedPrefs(patch: Record<string, unknown>): SharedPrefs {
  const picked: SharedPrefs = {}
  for (const key of SHARED_PREF_KEYS) {
    if (key in patch) picked[key] = patch[key]
  }
  return picked
}

function isLangChoice(value: unknown): value is LangChoice {
  return value === "auto" || value === "en" || value === "ru"
}

/**
 * Applies a `getPrefs` reply to the caller's stores. Type checks only: the server validates
 * values, so a field of an unexpected type is ignored instead of trusted.
 */
export function applySharedPrefs(shared: Record<string, unknown> | null | undefined, handlers: SharedPrefHandlers): void {
  if (!shared) return

  const windows: { rolling?: boolean; weekly?: boolean; monthly?: boolean } = {}
  if (typeof shared.rolling === "boolean") windows.rolling = shared.rolling
  if (typeof shared.weekly === "boolean") windows.weekly = shared.weekly
  if (typeof shared.monthly === "boolean") windows.monthly = shared.monthly
  if (Object.keys(windows).length > 0) handlers.windows?.(windows)

  if (typeof shared.showRemaining === "boolean") handlers.showRemaining?.(shared.showRemaining)
  if (typeof shared.alerts === "boolean") handlers.alerts?.(shared.alerts)
  if (typeof shared.systemNotifications === "boolean") {
    handlers.systemNotifications?.(shared.systemNotifications)
  }
  if (typeof shared.identityDisplay === "string") handlers.identityDisplay?.(shared.identityDisplay)
  if (typeof shared.warnThreshold === "number") handlers.warnThreshold?.(shared.warnThreshold)
  if (typeof shared.warnRolling === "number") handlers.warnRolling?.(shared.warnRolling)
  if (typeof shared.warnWeekly === "number") handlers.warnWeekly?.(shared.warnWeekly)
  if (typeof shared.warnMonthly === "number") handlers.warnMonthly?.(shared.warnMonthly)
  if (typeof shared.alertThreshold === "boolean") handlers.alertThreshold?.(shared.alertThreshold)
  if (typeof shared.alertReset === "boolean") handlers.alertReset?.(shared.alertReset)
  if (typeof shared.alertTight === "boolean") handlers.alertTight?.(shared.alertTight)
  if (typeof shared.alertSpike === "boolean") handlers.alertSpike?.(shared.alertSpike)
  if (typeof shared.alertBudget === "boolean") handlers.alertBudget?.(shared.alertBudget)
  if (typeof shared.activeAccount === "string") handlers.activeAccount?.(shared.activeAccount)
  if (typeof shared.quietEnabled === "boolean") handlers.quietEnabled?.(shared.quietEnabled)
  if (typeof shared.quietStart === "number") handlers.quietStart?.(shared.quietStart)
  if (typeof shared.quietEnd === "number") handlers.quietEnd?.(shared.quietEnd)
  if (typeof shared.burnSpikePct === "number") handlers.burnSpikePct?.(shared.burnSpikePct)
  if (isLangChoice(shared.langOverride)) handlers.langOverride?.(shared.langOverride)
  if (typeof shared.autoUpdate === "boolean") handlers.autoUpdate?.(shared.autoUpdate)
}
