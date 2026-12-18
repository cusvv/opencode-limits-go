export const LANG_OVERRIDES = ["auto", "en", "ru"] as const
export type LangOverride = (typeof LANG_OVERRIDES)[number]

export const IDENTITY_DISPLAYS = ["full", "masked", "hidden"] as const
export type IdentityDisplay = (typeof IDENTITY_DISPLAYS)[number]

/** Preferences shared between the server and every UI. */
export type SharedPrefs = {
  rolling: boolean
  weekly: boolean
  monthly: boolean
  showRemaining: boolean
  alerts: boolean
  systemNotifications: boolean
  identityDisplay: IdentityDisplay
  warnThreshold: number
  warnRolling: number
  warnWeekly: number
  warnMonthly: number
  alertThreshold: boolean
  alertReset: boolean
  alertTight: boolean
  alertSpike: boolean
  alertBudget: boolean
  activeAccount: string
  quietEnabled: boolean
  quietStart: number
  quietEnd: number
  burnSpikePct: number
  langOverride: LangOverride
}

export type SharedPrefsPatch = Partial<SharedPrefs>

export const SHARED_PREFS_DEFAULTS: SharedPrefs = {
  rolling: true,
  weekly: true,
  monthly: true,
  showRemaining: false,
  alerts: true,
  systemNotifications: false,
  identityDisplay: "full",
  warnThreshold: 80,
  warnRolling: 80,
  warnWeekly: 80,
  warnMonthly: 80,
  alertThreshold: true,
  alertReset: true,
  alertTight: true,
  alertSpike: true,
  alertBudget: true,
  activeAccount: "",
  quietEnabled: false,
  quietStart: 22,
  quietEnd: 8,
  burnSpikePct: 20,
  langOverride: "auto",
}

export function isLangOverride(value: unknown): value is LangOverride {
  return value === "auto" || value === "en" || value === "ru"
}

export function isIdentityDisplay(value: unknown): value is IdentityDisplay {
  return value === "full" || value === "masked" || value === "hidden"
}

/** Keeps only known preference keys with the right types; drops everything else. */
function percentValue(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined
  return Math.min(100, Math.max(0, Math.round(value)))
}

function hourValue(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined
  const hour = Math.round(value)
  return hour >= 0 && hour <= 23 ? hour : undefined
}

export function sanitizeSharedPrefs(raw: unknown): SharedPrefsPatch {
  if (!raw || typeof raw !== "object") return {}
  const rec = raw as Record<string, unknown>
  const out: SharedPrefsPatch = {}
  if (typeof rec.rolling === "boolean") out.rolling = rec.rolling
  if (typeof rec.weekly === "boolean") out.weekly = rec.weekly
  if (typeof rec.monthly === "boolean") out.monthly = rec.monthly
  if (typeof rec.showRemaining === "boolean") out.showRemaining = rec.showRemaining
  if (typeof rec.alerts === "boolean") out.alerts = rec.alerts
  if (typeof rec.systemNotifications === "boolean") out.systemNotifications = rec.systemNotifications
  if (isIdentityDisplay(rec.identityDisplay)) out.identityDisplay = rec.identityDisplay
  const warnThreshold = percentValue(rec.warnThreshold)
  const warnRolling = percentValue(rec.warnRolling)
  const warnWeekly = percentValue(rec.warnWeekly)
  const warnMonthly = percentValue(rec.warnMonthly)
  if (warnThreshold !== undefined) out.warnThreshold = warnThreshold
  if (warnRolling !== undefined) out.warnRolling = warnRolling
  if (warnWeekly !== undefined) out.warnWeekly = warnWeekly
  if (warnMonthly !== undefined) out.warnMonthly = warnMonthly
  // Legacy single threshold migrates to all three windows.
  if (warnThreshold !== undefined && warnRolling === undefined && warnWeekly === undefined && warnMonthly === undefined) {
    out.warnRolling = warnThreshold
    out.warnWeekly = warnThreshold
    out.warnMonthly = warnThreshold
  }
  if (warnThreshold === undefined && warnRolling !== undefined) out.warnThreshold = warnRolling
  if (typeof rec.alertThreshold === "boolean") out.alertThreshold = rec.alertThreshold
  if (typeof rec.alertReset === "boolean") out.alertReset = rec.alertReset
  if (typeof rec.alertTight === "boolean") out.alertTight = rec.alertTight
  if (typeof rec.alertSpike === "boolean") out.alertSpike = rec.alertSpike
  if (typeof rec.alertBudget === "boolean") out.alertBudget = rec.alertBudget
  if (typeof rec.activeAccount === "string") out.activeAccount = rec.activeAccount.trim().slice(0, 128)
  if (typeof rec.quietEnabled === "boolean") out.quietEnabled = rec.quietEnabled
  const quietStart = hourValue(rec.quietStart)
  const quietEnd = hourValue(rec.quietEnd)
  if (quietStart !== undefined) out.quietStart = quietStart
  if (quietEnd !== undefined) out.quietEnd = quietEnd
  if (typeof rec.burnSpikePct === "number" && Number.isFinite(rec.burnSpikePct)) out.burnSpikePct = rec.burnSpikePct
  if (isLangOverride(rec.langOverride)) out.langOverride = rec.langOverride
  return out
}

/** Layers patches left-to-right on top of the defaults; later layers win. */
export function mergeSharedPrefs(...layers: Array<SharedPrefsPatch | undefined>): SharedPrefs {
  const out: SharedPrefs = { ...SHARED_PREFS_DEFAULTS }
  for (const layer of layers) {
    if (layer) Object.assign(out, layer)
  }
  return out
}
