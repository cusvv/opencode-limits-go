"use strict"

/** Pure formatting/glue for the Psychoscript GUI. All domain math comes from core.js. */
/** @type {any} */
const core = require("./core.js")

const CONSOLE_URL = "https://opencode.ai/console"
const PLACEMENTS = ["bottom", "top", "titlebar", "composer"]
const TITLEBAR_MODES = ["full", "tightest", "percent"]
const STRIP_MODES = ["selected", "tightest"]
const PALETTES = ["traffic", "mono", "calm", "stealth"]
const DENSITIES = ["compact", "normal", "wide"]
const STRIP_RESETS = ["never", "exhausted", "warn", "always"]
const LANG_OVERRIDES = ["auto", "en", "ru"]
const TIME_FORMATS = ["24h", "12h"]
const RESET_FORMATS = ["both", "relative", "absolute"]
const IDENTITY_DISPLAYS = ["full", "masked", "hidden"]

const DENSITY_METRICS = {
    compact: { fontSize: 10, gap: 6, barWidth: 18, barHeight: 4 },
    normal: { fontSize: 11, gap: 8, barWidth: 24, barHeight: 5 },
    wide: { fontSize: 12, gap: 10, barWidth: 34, barHeight: 6 },
}

/**
 * @param {string} template
 * @param {Record<string, any> | undefined} args
 */
function interpolate(template, args) {
    if (!args) return template
    return template.replace(/\{\{(\w+)\}\}/g, (_match, name) => {
        const value = args[name]
        return value === undefined || value === null ? "" : String(value)
    })
}

/**
 * @param {string} lang
 * @param {string} key
 * @param {Record<string, any>} [args]
 */
function translate(lang, key, args) {
    /** @type {Record<string, any>} */
    const dict = core.GUI_I18N
    const table = dict[lang] || dict.en
    const raw = table[key] ?? dict.en[key] ?? key
    return interpolate(raw, args)
}

/**
 * Semantic color token for a bar or figure.
 * @param {number} used
 * @param {string} palette
 * @param {number} warnAt
 */
function tone(used, palette, warnAt) {
    if (used >= 100) return "status-danger"
    if (warnAt > 0 && used >= warnAt) return "status-warning"
    if (palette === "calm") return "accent"
    if (palette === "mono" || palette === "stealth") return "text-weak"
    return "status-success"
}

/** @param {string} palette */
function resolvePalette(palette) {
    return PALETTES.includes(palette) ? palette : "traffic"
}

/**
 * @param {any} shared
 * @param {string | undefined} key
 */
function warnThresholdFor(shared, key) {
    const raw =
        key === "rolling"
            ? shared.warnRolling
            : key === "weekly"
              ? shared.warnWeekly
              : key === "monthly"
                ? shared.warnMonthly
                : shared.warnThreshold
    const value = Number(raw !== undefined ? raw : shared.warnThreshold)
    return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0
}

/** @param {number} ms */
function shortDay(ms) {
    const d = new Date(ms)
    if (Number.isNaN(d.getTime())) return "?"
    return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}`
}

/** @param {number} hour */
function hourLabel(hour) {
    return `${String(hour).padStart(2, "0")}:00`
}

/**
 * @param {any[]} snapshots
 */
function historyExportCsv(snapshots) {
    const lines = ["timestamp,at,rolling,weekly,monthly,resets_rolling,resets_weekly,resets_monthly"]
    for (const snap of Array.isArray(snapshots) ? snapshots : []) {
        if (!snap || typeof snap.at !== "number") continue
        const resets = snap.resets && typeof snap.resets === "object" ? snap.resets : {}
        const row = [
            new Date(snap.at).toISOString(),
            snap.at,
            snap.rolling ?? "",
            snap.weekly ?? "",
            snap.monthly ?? "",
            resets.rolling ?? "",
            resets.weekly ?? "",
            resets.monthly ?? "",
        ]
        lines.push(row.join(","))
    }
    return lines.join("\n") + "\n"
}

/**
 * @param {any[]} snapshots
 * @param {string} exportedAt
 */
function historyExportJson(snapshots, exportedAt) {
    const list = Array.isArray(snapshots) ? snapshots : []
    const summary = core.summarizeHistoryWeek(list, Date.parse(exportedAt) || Date.now())
    return JSON.stringify({ exportedAt, summary, snapshots: list }, null, 2) + "\n"
}

/**
 * @param {any} account
 * @param {any} shared
 * @param {(key: string, args?: Record<string, any>) => string} t
 * @param {string} lang
 */
function accountLabel(account, shared, t, lang) {
    if (!account || typeof account !== "object") return ""
    const mode = shared && shared.identityDisplay ? shared.identityDisplay : "full"
    const identity = core.identityText(
        typeof account.org === "string" ? account.org : "",
        typeof account.email === "string" ? account.email : "",
        mode,
        t("limits.identityHidden"),
    )
    const source = core.sourceLabel(typeof account.source === "string" ? account.source : "", lang)
    const parts = [identity, source].filter(Boolean)
    return parts.join(" · ") || String(account.id || "").slice(0, 8)
}

/**
 * Maps a card to the native model-picker Go usage shape; null when no rows are available.
 * @param {any} card
 */
function modelPickerUsage(card) {
    if (!card || !card.ok || !Array.isArray(card.rows)) return null
    const fallback = { percent: 0, limited: false, resetsAt: 0 }
    /** @type {{ rolling: any, weekly: any, monthly: any }} */
    const out = { rolling: { ...fallback }, weekly: { ...fallback }, monthly: { ...fallback } }
    let found = false
    for (const row of card.rows) {
        const key = core.rowWindowKey(row)
        if (!key) continue
        found = true
        const entry = {
            percent: Math.min(100, Math.max(0, Math.round(Number(row.used) || 0))),
            limited: row.status === "limited" || Number(row.used) >= 100,
            resetsAt: typeof row.resetsAtMs === "number" && row.resetsAtMs > 0 ? row.resetsAtMs : 0,
        }
        if (key === "rolling") out.rolling = entry
        else if (key === "weekly") out.weekly = entry
        else if (key === "monthly") out.monthly = entry
    }
    return found ? out : null
}

/**
 * @param {any} card
 * @param {any} shared
 * @param {string} lang
 * @param {number} now
 */
function modelPickerBadge(card, shared, lang, now) {
    if (!card || !card.ok || !Array.isArray(card.rows) || !card.rows.length) return null
    const tight = core.tightestRow(card.rows, now)
    if (!tight) return null
    const key = core.rowWindowKey(tight)
    const label = `${core.windowLabel(tight, lang)} ${Math.min(100, Math.max(0, Math.round(tight.used)))}%`
    const threshold = warnThresholdFor(shared, key)
    const critical = tight.status === "limited" || tight.used >= 100 || (threshold > 0 && tight.used >= threshold)
    return { label, critical }
}

/**
 * @param {any} row
 * @param {number} now
 * @param {string} lang
 * @param {string} timeFormat
 * @param {string} resetFormat
 * @param {(key: string, args?: Record<string, any>) => string} t
 */
function resetLine(row, now, lang, timeFormat, resetFormat, t) {
    const r = core.resetText(row.resetsAtMs, row.resetsIn, now, lang)
    const dateStr = row.resetsAtMs ? core.shortDate(row.resetsAtMs, timeFormat) : row.resetsAt
    if (resetFormat === "absolute") return `${t("limits.reset")} ${dateStr}`
    if (resetFormat === "relative") {
        return r.passed ? r.text : `${t("limits.reset")} ${t("limits.in")} ${r.text}`
    }
    return r.passed
        ? `${t("limits.reset")} ${dateStr} · ${r.text}`
        : `${t("limits.reset")} ${dateStr} · ${t("limits.in")} ${r.text}`
}

/**
 * @param {any} card
 * @param {number} now
 * @param {string} mode
 * @param {(key: string, args?: Record<string, any>) => string} t
 * @param {string} lang
 */
function dialogDescription(card, now, mode, t, lang) {
    const age = core.relativeAge(card.checkedAtMs, now, lang)
    const updatedPart = age ? t("limits.updated", { age }) : card.checkedAt
    return [
        core.identityText(card.org, card.email, IDENTITY_DISPLAYS.includes(mode) ? mode : "full", t("limits.identityHidden")),
        updatedPart,
    ]
        .filter(Boolean)
        .join(" · ")
}

/**
 * @param {any} card
 * @param {any} prefs
 * @param {string} lang
 * @param {(key: string, args?: Record<string, any>) => string} t
 * @param {string} staleError
 */
function stripTooltip(card, prefs, lang, t, staleError) {
    const base = t("command.limits")
    if (!card || !card.ok) {
        const error = core.cardErrorText(card, lang)
        return error ? `${base}\n${error}` : base
    }
    const now = Date.now()
    const rem = prefs.shared.showRemaining === true
    const rowsText = card.rows
        .map((/** @type {any} */ r) => {
            const rs = core.resetText(r.resetsAtMs, r.resetsIn, now, lang)
            const pct = core.displayPercent(r.used, rem)
            return `${core.windowLabel(r, lang)} ${pct}%${rem ? ` ${t("limits.left")}` : ""} (${rs.text})`
        })
        .join(" · ")
    const pace = core.paceSummary(card.rows, now, card.snapshots)
    const risk = card.rows
        .map((/** @type {any} */ row) => core.windowVerdict(row, now, card.snapshots))
        .filter((/** @type {any} */ v) => v !== null && v.kind !== "fits")
        .map((/** @type {any} */ v) => core.windowVerdictText(v, lang))
    const stale = staleError ? t("limits.stale", { error: staleError }) : ""
    const tight = core.tightestRow(card.rows, now)
    const budget = tight ? core.windowBudget(tight, now, card.snapshots) : null
    return [
        base,
        rowsText,
        ...risk,
        pace ? core.paceSummaryText(pace, lang) : "",
        budget ? core.budgetText(budget, lang) : "",
        stale,
    ]
        .filter(Boolean)
        .join("\n")
}

/**
 * @param {any} info
 * @param {(key: string, args?: Record<string, any>) => string} t
 */
function updateDescription(info, t) {
    if (!info) return t("settings.version.checking")
    if (info.restartRequired) return t("settings.version.restart", { version: info.latestVersion })
    if (info.error) return t("settings.version.error", { version: info.currentVersion, error: info.error })
    if (info.updateAvailable) {
        if (info.managedByDev) {
            return t("settings.version.dev", { current: info.currentVersion, latest: info.latestVersion })
        }
        return t("settings.version.available", { current: info.currentVersion, latest: info.latestVersion })
    }
    return t("settings.version.upToDate", { version: info.currentVersion })
}

/**
 * Finds our package target in the OpenCode server plugin inventory; only package entries can be
 * updated through the host's `/api/plugin/update`.
 * @param {any} list
 */
function findHostPluginTarget(list) {
    if (!Array.isArray(list)) return ""
    const item = list.find((/** @type {any} */ p) => {
        if (!p || typeof p !== "object") return false
        const id = typeof p.id === "string" ? p.id.toLowerCase() : ""
        const target = typeof p.target === "string" ? p.target.toLowerCase() : ""
        const label = typeof p.label === "string" ? p.label.toLowerCase() : ""
        return (
            id === "opencode-limits-go" ||
            target.startsWith("opencode-limits-go") ||
            label.includes("opencode-limits-go") ||
            label.includes("opencode go limits")
        )
    })
    if (!item || item.source !== "package" || typeof item.target !== "string" || !item.target) return ""
    return item.target
}

/**
 * @param {any} card
 * @param {any} prefs
 * @param {any} diag
 * @param {string} lang
 * @param {(key: string, args?: Record<string, any>) => string} t
 */
function diagnosticsText(card, prefs, diag, lang, t) {
    const lines = [
        `opencode-limits-go v${diag?.version ?? "unknown"}`,
        `managedByPackageManager: ${diag?.updater?.managedByPackageManager ? "yes" : "no"}`,
        `status: ${card && card.ok ? "ok" : "error"}`,
        card && card.ok
            ? `source: ${card.source || "unknown"}`
            : `error: ${card?.errorCode ?? "none"}${card && core.cardErrorText(card, lang) ? ` · ${core.cardErrorText(card, lang)}` : ""}`,
        card && card.ok ? `usage: ${card.rows.map((/** @type {any} */ r) => `${r.key ?? r.label}=${r.used}%`).join(", ")}` : "",
        `placements: ${(Array.isArray(prefs.placements) ? prefs.placements : []).join(",") || "hidden"} · mode: ${prefs.stripMode} · palette: ${prefs.palette}`,
    ].filter(Boolean)
    if (diag && !diag.error) {
        const cache = diag.cache
        if (cache) {
            const age = typeof cache.ageMs === "number" ? `${Math.max(0, Math.round(cache.ageMs / 1000))}s` : "?"
            lines.push(`server cache: ${cache.ok ? "ok" : "empty"} · age ${age} · source ${cache.source || "unknown"}`)
        }
        const history = diag.history
        if (history && typeof history.count === "number") lines.push(`server history: ${history.count} snapshots`)
        const keys = diag.prefs?.keys
        if (Array.isArray(keys)) lines.push(`server prefs: ${keys.join(", ")}`)
        const updater = diag.updater
        if (updater?.currentVersion) {
            const update = updater.updateAvailable ? `update available: ${updater.latestVersion ?? "?"}` : "up to date"
            lines.push(`server updater: ${updater.currentVersion} · ${update}`)
        }
    }
    return lines.join("\n")
}

/**
 * @param {(key: string, args?: Record<string, any>) => string} t
 */
function settingsEntries(t) {
    return [
        {
            id: "opencode-limits-go",
            title: t("settings.title"),
            description: t("settings.description"),
            keywords: "opencode go limits quota usage zen",
        },
        { id: "opencode-limits-go-preview", title: t("settings.preview.label"), keywords: "preview strip appearance" },
        { id: "opencode-limits-go-presets", title: t("settings.presets.title"), keywords: "presets quick standard minimal text only5h" },
        {
            id: "opencode-limits-go-placement",
            title: t("settings.placement.title"),
            description: t("settings.placement.description"),
            keywords: "position bottom top header titlebar window composer pill",
        },
        {
            id: "opencode-limits-go-titlebarcompact",
            title: t("settings.titlebarCompact.title"),
            description: t("settings.titlebarCompact.description"),
            keywords: "titlebar compact tightest percent narrow",
        },
        {
            id: "opencode-limits-go-stripmode",
            title: t("settings.stripMode.title"),
            description: t("settings.stripMode.description"),
            keywords: "tightest auto focus window mode",
        },
        {
            id: "opencode-limits-go-windows",
            title: t("settings.windows.title"),
            description: t("settings.windows.description"),
            keywords: "windows 5h 1w 1m strip show hide",
        },
        {
            id: "opencode-limits-go-style",
            title: t("settings.style.title"),
            description: t("settings.style.description"),
            keywords: "style bars text percent indicator",
        },
        {
            id: "opencode-limits-go-palette",
            title: t("settings.palette.title"),
            description: t("settings.palette.description"),
            keywords: "palette color traffic mono calm stealth",
        },
        {
            id: "opencode-limits-go-density",
            title: t("settings.density.title"),
            description: t("settings.density.description"),
            keywords: "density compact normal wide size",
        },
        {
            id: "opencode-limits-go-autohide",
            title: t("settings.autoHide.title"),
            description: t("settings.autoHide.description"),
            keywords: "auto hide zen threshold",
        },
        {
            id: "opencode-limits-go-stripreset",
            title: t("settings.stripReset.title"),
            description: t("settings.stripReset.description"),
            keywords: "reset countdown timer strip",
        },
        {
            id: "opencode-limits-go-labels",
            title: t("settings.labels.title"),
            description: t("settings.labels.description"),
            keywords: "labels prefixes window names",
        },
        {
            id: "opencode-limits-go-remaining",
            title: t("settings.remaining.title"),
            description: t("settings.remaining.description"),
            keywords: "remaining left battery used percent",
        },
        {
            id: "opencode-limits-go-paceicon",
            title: t("settings.paceIcon.title"),
            description: t("settings.paceIcon.description"),
            keywords: "pace icon lightning burn",
        },
        {
            id: "opencode-limits-go-elapsedtick",
            title: t("settings.elapsedTick.title"),
            description: t("settings.elapsedTick.description"),
            keywords: "elapsed marker tick time",
        },
        {
            id: "opencode-limits-go-timeformat",
            title: t("settings.timeFormat.title"),
            description: t("settings.timeFormat.description"),
            keywords: "time format 24h 12h clock",
        },
        {
            id: "opencode-limits-go-resetformat",
            title: t("settings.resetFormat.title"),
            description: t("settings.resetFormat.description"),
            keywords: "reset date countdown format",
        },
        {
            id: "opencode-limits-go-identity",
            title: t("settings.identity.title"),
            description: t("settings.identity.description"),
            keywords: "account email identity privacy mask hide redact",
        },
        {
            id: "opencode-limits-go-account",
            title: t("settings.account.title"),
            description: t("settings.account.description"),
            keywords: "account switch multi account credentials",
        },
        {
            id: "opencode-limits-go-dialogpace",
            title: t("settings.dialogPace.title"),
            description: t("settings.dialogPace.description"),
            keywords: "pace banner dialog projection",
        },
        {
            id: "opencode-limits-go-dialogbudget",
            title: t("settings.dialogBudget.title"),
            description: t("settings.dialogBudget.description"),
            keywords: "budget daily hourly reset forecast dialog",
        },
        {
            id: "opencode-limits-go-sparkline",
            title: t("settings.dialogSparkline.title"),
            description: t("settings.dialogSparkline.description"),
            keywords: "sparkline chart graph trend 5h",
        },
        {
            id: "opencode-limits-go-zenstats",
            title: t("settings.zenStats.title"),
            description: t("settings.zenStats.description"),
            keywords: "zen stats spend models budgets",
        },
        {
            id: "opencode-limits-go-dialogsource",
            title: t("settings.dialogSource.title"),
            description: t("settings.dialogSource.description"),
            keywords: "source auth footer credential",
        },
        {
            id: "opencode-limits-go-alerts",
            title: t("settings.alerts.title"),
            description: t("settings.alerts.description"),
            keywords: "alerts notifications toast mute",
        },
        {
            id: "opencode-limits-go-systemnotify",
            title: t("settings.systemNotify.title"),
            description: t("settings.systemNotify.description"),
            keywords: "system notifications os desktop mute focus",
        },
        {
            id: "opencode-limits-go-threshold-rolling",
            title: t("settings.thresholdRolling.title"),
            description: t("settings.thresholdRolling.description"),
            keywords: "warning threshold alert percent 5h rolling",
        },
        {
            id: "opencode-limits-go-threshold-weekly",
            title: t("settings.thresholdWeekly.title"),
            description: t("settings.thresholdWeekly.description"),
            keywords: "warning threshold alert percent 1w weekly",
        },
        {
            id: "opencode-limits-go-threshold-monthly",
            title: t("settings.thresholdMonthly.title"),
            description: t("settings.thresholdMonthly.description"),
            keywords: "warning threshold alert percent 1m monthly",
        },
        {
            id: "opencode-limits-go-alertthreshold",
            title: t("settings.alertThreshold.title"),
            description: t("settings.alertThreshold.description"),
            keywords: "alert threshold toast warning 100",
        },
        {
            id: "opencode-limits-go-alertreset",
            title: t("settings.alertReset.title"),
            description: t("settings.alertReset.description"),
            keywords: "alert reset recovered toast",
        },
        {
            id: "opencode-limits-go-alerttight",
            title: t("settings.alertTight.title"),
            description: t("settings.alertTight.description"),
            keywords: "alert tight pace risk verdict toast",
        },
        {
            id: "opencode-limits-go-alertspike",
            title: t("settings.alertSpike.title"),
            description: t("settings.alertSpike.description"),
            keywords: "alert spike fast burn toast",
        },
        {
            id: "opencode-limits-go-alertbudget",
            title: t("settings.alertBudget.title"),
            description: t("settings.alertBudget.description"),
            keywords: "alert budget overrun pace reset toast",
        },
        {
            id: "opencode-limits-go-quiet",
            title: t("settings.quiet.title"),
            description: t("settings.quiet.description"),
            keywords: "quiet hours night mute system notifications",
        },
        {
            id: "opencode-limits-go-quietstart",
            title: t("settings.quietStart.title"),
            keywords: "quiet hours start time",
        },
        {
            id: "opencode-limits-go-quietend",
            title: t("settings.quietEnd.title"),
            keywords: "quiet hours end time",
        },
        {
            id: "opencode-limits-go-modelpicker",
            title: t("settings.modelPicker.title"),
            description: t("settings.modelPicker.description"),
            keywords: "model picker go usage badges composer",
        },
        {
            id: "opencode-limits-go-burnspike",
            title: t("settings.burnSpike.title"),
            description: t("settings.burnSpike.description"),
            keywords: "burn spike fast alert notification",
        },
        {
            id: "opencode-limits-go-lang",
            title: t("settings.lang.title"),
            description: t("settings.lang.description"),
            keywords: "language locale english russian override",
        },
        {
            id: "opencode-limits-go-poll",
            title: t("settings.poll.title"),
            description: t("settings.poll.description"),
            keywords: "poll interval refresh background",
        },
        {
            id: "opencode-limits-go-diagnostics",
            title: t("settings.diagnostics.title"),
            description: t("settings.diagnostics.description"),
            keywords: "diagnostics copy info support",
        },
        {
            id: "opencode-limits-go-autoupdate",
            title: t("settings.autoUpdate.title"),
            description: t("settings.autoUpdate.description"),
            keywords: "auto update github release",
        },
        { id: "opencode-limits-go-version", title: t("settings.version.title"), keywords: "version check update" },
    ]
}

module.exports = {
    CONSOLE_URL,
    PLACEMENTS,
    TITLEBAR_MODES,
    STRIP_MODES,
    PALETTES,
    DENSITIES,
    STRIP_RESETS,
    LANG_OVERRIDES,
    TIME_FORMATS,
    RESET_FORMATS,
    IDENTITY_DISPLAYS,
    DENSITY_METRICS,
    interpolate,
    translate,
    tone,
    resolvePalette,
    warnThresholdFor,
    shortDay,
    hourLabel,
    modelPickerUsage,
    modelPickerBadge,
    historyExportCsv,
    historyExportJson,
    accountLabel,
    resetLine,
    dialogDescription,
    stripTooltip,
    updateDescription,
    findHostPluginTarget,
    diagnosticsText,
    settingsEntries,
}
