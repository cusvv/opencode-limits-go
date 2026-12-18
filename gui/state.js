"use strict"

/** @type {any} */
const core = require("./core.js")
const fmt = require("./format.js")

const RPC_ID = "opencode-limits-go"
const PREFS_STORE = "prefs"
const ALERTS_STORE = "alerts"

const GUI_DEFAULTS = {
    prefsVersion: 2,
    placements: ["titlebar"],
    titlebarCompact: "full",
    showBars: true,
    showPercent: true,
    showLabels: true,
    stripMode: "selected",
    autoHideBelow: 0,
    palette: "traffic",
    density: "normal",
    stripReset: "exhausted",
    showPaceIcon: true,
    showElapsedTick: false,
    timeFormat: "24h",
    resetFormat: "both",
    dialogPace: true,
    dialogBudget: true,
    dialogSparkline: true,
    dialogSource: true,
    showZenStats: true,
    showModelPicker: true,
    pollSeconds: 90,
}

const SHARED_KEYS = [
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
]

/** @param {any} value */
function clone(value) {
    return JSON.parse(JSON.stringify(value))
}

/** @param {any} value */
function normalizePlacements(value) {
    if (typeof value === "string") {
        if (value === "both") return ["bottom", "top"]
        if (value === "bottom" || value === "top" || value === "titlebar" || value === "composer") return [value]
        return []
    }
    if (!Array.isArray(value)) return ["titlebar"]
    /** @type {string[]} */
    const out = []
    for (const item of value) {
        if (typeof item === "string" && fmt.PLACEMENTS.includes(item) && !out.includes(item)) out.push(item)
    }
    return out
}

/** @param {any} raw */
function mergeGuiPrefs(raw) {
    /** @type {Record<string, any>} */
    const out = { ...GUI_DEFAULTS, placements: [...GUI_DEFAULTS.placements] }
    if (raw && typeof raw === "object") {
        for (const key of Object.keys(GUI_DEFAULTS)) {
            if (raw[key] !== undefined) out[key] = raw[key]
        }
        out.placements = normalizePlacements(raw.placements !== undefined ? raw.placements : raw.placement)
        // Pre-2.5 installs stored the old default bottom-only placement. Migrate that one case once.
        if (
            raw.prefsVersion === undefined &&
            out.placements.length === 1 &&
            out.placements[0] === "bottom"
        ) {
            out.placements = ["titlebar"]
        }
    }
    out.prefsVersion = GUI_DEFAULTS.prefsVersion
    return out
}

/** @param {any} value */
function plain(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value)
}

/** @param {any} raw */
function sanitizeShared(raw) {
    /** @type {Record<string, any>} */
    const out = {}
    if (!plain(raw)) return out
    for (const key of SHARED_KEYS) {
        const value = raw[key]
        if (key === "warnThreshold" || key === "warnRolling" || key === "warnWeekly" || key === "warnMonthly") {
            if (typeof value === "number" && Number.isFinite(value)) out[key] = Math.min(100, Math.max(0, Math.round(value)))
        } else if (key === "quietStart" || key === "quietEnd") {
            if (typeof value === "number" && Number.isFinite(value)) {
                const hour = Math.round(value)
                if (hour >= 0 && hour <= 23) out[key] = hour
            }
        } else if (key === "burnSpikePct") {
            if (typeof value === "number" && Number.isFinite(value)) out[key] = value
        } else if (key === "identityDisplay") {
            if (value === "full" || value === "masked" || value === "hidden") out[key] = value
        } else if (key === "activeAccount") {
            if (typeof value === "string") out[key] = value.slice(0, 128)
        } else if (key === "langOverride") {
            if (value === "auto" || value === "en" || value === "ru") out[key] = value
        } else if (typeof value === "boolean") {
            out[key] = value
        }
    }
    if (typeof raw.autoUpdate === "boolean") out.autoUpdate = raw.autoUpdate
    return out
}

/** @param {any} json */
function unwrapRpc(json) {
    if (plain(json) && "output" in json) return json.output
    return json
}

/**
 * @param {any} card
 * @param {string} message
 */
function emptyErrorCard(card, message) {
    const base = plain(card) ? card : core.emptyCard(message)
    return { ...base, ok: false, error: message, stale: false }
}

/**
 * One window's state, RPC pump and helpers.
 * @param {WindowContext} ctx
 */
function createAppState(ctx) {
    const app = ctx.GetService("App")
    const server = ctx.GetService("Server")
    const store = ctx.GetService("Store")
    const toast = ctx.GetService("Toast")
    const notifications = ctx.GetService("Notifications")
    const dialog = ctx.GetService("Dialog")
    const system = ctx.GetService("System")
    const layout = ctx.GetService("Layout")
    /** @type {any} */
    let pluginAdmin = null
    try {
        pluginAdmin = ctx.GetService("Plugins")
    } catch {}
    /** @type {any} */
    let workspace = null
    try {
        workspace = ctx.GetService("Workspace")
    } catch {}

    const prefsStore = store.Value(PREFS_STORE, clone(GUI_DEFAULTS))
    const alertStore = store.Value(ALERTS_STORE, core.createAlertState())
    const menuStore = store.Value("menuAction", null)
    const signal = ctx.CreateSignal()

    /** @type {Record<string, any>} */
    let shared = { ...core.SHARED_PREFS_DEFAULTS, autoUpdate: true }
    /** @type {any} */
    let card = null
    let ready = false
    let staleError = ""
    let refreshing = false
    /** @type {any} */
    let zenActivity = null
    /** @type {any[]} */
    let historySnapshots = []
    let historyLoading = false
    let historyWanted = false
    let analyticsWanted = false
    /** @type {any[]} */
    let accounts = []
    let accountsLoading = false
    /** @type {any} */
    let updateInfo = null
    let updateBusy = false
    let notifiedUpdateVersion = ""
    let autoUpdateTried = ""
    /** @type {Promise<any> | null} */
    let inflight = null
    let queuedForce = false
    let zenInflight = false
    let zenQueued = false
    let disposed = false
    let hidden = false
    let focused = true
    let lastFetchAt = 0
    /** @type {number | null} */
    let pollTimer = null
    /** @type {number | null} */
    let tickTimer = null

    function bump() {
        if (!disposed) signal.Fire()
    }

    function guiPrefs() {
        return mergeGuiPrefs(prefsStore.Get())
    }

    function sharedPrefs() {
        return shared
    }

    function lang() {
        if (shared.langOverride === "en" || shared.langOverride === "ru") return shared.langOverride
        return core.normalizeLocale(app.Locale())
    }

    /**
     * @param {string} key
     * @param {Record<string, any>} [args]
     */
    function t(key, args) {
        return fmt.translate(lang(), key, args)
    }

    /**
     * @param {string} method
     * @param {any} input
     */
    async function rpc(method, input) {
        try {
            const res = await server.RpcAsync(RPC_ID, method, input, { timeout: 35 })
            if (!res || res.ok !== true) {
                return { ok: false, data: null, error: (res && res.error) || `HTTP ${(res && res.status) || 0}` }
            }
            return { ok: true, data: unwrapRpc(res.json), error: "" }
        } catch (error) {
            const err = /** @type {any} */ (error)
            return { ok: false, data: null, error: err && err.message ? err.message : String(err) }
        }
    }

    /** @param {any} data */
    function applyShared(data) {
        const clean = sanitizeShared(data)
        if (Object.keys(clean).length > 0) shared = { ...shared, ...clean }
    }

    async function pullSharedPrefs() {
        const res = await rpc("getPrefs", {})
        if (res.ok && plain(res.data)) {
            applyShared(res.data)
            bump()
        }
    }

    /**
     * @param {Record<string, any>} patch
     */
    async function setShared(patch) {
        shared = { ...shared, ...sanitizeShared(patch) }
        bump()
        const res = await rpc("setPrefs", patch)
        if (!res.ok) {
            if (disposed) return
            toast.Show({ variant: "error", title: t("settings.sharedFailed") })
            await pullSharedPrefs()
            return
        }
        if (plain(res.data)) {
            applyShared(res.data)
            bump()
        }
    }

    /** @param {Record<string, any>} patch */
    function updateGuiPrefs(patch) {
        const next = { ...guiPrefs(), ...patch }
        if (patch.placements !== undefined) next.placements = normalizePlacements(patch.placements)
        prefsStore.Set(next)
        if (patch.pollSeconds !== undefined) schedulePoll()
        if (patch.showZenStats === true) void loadZenActivity()
        bump()
    }

    function schedulePoll() {
        if (pollTimer !== null) clearInterval(pollTimer)
        pollTimer = null
        if (disposed) return
        const base = Math.max(10, Number(guiPrefs().pollSeconds) || 90) * 1000
        const delay = hidden ? base * 3 : base
        pollTimer = setInterval(() => {
            void refresh(false)
            void pullSharedPrefs()
        }, delay)
    }

    function visibleWindows() {
        return { rolling: shared.rolling !== false, weekly: shared.weekly !== false, monthly: shared.monthly !== false }
    }

    /** @param {string} key */
    function toggleWindow(key) {
        const v = visibleWindows()
        const current = /** @type {Record<string, boolean>} */ (v)[key]
        const count = Number(v.rolling) + Number(v.weekly) + Number(v.monthly)
        if (current && count <= 1) {
            toast.Show({ variant: "default", title: t("settings.windows.last") })
            return
        }
        const next = { ...v, [key]: !current }
        void setShared({ rolling: next.rolling, weekly: next.weekly, monthly: next.monthly })
    }

    function showAllWindows() {
        void setShared({ rolling: true, weekly: true, monthly: true })
    }

    /** @param {string} next */
    function setStripStyle(next) {
        updateGuiPrefs({ showBars: next !== "text", showPercent: next !== "bars", showLabels: true })
    }

    function stripStyle() {
        const p = guiPrefs()
        if (!p.showBars) return "text"
        return p.showPercent ? "bars_pct" : "bars"
    }

    /** @param {string} preset */
    function applyPreset(preset) {
        if (preset === "standard") {
            updateGuiPrefs({ stripMode: "selected", showBars: true, showPercent: true, showLabels: true, show5h: true, show1w: true, show1m: true })
            void setShared({ rolling: true, weekly: true, monthly: true })
        } else if (preset === "only5h") {
            updateGuiPrefs({ stripMode: "selected", showBars: true, showPercent: true, showLabels: true, show5h: true, show1w: false, show1m: false })
            void setShared({ rolling: true, weekly: false, monthly: false })
        } else if (preset === "text") {
            updateGuiPrefs({ stripMode: "selected", showBars: false, showPercent: true, showLabels: true, show5h: true, show1w: true, show1m: true })
            void setShared({ rolling: true, weekly: true, monthly: true })
        } else if (preset === "minimal") {
            updateGuiPrefs({ stripMode: "selected", showBars: false, showPercent: true, showLabels: false, show5h: true, show1w: false, show1m: false })
            void setShared({ rolling: true, weekly: false, monthly: false })
        }
    }

    function activePreset() {
        const p = guiPrefs()
        const v = visibleWindows()
        if (p.stripMode !== "selected") return null
        if (p.showBars && v.rolling && v.weekly && v.monthly && p.showPercent && p.showLabels) return "standard"
        if (p.showBars && v.rolling && !v.weekly && !v.monthly && p.showPercent && p.showLabels) return "only5h"
        if (!p.showBars && v.rolling && v.weekly && v.monthly && p.showPercent && p.showLabels) return "text"
        if (!p.showBars && v.rolling && !v.weekly && !v.monthly && p.showPercent && !p.showLabels) return "minimal"
        return null
    }

    /** @param {any[]} [rows] */
    function isAutoHidden(rows) {
        if (!card || !card.ok) return false
        const target = Array.isArray(rows) ? rows : card.rows
        if (!target.length) return false
        return core.shouldHideStrip(target, Number(guiPrefs().autoHideBelow) || 0)
    }

    /**
     * @param {any} result
     */
    function applyAlerts(result) {
        const current = core.createAlertState(alertStore.Get())
        const reduced = core.reduceAlerts(
            current,
            result,
            {
                alerts: shared.alerts !== false,
                warnThreshold: Number(shared.warnThreshold),
                warnRolling: Number(shared.warnRolling),
                warnWeekly: Number(shared.warnWeekly),
                warnMonthly: Number(shared.warnMonthly),
                alertThreshold: shared.alertThreshold !== false,
                alertReset: shared.alertReset !== false,
                alertTight: shared.alertTight !== false,
                alertSpike: shared.alertSpike !== false,
                alertBudget: shared.alertBudget !== false,
                quietEnabled: shared.quietEnabled === true,
                quietStart: Number(shared.quietStart),
                quietEnd: Number(shared.quietEnd),
                burnSpikePct: Number(shared.burnSpikePct),
                systemNotifications: shared.systemNotifications === true,
                lang: lang(),
            },
            Date.now(),
        )
        if (JSON.stringify(reduced.state) !== JSON.stringify(current)) alertStore.Set(reduced.state)
        for (const notification of reduced.notifications) {
            const variant =
                notification.variant === "success" ? "success" : notification.variant === "error" ? "error" : "default"
            toast.Show({ title: notification.text, variant })
            if (notification.attention) notifications.Notify({ title: notification.text, variant: "error" })
        }
    }

    /**
     * @param {any} result
     * @param {{ force: boolean }} meta
     */
    function handleResult(result, meta) {
        if (disposed) return
        ready = true
        if (meta.force) refreshing = false
        lastFetchAt = Date.now()
        if (result && result.ok) {
            card = result
            if (!result.stale) staleError = ""
            void loadZenActivity()
            if (historyWanted) void loadHistory()
            applyAlerts(result)
            bump()
            return
        }
        if (card && card.ok) {
            staleError = core.cardErrorText(result, lang()) || t("limits.failed")
            bump()
            return
        }
        card = result
        staleError = ""
        bump()
    }

    /** @param {boolean} force */
    async function load(force) {
        if (disposed) return null
        if (force) {
            refreshing = true
            bump()
        }
        const res = await rpc("status", { force, maxAgeMs: Math.max(10, Number(guiPrefs().pollSeconds) || 90) * 1000 })
        if (disposed) return null
        if (!res.ok) {
            ready = true
            refreshing = false
            lastFetchAt = Date.now()
            if (card && card.ok) {
                staleError = t("limits.noServer")
            } else {
                card = emptyErrorCard(card, t("limits.noServer"))
            }
            bump()
            return card
        }
        const result = res.data
        handleResult(result, { force })
        return result
    }

    /** @param {boolean} [force] */
    function refresh(force = false) {
        if (disposed) return Promise.resolve(card)
        if (inflight) {
            if (force === true) queuedForce = true
            return inflight
        }
        const run = load(force === true).finally(() => {
            if (inflight === run) inflight = null
            if (queuedForce && !disposed) {
                queuedForce = false
                void refresh(true)
            }
        })
        inflight = run
        return run
    }

    /**
     * @param {string} path
     */
    async function getJson(path) {
        try {
            const res = await server.RequestAsync("GET", path, undefined, { timeout: 15 })
            if (!res || !res.ok || !plain(res.json)) return null
            return res.json
        } catch {
            return null
        }
    }

    async function loadZenActivity() {
        if (disposed || (guiPrefs().showZenStats !== true && !analyticsWanted)) return
        if (zenInflight) {
            zenQueued = true
            return
        }
        zenInflight = true
        try {
            const start = new Date()
            start.setHours(0, 0, 0, 0)
            const weekStart = Date.now() - 7 * 86_400_000
            const [limitsJson, statsJson, weekJson] = await Promise.all([
                getJson("/api/experimental/usage/limits"),
                getJson(`/api/experimental/session/stats?from=${start.getTime()}`),
                getJson(`/api/experimental/session/stats?from=${weekStart}`),
            ])
            if (disposed) return
            const limitsData = limitsJson && plain(limitsJson.data) ? limitsJson.data : limitsJson
            const statsData = statsJson && plain(statsJson.data) ? statsJson.data : statsJson
            const weekData = weekJson && plain(weekJson.data) ? weekJson.data : weekJson
            const budgets = Array.isArray(limitsData?.budgets)
                ? limitsData.budgets
                      .filter(
                          (/** @type {any} */ b) =>
                              typeof b?.limit === "number" && b.limit > 0 && typeof b?.spent === "number",
                      )
                      .map((/** @type {any} */ b) => ({
                          id: typeof b.id === "string" ? b.id : "budget",
                          limit: b.limit,
                          spent: b.spent,
                          resetsAt: typeof b.resetsAt === "number" ? b.resetsAt : 0,
                      }))
                : []
            const usageURL =
                typeof limitsData?.workspace?.usageURL === "string" &&
                limitsData.workspace.usageURL.startsWith("https://")
                    ? limitsData.workspace.usageURL
                    : undefined
            zenActivity = {
                usageUrl: usageURL,
                budgets,
                today: core.summarizeStatsByProvider(statsData?.models),
                week: core.summarizeStatsByProvider(weekData?.models),
            }
            bump()
        } finally {
            zenInflight = false
            if (zenQueued && !disposed) {
                zenQueued = false
                void loadZenActivity()
            }
        }
    }

    async function loadHistory() {
        if (disposed || historyLoading) return
        historyWanted = true
        historyLoading = true
        bump()
        const res = await rpc("history", {})
        historyLoading = false
        if (disposed) return
        if (res.ok && plain(res.data) && Array.isArray(res.data.snapshots)) {
            historySnapshots = res.data.snapshots
        }
        bump()
    }

    function openAnalytics() {
        analyticsWanted = true
        historyWanted = true
        void loadHistory()
        void loadZenActivity()
    }

    function openAnalyticsPanel() {
        analyticsWanted = true
        historyWanted = true
        try {
            layout.OpenPanel("analytics")
        } catch {}
        void loadHistory()
        void loadZenActivity()
    }

    async function loadAccounts() {
        if (disposed || accountsLoading) return
        accountsLoading = true
        const res = await rpc("accounts", {})
        accountsLoading = false
        if (disposed) return
        if (res.ok && plain(res.data) && Array.isArray(res.data.accounts)) accounts = res.data.accounts
        bump()
    }

    /** @param {string} value */
    async function setActiveAccount(value) {
        const next = typeof value === "string" ? value : ""
        if ((shared.activeAccount || "") === next) return
        await setShared({ activeAccount: next })
        if (disposed) return
        await loadAccounts()
        if (disposed) return
        await refresh(true)
        if (historyWanted) await loadHistory()
    }

    /** @param {"csv" | "json"} format */
    async function exportHistory(format) {
        const res = await rpc("history", {})
        if (disposed) return
        if (res.ok && plain(res.data) && Array.isArray(res.data.snapshots)) historySnapshots = res.data.snapshots
        const snapshots = historySnapshots
        const content = format === "csv" ? fmt.historyExportCsv(snapshots) : fmt.historyExportJson(snapshots, nowIso())
        const name = `opencode-limits-go-history-${new Date().toISOString().slice(0, 10)}.${format === "csv" ? "csv" : "json"}`
        if (workspace && typeof workspace.SaveFileAsAsync === "function") {
            try {
                const saved = await workspace.SaveFileAsAsync(name, content)
                if (disposed) return
                if (saved) {
                    toast.Show({ variant: "success", title: t("analytics.exported") })
                    return
                }
                return
            } catch {}
        }
        system.CopyText(content)
        toast.Show({ variant: "success", title: t("analytics.copied") })
    }

    function nowIso() {
        return new Date().toISOString()
    }

    /** @param {any} event */
    function handleMenuAction(event) {
        if (!focused || disposed || !event || typeof event.id !== "string") return
        if (event.id === "limits") {
            void showLimits(true)
        } else if (event.id === "analytics") {
            openAnalyticsPanel()
        } else if (event.id === "settings") {
            openSettings()
        } else if (event.id === "updates") {
            void checkUpdates(true).then(() => {
                if (disposed) return
                const info = updateInfo
                if (info && info.error) {
                    toast.Show({ variant: "error", title: t("settings.update.failedToast", { error: info.error }) })
                } else if (info && info.updateAvailable) {
                    toast.Show({ variant: "default", title: t("settings.version.available", { current: info.currentVersion, latest: info.latestVersion }) })
                } else {
                    toast.Show({ variant: "default", title: t("settings.version.upToDate", { version: (info && info.currentVersion) || "" }) })
                }
            })
        } else if (event.id === "diagnostics") {
            void copyDiagnostics()
        }
    }

    function consoleUrl() {
        return (zenActivity && zenActivity.usageUrl) || fmt.CONSOLE_URL
    }

    /** @param {string} version */
    function notifyUpdated(version) {
        if (!version || version === notifiedUpdateVersion || disposed) return
        notifiedUpdateVersion = version
        toast.Show({ variant: "success", title: t("settings.update.installedToast", { version }) })
    }

    async function findHostPackageTarget() {
        if (!pluginAdmin || typeof pluginAdmin.ListAsync !== "function") return ""
        try {
            const list = await pluginAdmin.ListAsync()
            return fmt.findHostPluginTarget(list)
        } catch {
            return ""
        }
    }

    /** @param {boolean} [checkNow] */
    async function checkUpdates(checkNow = false) {
        if (disposed) return
        if (checkNow) {
            updateBusy = true
            bump()
        }
        const res = await rpc("updateStatus", { check: checkNow, autoInstall: shared.autoUpdate === true })
        if (disposed) return
        let autoInstallHost = false
        if (res.ok && plain(res.data)) {
            updateInfo = res.data
            if (updateInfo.autoUpdated || updateInfo.restartRequired) notifyUpdated(updateInfo.latestVersion)
            if (
                updateInfo.updateAvailable &&
                !updateInfo.restartRequired &&
                !updateInfo.managedByDev &&
                shared.autoUpdate === true
            ) {
                const version = String(updateInfo.latestVersion || "")
                if (version && autoUpdateTried !== version) {
                    autoUpdateTried = version
                    autoInstallHost = true
                }
            }
        }
        if (checkNow) updateBusy = false
        bump()
        if (autoInstallHost) void installUpdate(true)
    }

    /** @param {boolean} [auto] */
    async function installUpdate(auto = false) {
        if (disposed || updateBusy) return
        updateBusy = true
        bump()
        const target = await findHostPackageTarget()
        if (disposed) return
        if (target) {
            const res = await server.RequestAsync("POST", "/api/plugin/update", { targets: [target] })
            if (disposed) return
            updateBusy = false
            if (res && res.ok) {
                const version = (updateInfo && (updateInfo.latestVersion || updateInfo.currentVersion)) || ""
                updateInfo = updateInfo
                    ? {
                          ...updateInfo,
                          currentVersion: version || updateInfo.currentVersion,
                          latestVersion: version || updateInfo.latestVersion,
                          updateAvailable: false,
                          autoUpdated: false,
                          restartRequired: false,
                          error: "",
                      }
                    : updateInfo
                toast.Show({ variant: "success", title: t("settings.update.installedHostToast", { version }) })
                bump()
                return
            }
            if (!auto) {
                const error = (res && (res.error || `HTTP ${res.status || 0}`)) || t("limits.failed")
                toast.Show({ variant: "error", title: t("settings.update.failedToast", { error }) })
            }
            bump()
            return
        }
        if (auto) {
            updateBusy = false
            bump()
            return
        }
        const res = await rpc("installUpdate", {})
        if (disposed) return
        updateBusy = false
        if (!res.ok) {
            toast.Show({ variant: "error", title: t("settings.update.failedToast", { error: res.error }) })
        } else if (res.data && res.data.ok) {
            notifyUpdated(res.data.version || (updateInfo && updateInfo.latestVersion) || "")
            if (res.data.error) {
                toast.Show({ variant: "default", title: t("settings.update.warningToast", { error: res.data.error }) })
            }
        } else {
            toast.Show({
                variant: "error",
                title: t("settings.update.failedToast", { error: (res.data && res.data.error) || res.error }),
            })
        }
        bump()
        if (res.ok && res.data && res.data.ok) await checkUpdates(false)
    }

    /** @param {boolean} enabled */
    async function setAutoUpdate(enabled) {
        const previous = shared.autoUpdate === true
        if (previous === enabled) return
        shared = { ...shared, autoUpdate: enabled }
        bump()
        const res = await rpc("setUpdateConfig", { autoUpdate: enabled })
        if (!res.ok) {
            shared = { ...shared, autoUpdate: previous }
            bump()
            if (!disposed) toast.Show({ variant: "error", title: t("settings.sharedFailed") })
        }
    }

    async function copyDiagnostics() {
        const res = await rpc("diagnostics", {})
        if (disposed) return
        const diag = res.ok ? res.data : null
        const text = fmt.diagnosticsText(card, guiPrefs(), diag, lang(), t)
        system.CopyText(text)
        toast.Show({ variant: "success", title: t("limits.copied") })
    }

    async function resetSettings() {
        const confirmed = await dialog.ConfirmAsync({
            title: t("settings.resetConfirm.title"),
            body: t("settings.resetConfirm.description"),
            confirmLabel: t("settings.reset"),
            destructive: true,
        })
        if (!confirmed || disposed) return
        prefsStore.Set(clone(GUI_DEFAULTS))
        const sharedDefaults = clone(core.SHARED_PREFS_DEFAULTS)
        shared = { ...shared, ...sharedDefaults }
        schedulePoll()
        bump()
        await Promise.all([setAutoUpdate(true), setShared(sharedDefaults)])
        if (disposed) return
        toast.Show({ variant: "success", title: t("settings.resetDone") })
    }

    /** @param {boolean} [instantIfCached] */
    async function showLimits(instantIfCached = true) {
        if (disposed) return
        const cached = card
        if (instantIfCached && cached && cached.ok) {
            dialog.Open("limits")
            void refresh(true)
            return
        }
        const result = await refresh(true)
        if (disposed) return
        if (!result || (!result.ok && !(card && card.ok))) {
            dialog.Open("limits")
            return
        }
        dialog.Open("limits")
    }

    function openSettings() {
        void checkUpdates(false)
        layout.OpenSettings("opencode-limits-go")
    }

    function dispose() {
        disposed = true
        if (pollTimer !== null) clearInterval(pollTimer)
        if (tickTimer !== null) clearInterval(tickTimer)
        pollTimer = null
        tickTimer = null
    }

    prefsStore.Changed.Connect(() => {
        bump()
        schedulePoll()
    })
    alertStore.Changed.Connect(() => bump())
    menuStore.Changed.Connect(handleMenuAction)
    app.LocaleChanged.Connect(() => bump())
    app.VisibilityChanged.Connect((visible) => {
        hidden = !visible
        schedulePoll()
        if (visible) {
            void refresh(false)
            void pullSharedPrefs()
            void loadAccounts()
        }
    })
    ctx.FocusChanged.Connect((value) => {
        focused = value === true
        if (focused) {
            void pullSharedPrefs()
            void loadAccounts()
            if (Date.now() - lastFetchAt > 30_000) void refresh(false)
        }
    })
    server.Connected.Connect((connected) => {
        if (connected) {
            void refresh(false)
            void pullSharedPrefs()
            void loadAccounts()
        }
    })
    ctx.Disposing.Connect(() => dispose())

    tickTimer = setInterval(() => bump(), 30_000)
    schedulePoll()
    void pullSharedPrefs()
    void loadAccounts()
    void refresh(false)
    void checkUpdates(false)

    return {
        signal,
        version: () => signal.Version(),
        lang,
        t,
        sharedPrefs,
        guiPrefs,
        updateGuiPrefs,
        visibleWindows,
        toggleWindow,
        showAllWindows,
        stripStyle,
        setStripStyle,
        activePreset,
        applyPreset,
        isAutoHidden,
        card: () => card,
        ready: () => ready,
        staleError: () => staleError,
        refreshing: () => refreshing,
        zenActivity: () => zenActivity,
        historySnapshots: () => historySnapshots,
        historyLoading: () => historyLoading,
        accounts: () => accounts,
        setActiveAccount,
        exportHistory,
        openAnalytics,
        openAnalyticsPanel,
        updateInfo: () => updateInfo,
        updateBusy: () => updateBusy,
        refresh,
        showLimits,
        closeDialog: () => dialog.Close(),
        openConsole: () => system.OpenExternal(consoleUrl()),
        copyLogin: () => {
            system.CopyText("opencode auth login")
            toast.Show({ variant: "success", title: t("limits.copied") })
        },
        openSettings,
        checkUpdates,
        installUpdate,
        setAutoUpdate,
        setShared,
        resetSettings,
        copyDiagnostics,
        consoleUrl,
        dispose,
    }
}

module.exports = {
    RPC_ID,
    GUI_DEFAULTS,
    SHARED_KEYS,
    createAppState,
    normalizePlacements,
    mergeGuiPrefs,
    sanitizeShared,
    unwrapRpc,
}
