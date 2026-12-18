"use strict"

/** @type {any} */
const core = require("./core.js")
const fmt = require("./format.js")

const PREVIEW_CARD = {
    ok: true,
    org: "OpenCode",
    email: "",
    checkedAt: "",
    checkedAtMs: 0,
    source: "",
    rows: [
        { key: "rolling", label: "5h", used: 18, status: "ok", resetsAt: "", resetsAtMs: 0, resetsIn: "3h 15m" },
        { key: "weekly", label: "1w", used: 42, status: "ok", resetsAt: "", resetsAtMs: 0, resetsIn: "4d 6h" },
        { key: "monthly", label: "1m", used: 68, status: "ok", resetsAt: "", resetsAtMs: 0, resetsIn: "11d 2h" },
    ],
    tight: "",
    error: "",
    snapshots: [],
}

/**
 * @param {{ ui: UiLibrary, state: any }} deps
 */
function createViews(deps) {
    const { ui, state } = deps

    /**
     * @param {Record<string, any>} opts
     * @returns {UiNode}
     */
    function miniBar(opts) {
        const width = opts.width ?? 24
        const height = opts.height ?? 5
        const pct = Math.min(100, Math.max(0, Number(opts.used) || 0))
        const tone = fmt.tone(Number(opts.used) || 0, opts.palette, Number(opts.warnAt) || 0)
        /** @type {UiNode[]} */
        const children = [ui.box({ key: "fill", w: `${pct}%`, h: "full", fill: tone, radius: 999 })]
        if (typeof opts.elapsedRatio === "number") {
            const tickPct = Math.min(98, Math.max(2, Math.round(opts.elapsedRatio * 100)))
            children.push(
                ui.box({
                    key: "tick",
                    pin: { left: Math.round((width * tickPct) / 100), top: 0, bottom: 0 },
                    w: 1.5,
                    fill: "text-strong",
                    opacity: 0.8,
                }),
            )
        }
        return ui.box(
            {
                key: opts.key,
                w: width,
                h: height,
                fill: "surface-3",
                radius: 999,
                clip: true,
                help: opts.help,
                onPress: opts.onPress,
            },
            children,
        )
    }

    /**
     * @param {any} row
     * @param {number} now
     * @param {string} mode
     * @param {number} warnAt
     * @param {boolean} preview
     * @param {string} lang
     */
    function resetHint(row, now, mode, warnAt, preview, lang) {
        if (mode === "never") return ""
        const exhausted = row.used >= 100 || row.status === "limited"
        const isWarn = warnAt > 0 && row.used >= warnAt
        if (mode === "exhausted" && !exhausted) return ""
        if (mode === "warn" && !exhausted && !isWarn) return ""
        if (row.resetsAtMs && row.resetsAtMs > now) return core.span(row.resetsAtMs - now, lang)
        return preview && row.resetsIn ? row.resetsIn : ""
    }

    /**
     * @param {any} row
     * @param {number} now
     * @param {any} card
     * @returns {boolean}
     */
    function isHot(row, now, card) {
        const pace = core.estimateWindowPace(row, now, card.snapshots)
        return !!pace && pace.kind === "hot"
    }

    /**
     * @param {{ card: any, variant: "bottom" | "top" | "titlebar", preview?: boolean, active?: boolean, compact?: boolean }} opts
     * @returns {UiNode | null}
     */
    function buildStrip(opts) {
        const { card, variant, preview, active, compact } = opts
        const p = state.guiPrefs()
        const s = state.sharedPrefs()
        const l = state.lang()
        const t = state.t
        const placements = Array.isArray(p.placements) ? p.placements : []
        const previewRows = card && card.ok ? core.selectStripRows(card.rows, state.visibleWindows(), p.stripMode) : []
        if (!preview) {
            if (state.isAutoHidden(previewRows)) return null
            if (!placements.includes(variant)) return null
            if (variant === "top" && active === false) return null
        }
        const palette = fmt.resolvePalette(p.palette)
        const showRemaining = s.showRemaining === true
        const metrics =
            /** @type {Record<string, { fontSize: number, gap: number, barWidth: number, barHeight: number }>} */ (
                fmt.DENSITY_METRICS
            )[String(p.density)] || fmt.DENSITY_METRICS.normal
        const now = Date.now()
        const chrome = variant === "top" || variant === "titlebar"
        const titlebarMode =
            variant === "titlebar" && fmt.TITLEBAR_MODES.includes(p.titlebarCompact) ? p.titlebarCompact : "full"
        const compactTitlebar = variant === "titlebar" && titlebarMode === "percent"
        const showBars = p.showBars === true && !(chrome && compact === true) && !compactTitlebar
        const showPct = p.showPercent === true || p.showBars !== true || (chrome && compact === true) || compactTitlebar
        const stripMode = variant === "titlebar" && titlebarMode === "tightest" ? "tightest" : p.stripMode
        const rows = card && card.ok ? core.selectStripRows(card.rows, state.visibleWindows(), stripMode, now) : []
        const openLimits = preview ? undefined : () => void state.showLimits(true)
        const base = t("command.limits")
        const errorText =
            card && card.ok
                ? ""
                : `${t("command.limits")}: ${state.ready() ? core.shortErrorLabel(core.cardErrorText(card, l), l) : "…"}`
        const ariaLabel =
            card && card.ok
                ? `${base}: ${rows
                      .map((/** @type {any} */ row) => {
                          const pct = core.displayPercent(row.used, showRemaining)
                          return `${core.windowLabel(row, l)} ${pct}%`
                      })
                      .join("; ")}`
                : errorText
        const tooltip = fmt.stripTooltip(card, { shared: s }, l, t, state.staleError())

        /** @type {UiNode[]} */
        const content = []
        if (!card || !card.ok) {
            content.push(ui.text(errorText, { key: "error", size: metrics.fontSize, color: "status-warning" }))
        } else {
            for (const row of rows) {
                const rowWarn = fmt.warnThresholdFor(s, core.rowWindowKey(row))
                /** @type {UiNode[]} */
                const rowChildren = []
                if (p.showLabels) {
                    rowChildren.push(
                        ui.text(core.windowLabel(row, l), {
                            key: "label",
                            size: metrics.fontSize,
                            color: "text-weak",
                        }),
                    )
                }
                if (showBars) {
                    rowChildren.push(
                        miniBar({
                            key: "bar",
                            used: core.displayPercent(row.used, showRemaining),
                            width: metrics.barWidth,
                            height: metrics.barHeight,
                            palette,
                            warnAt: rowWarn,
                            elapsedRatio: p.showElapsedTick ? core.windowElapsedRatio(row, now) : null,
                            onPress: openLimits,
                        }),
                    )
                }
                if (showPct) {
                    rowChildren.push(
                        ui.text(`${core.displayPercent(row.used, showRemaining)}%`, {
                            key: "pct",
                            size: metrics.fontSize,
                            tabular: true,
                        }),
                    )
                }
                const hint = resetHint(row, now, p.stripReset, rowWarn, preview === true, l)
                if (hint) {
                    const exhausted = row.used >= 100 || row.status === "limited"
                    rowChildren.push(
                        ui.text(`(${hint})`, {
                            key: "reset",
                            size: Math.max(9, metrics.fontSize - 1),
                            color: exhausted ? "status-danger" : "text-weak",
                            tabular: true,
                        }),
                    )
                }
                if (p.showPaceIcon && isHot(row, now, card)) {
                    rowChildren.push(
                        ui.icon("bolt", {
                            key: "hot",
                            size: 11,
                            color: "status-warning",
                            help: t("limits.paceHint"),
                        }),
                    )
                }
                content.push(ui.row({ key: row.key ?? row.label, align: "center", gap: 5 }, rowChildren))
            }
        }

        const button = ui.row(
            {
                key: "strip-button",
                role: "button",
                label: ariaLabel,
                help: tooltip,
                cursor: preview ? "default" : "pointer",
                align: "center",
                gap: chrome ? 6 : metrics.gap,
                px: chrome ? 8 : 10,
                py: chrome ? 4 : 3,
                radius: 6,
                border: chrome ? "border-base" : undefined,
                fill: chrome ? "surface-1" : undefined,
                hover: preview ? undefined : "surface-hover",
                onPress: openLimits,
            },
            content,
        )
        if (preview) return button
        if (variant === "bottom") {
            return ui.row({ key: "strip-row", w: "full", justify: "center", py: 2, fill: "bg-weak" }, [button])
        }
        return button
    }

    /**
     * @param {View} view
     * @param {"bottom" | "top" | "titlebar"} kind
     * @param {SlotProps} props
     */
    function renderStripSlot(view, kind, props) {
        const version = `${state.version()}:${state.lang()}:${kind}:${props?.active === false ? 0 : 1}:${props?.compact === true ? 1 : 0}`
        return view.Memo(`opencode-limits-go-strip-${kind}`, version, () =>
            buildStrip({
                card: state.card(),
                variant: kind,
                preview: false,
                active: props?.active,
                compact: props?.compact === true,
            }),
        )
    }

    /** @returns {{ label: string, title: string, icon: string, tone: "accent" | "warning" | "danger" } | null} */
    function composerPillView() {
        const p = state.guiPrefs()
        const placements = Array.isArray(p.placements) ? p.placements : []
        const c = state.card()
        if (
            !placements.includes("composer") ||
            state.isAutoHidden(c && c.ok ? core.selectStripRows(c.rows, state.visibleWindows(), p.stripMode) : [])
        ) {
            return null
        }
        const l = state.lang()
        const t = state.t
        const s = state.sharedPrefs()
        if (!c || !c.ok) {
            const error = c ? core.shortErrorLabel(core.cardErrorText(c, l), l) : "…"
            return {
                label: `${t("command.limits")}: ${error}`,
                title: `${t("command.limits")}: ${c ? core.cardErrorText(c, l) || error : "…"}`,
                icon: "bolt",
                tone: "warning",
            }
        }
        const now = Date.now()
        const rows = core.selectStripRows(c.rows, state.visibleWindows(), p.stripMode, now)
        const remaining = s.showRemaining === true
        const label = rows
            .map((/** @type {any} */ row) => `${core.windowLabel(row, l)} ${core.displayPercent(row.used, remaining)}%`)
            .join(" · ")
        const exhausted = c.rows.some((/** @type {any} */ row) => row.used >= 100 || row.status === "limited")
        const warning = c.rows.some((/** @type {any} */ row) => {
            const warn = fmt.warnThresholdFor(s, core.rowWindowKey(row))
            return (warn > 0 && row.used >= warn) || core.estimateWindowPace(row, now, c.snapshots)?.kind === "hot"
        })
        return {
            label: label || t("command.limits"),
            title: `${t("command.limits")}: ${core.cardText(c, l)}`,
            icon: "bolt",
            tone: exhausted ? "danger" : warning ? "warning" : "accent",
        }
    }

    /**
     * @param {View} view
     * @param {ComposerPillProps} _props
     */
    function renderComposerMenu(view, _props) {
        return view.Memo("opencode-limits-go-composer-menu", `${state.version()}:${state.lang()}`, () => buildComposerMenu())
    }

    function buildComposerMenu() {
        const p = state.guiPrefs()
        const l = state.lang()
        const t = state.t
        const now = Date.now()
        const c = state.card()
        /** @type {UiNode[]} */
        const body = []
        if (!c) {
            body.push(
                ui.row({ key: "loading", gap: 8, align: "center" }, [
                    ui.loader({ key: "loader", size: 16 }),
                    ui.text(t("limits.failed"), { key: "text", size: 11, color: "text-weak" }),
                ]),
            )
        } else if (!c.ok) {
            body.push(
                ui.text(core.cardErrorText(c, l) || t("limits.failed"), {
                    key: "error",
                    size: 11,
                    color: "status-danger-strong",
                    wrap: true,
                }),
            )
        } else {
            const remaining = state.sharedPrefs().showRemaining === true
            const rows = core.selectStripRows(c.rows, state.visibleWindows(), p.stripMode, now)
            for (const row of rows) {
                const rowWarn = fmt.warnThresholdFor(state.sharedPrefs(), core.rowWindowKey(row))
                body.push(
                    ui.row({ key: row.key ?? row.label, gap: 6, align: "center" }, [
                        ui.text(core.windowLabel(row, l), { key: "label", w: 34, size: 11, color: "text-weak" }),
                        miniBar({
                            key: "bar",
                            used: core.displayPercent(row.used, remaining),
                            width: 56,
                            height: 5,
                            palette: fmt.resolvePalette(p.palette),
                            warnAt: rowWarn,
                        }),
                        ui.text(`${core.displayPercent(row.used, remaining)}%`, {
                            key: "pct",
                            w: 34,
                            size: 11,
                            textAlign: "end",
                            tabular: true,
                        }),
                        ui.text(fmt.resetLine(row, now, l, p.timeFormat, p.resetFormat, t), {
                            key: "reset",
                            size: 10,
                            color: "text-weak",
                            grow: 1,
                            shrink: true,
                            minW: 0,
                            wrap: true,
                        }),
                    ]),
                )
            }
            if (p.dialogBudget) {
                for (const row of c.rows) {
                    const budget = core.windowBudget(row, now, c.snapshots)
                    if (!budget) continue
                    body.push(
                        ui.text(core.budgetText(budget, l), {
                            key: `budget-${budget.key}`,
                            size: 10,
                            color: budget.status === "over" ? "status-warning" : "text-weak",
                            tabular: true,
                            wrap: true,
                        }),
                    )
                }
            }
        }
        body.push(
            ui.row({ key: "menu-actions", w: "full", gap: 6, align: "center", wrap: true }, [
                ui.button({
                    key: "open",
                    text: t("limits.open"),
                    variant: "contrast",
                    size: "small",
                    onPress: () => void state.showLimits(true),
                }),
                ui.button({
                    key: "analytics",
                    text: t("analytics.title"),
                    variant: "neutral",
                    size: "small",
                    onPress: () => state.openAnalyticsPanel(),
                }),
                ui.button({
                    key: "settings",
                    text: t("limits.settings"),
                    icon: "settings-gear",
                    variant: "ghost",
                    size: "small",
                    onPress: () => state.openSettings(),
                }),
            ]),
        )
        return ui.col({ key: "composer-menu", w: "full", gap: 8 }, body)
    }

    /**
     * @param {View} view
     */
    function renderPluginSetting(view) {
        return view.Memo("opencode-limits-go-setting", `${state.version()}:${state.lang()}`, () => {
            const l = state.lang()
            const t = state.t
            const c = state.card()
            const summary =
                c && c.ok
                    ? core.cardText(c, l)
                    : c
                      ? core.shortErrorLabel(core.cardErrorText(c, l), l)
                      : "…"
            return ui.row({ key: "plugin-setting", gap: 8, align: "center" }, [
                ui.text(summary, { key: "summary", size: 11, color: "text-weak", tabular: true }),
                ui.button({
                    key: "open",
                    text: t("limits.open"),
                    variant: "neutral",
                    size: "small",
                    onPress: () => void state.showLimits(true),
                }),
            ])
        })
    }

    /**
     * @param {View} view
     */
    function renderLimitsDialog(view) {
        return view.Memo("opencode-limits-go-dialog", `${state.version()}:${state.lang()}`, () => buildLimitsDialog())
    }

    function buildLimitsDialog() {
        const p = state.guiPrefs()
        const s = state.sharedPrefs()
        const l = state.lang()
        const t = state.t
        const now = Date.now()
        const c = state.card()
        const palette = fmt.resolvePalette(p.palette)
        const warnAt = Number(s.warnThreshold) || 0
        const showRemaining = s.showRemaining === true
        const staleError = state.staleError()
        const sparkTone = fmt.warnThresholdFor(s, "rolling")

        /** @type {UiNode[]} */
        const body = []

        if (staleError) {
            body.push(
                ui.box(
                    { key: "stale", pad: 6, px: 9, radius: 6, border: "status-warning", fill: "status-warning-bg" },
                    [ui.text(t("limits.stale", { error: staleError }), { size: 11, color: "status-warning" })],
                ),
            )
        }

        if (!c) {
            body.push(
                ui.row({ key: "loading", gap: 8, align: "center" }, [
                    ui.loader({ size: 16 }),
                    ui.text(t("settings.version.checking"), { size: 12, color: "text-weak" }),
                ]),
            )
        } else if (!c.ok) {
            const raw = (core.cardErrorText(c, l) || "").toLowerCase()
            const authHint =
                c.errorCode === "AUTH" ||
                c.errorCode === "NO_TOKEN" ||
                core.isAuthError(raw) ||
                raw.includes("no token") ||
                raw.includes("нет токена")
            body.push(
                ui.box(
                    { key: "error", pad: 8, px: 10, radius: 8, border: "status-danger", fill: "status-danger-bg" },
                    [ui.text(core.cardErrorText(c, l) || t("limits.failed"), { size: 12, color: "status-danger-strong", wrap: true })],
                ),
            )
            if (authHint) body.push(ui.text(t("limits.errorAuthHint"), { key: "auth-hint", size: 11, color: "text-weak", wrap: true }))
        } else {
            const current = c
            const visible = state.visibleWindows()
            for (const row of current.rows) {
                const key = core.rowWindowKey(row)
                const isVisible = key ? visible[key] : true
                const rowWarn = fmt.warnThresholdFor(s, key)
                const rowPace = core.estimateWindowPace(row, now, current.snapshots)
                const verdict = core.windowVerdict(row, now, current.snapshots)
                const elapsed = core.windowElapsedRatio(row, now)
                const deltaTooltip =
                    row.deltaSpanMs && row.deltaSpanMs > 0
                        ? t("limits.deltaSpan", { span: core.span(row.deltaSpanMs, l) })
                        : t("limits.deltaHint")
                /** @type {UiNode[]} */
                const rowChildren = [
                    ui.box(
                        {
                            key: "win",
                            role: "button",
                            label: `${core.windowLabel(row, l)}: ${isVisible ? t("limits.hideOnStrip") : t("limits.showOnStrip")}`,
                            help: t("limits.toggleRowHint"),
                            cursor: "pointer",
                            opacity: isVisible ? 0.85 : 0.35,
                            w: 40,
                            px: 2,
                            py: 2,
                            onPress: () => {
                                if (key) state.toggleWindow(key)
                            },
                        },
                        [ui.text(core.windowLabel(row, l), { size: 12 })],
                    ),
                    miniBar({
                        key: "bar",
                        used: core.displayPercent(row.used, showRemaining),
                        width: 72,
                        height: 6,
                        palette,
                        warnAt: rowWarn,
                        elapsedRatio: elapsed,
                        help: t("limits.elapsedLegend"),
                    }),
                    ui.text(`${core.displayPercent(row.used, showRemaining)}%`, {
                        key: "pct",
                        w: 42,
                        size: 12,
                        textAlign: "end",
                        tabular: true,
                    }),
                    ui.col({ key: "meta", grow: 1, shrink: true, minW: 0, gap: 2 }, [
                        ui.text(
                            [
                                fmt.resetLine(row, now, l, p.timeFormat, p.resetFormat, t),
                                row.status === "limited"
                                    ? t("limits.limited")
                                    : row.status !== "ok" && row.status
                                      ? row.status
                                      : "",
                            ]
                                .filter(Boolean)
                                .join(" · "),
                            { key: "reset", size: 11, color: "text-weak", wrap: true },
                        ),
                        verdict && verdict.kind !== "fits"
                            ? ui.text(core.windowVerdictText(verdict, l), {
                                  key: "verdict",
                                  size: 10,
                                  color: verdict.kind === "exhausted" ? "status-danger" : "status-warning",
                                  wrap: true,
                              })
                            : null,
                    ]),
                ]
                if (row.delta1h && row.delta1h > 0) {
                    rowChildren.push(
                        ui.text(`+${row.delta1h}%`, {
                            key: "delta",
                            size: 10,
                            color: "text-weak",
                            tabular: true,
                            help: deltaTooltip,
                        }),
                    )
                }
                if (rowPace && rowPace.kind === "hot") {
                    rowChildren.push(
                        ui.icon("bolt", {
                            key: "hot",
                            size: 12,
                            color: "status-warning",
                            help: t("limits.paceHint"),
                        }),
                    )
                }
                body.push(ui.row({ key: row.key ?? row.label, align: "center", gap: 8 }, rowChildren))
            }

            const pace = core.paceSummary(current.rows, now, current.snapshots)
            const hasExhausted = current.rows.some((/** @type {any} */ r) => r.used >= 100 || r.status === "limited")
            const z = state.zenActivity()
            const zenLeftAmount =
                z && Array.isArray(z.budgets) && z.budgets.length > 0
                    ? z.budgets.reduce((/** @type {number} */ sum, /** @type {any} */ b) => sum + Math.max(0, b.limit - b.spent), 0)
                    : 0
            const zenLeft = zenLeftAmount > 0 ? t("limits.zenLeft", { amount: core.formatUsd(zenLeftAmount) }) : ""
            if (p.dialogPace && pace) {
                /** @type {{ fill: Color, border: Color, color: Color }} */
                let tone
                if (pace.kind === "exhausted") {
                    tone = { fill: "status-danger-bg", border: "status-danger", color: "status-danger-strong" }
                } else if (pace.kind === "hot") {
                    tone = { fill: "status-warning-bg", border: "status-warning", color: "status-warning" }
                } else {
                    tone = { fill: "surface-1", border: "border-weak", color: "text-weak" }
                }
                const line = `${core.paceSummaryText(pace, l)}${(hasExhausted || pace.kind === "hot") && zenLeft ? ` · ${zenLeft}` : ""}`
                body.push(
                    ui.col({ key: "pace", gap: 3, pad: 7, px: 10, radius: 8, border: tone.border, fill: tone.fill }, [
                        ui.text(line, { size: 11, color: tone.color, wrap: true }),
                        ui.text(t("limits.paceExplain"), { size: 10, color: "text-weak", wrap: true }),
                    ]),
                )
            }

            if (p.dialogBudget) {
                /** @type {UiNode[]} */
                const budgetRows = []
                for (const row of current.rows) {
                    const budget = core.windowBudget(row, now, current.snapshots)
                    if (!budget) continue
                    const color =
                        budget.status === "exhausted"
                            ? "status-danger-strong"
                            : budget.status === "over" || budget.status === "tight"
                              ? "status-warning"
                              : "text-weak"
                    budgetRows.push(
                        ui.text(core.budgetText(budget, l), {
                            key: `budget-${budget.key}`,
                            size: 10,
                            color,
                            tabular: true,
                            wrap: true,
                        }),
                    )
                }
                if (budgetRows.length) {
                    body.push(
                        ui.col(
                            { key: "budgets", gap: 3, pad: 6, px: 10, radius: 8, border: "border-weak", fill: "surface-1" },
                            [
                                ui.text(t("limits.budgetTitle"), { key: "title", size: 10, color: "text-weak" }),
                                ...budgetRows,
                            ],
                        ),
                    )
                }
            }

            if (p.dialogSparkline) {
                const data = core.buildSparklinePoints(current.snapshots, "rolling")
                if (data) {
                    const snapshots = Array.isArray(current.snapshots) ? current.snapshots : []
                    const values = snapshots
                        .filter((/** @type {any} */ snap) => typeof snap.rolling === "number" && Number.isFinite(snap.rolling))
                        .sort((/** @type {any} */ a, /** @type {any} */ b) => a.at - b.at)
                        .map((/** @type {any} */ snap) => snap.rolling)
                    body.push(
                        ui.col(
                            { key: "spark", gap: 4, pad: 6, px: 10, radius: 8, border: "border-weak", fill: "surface-1" },
                            [
                                ui.row({ key: "spark-head", justify: "between", align: "center", gap: 8 }, [
                                    ui.text(t("limits.sparklineTitle"), { size: 10, color: "text-weak" }),
                                    ui.text(`${data.min}% → ${data.max}%`, { size: 10, color: "text-weak", tabular: true }),
                                ]),
                                ui.chart({
                                    key: "spark-chart",
                                    kind: "sparkline",
                                    series: [{ values, color: fmt.tone(data.max, palette, sparkTone) }],
                                    h: 26,
                                    height: 26,
                                    w: "full",
                                }),
                            ],
                        ),
                    )
                }
            }

            if (hasExhausted) {
                body.push(ui.text(t("limits.fallbackHint"), { key: "fallback", size: 11, color: "text-weak", wrap: true }))
            }

            const hasZenDetails =
                p.showZenStats === true &&
                !!z &&
                ((Array.isArray(z.budgets) && z.budgets.length > 0) ||
                    z.today.goTokens > 0 ||
                    z.today.zenTokens > 0 ||
                    z.today.zenCostUsd > 0 ||
                    (Array.isArray(z.today.topModels) && z.today.topModels.length > 0) ||
                    z.week.goTokens > 0 ||
                    z.week.zenTokens > 0 ||
                    z.week.zenCostUsd > 0)
            if (hasZenDetails) {
                /** @type {UiNode[]} */
                const zen = [ui.text(t("limits.zenTitle"), { key: "zen-title", size: 11, weight: "medium", color: "text-strong" })]
                const today = z.today
                if (today.goTokens > 0 || today.zenTokens > 0 || today.zenCostUsd > 0) {
                    /** @type {UiNode[]} */
                    const todayChildren = []
                    if (today.goTokens > 0) {
                        todayChildren.push(
                            ui.text(`${t("limits.todayGo")}: ${core.formatTokensCompact(today.goTokens)} · ${today.goSteps} ${t("limits.steps")}`, {
                                key: "go",
                                size: 11,
                                color: "text-weak",
                                tabular: true,
                            }),
                        )
                    }
                    if (today.zenTokens > 0 || today.zenCostUsd > 0) {
                        todayChildren.push(
                            ui.text(`${t("limits.todayZen")}: ${core.formatUsd(today.zenCostUsd)} (${core.formatTokensCompact(today.zenTokens)})`, {
                                key: "zen",
                                size: 11,
                                color: "text-weak",
                                tabular: true,
                            }),
                        )
                    }
                    zen.push(ui.row({ key: "today", gap: 12, wrap: true, justify: "between" }, todayChildren))
                }
                const week = z.week
                if (week.goTokens > 0 || week.zenTokens > 0 || week.zenCostUsd > 0) {
                    const top = Array.isArray(week.topModels) && week.topModels[0] ? week.topModels[0].modelID : ""
                    const parts = [t("limits.week")]
                    if (week.goTokens > 0) parts.push(`Go ${core.formatTokensCompact(week.goTokens)}`)
                    if (week.zenTokens > 0 || week.zenCostUsd > 0) {
                        parts.push(`Zen ${core.formatUsd(week.zenCostUsd)} (${core.formatTokensCompact(week.zenTokens)})`)
                    }
                    if (top) parts.push(top)
                    zen.push(ui.text(parts.join(" · "), { key: "week", size: 11, color: "text-weak", tabular: true }))
                }
                if (Array.isArray(today.topModels) && today.topModels.length > 0) {
                    zen.push(
                        ui.text(
                            `${t("limits.models")}: ${today.topModels
                                .map((/** @type {any} */ m) => `${m.modelID} (${core.formatTokensCompact(m.tokens)})`)
                                .join(" · ")}`,
                            { key: "models", size: 10, color: "text-weak", tabular: true, wrap: true },
                        ),
                    )
                }
                for (const budget of z.budgets || []) {
                    const pct = Math.min(100, Math.round((budget.spent / budget.limit) * 100))
                    /** @type {UiNode[]} */
                    const budgetChildren = [
                        ui.text(t("limits.budget"), { key: "label", size: 11, color: "text-weak" }),
                        miniBar({ key: "bar", used: pct, width: 60, height: 5, palette, warnAt }),
                        ui.text(`${core.formatUsd(budget.spent)} / ${core.formatUsd(budget.limit)}`, {
                            key: "amount",
                            size: 11,
                            color: "text-weak",
                            tabular: true,
                        }),
                    ]
                    if (budget.resetsAt > 0) {
                        budgetChildren.push(
                            ui.spacer({ key: "spacer", grow: 1 }),
                            ui.text(`${t("limits.reset")} ${core.span(budget.resetsAt - now, l)}`, {
                                key: "reset",
                                size: 11,
                                color: "text-weak",
                                tabular: true,
                            }),
                        )
                    }
                    zen.push(ui.row({ key: `budget-${budget.id}`, align: "center", gap: 8, opacity: 0.85 }, budgetChildren))
                }
                body.push(ui.col({ key: "zen", gap: 5, pad: 8, px: 10, radius: 8, border: "border-weak", fill: "surface-1" }, zen))
            }

            if (p.dialogSource && core.sourceLabel(current.source, l)) {
                body.push(ui.text(core.sourceLabel(current.source, l), { key: "source", size: 11, color: "text-weak" }))
            }
        }

        /** @type {UiNode[]} */
        const footerLeft = [
            ui.iconButton({
                key: "settings",
                icon: "settings-gear",
                label: t("limits.settings"),
                help: t("limits.settings"),
                variant: "neutral",
                size: "small",
                onPress: () => {
                    state.closeDialog()
                    state.openSettings()
                },
            }),
        ]
        if (c && !c.ok) {
            footerLeft.push(
                ui.button({
                    key: "copy-login",
                    text: t("limits.copyLogin"),
                    icon: "copy",
                    variant: "neutral",
                    size: "small",
                    onPress: () => state.copyLogin(),
                }),
            )
        }
        footerLeft.push(
            ui.button({
                key: "console",
                text: t("limits.console"),
                icon: "square-arrow-top-right",
                variant: "neutral",
                size: "small",
                help: t("limits.consoleHint"),
                onPress: () => state.openConsole(),
            }),
        )
        /** @type {UiNode[]} */
        const footerRight = [
            ui.button({
                key: "refresh",
                text: c && !c.ok ? t("limits.retry") : t("limits.refresh"),
                icon: "refresh",
                variant: "neutral",
                loading: state.refreshing(),
                onPress: () => void state.refresh(true),
            }),
            ui.button({
                key: "close",
                text: t("limits.close"),
                variant: "contrast",
                autofocus: true,
                onPress: () => state.closeDialog(),
            }),
        ]
        const description =
            c && c.ok ? fmt.dialogDescription(c, now, s.identityDisplay, t, l) : c ? "" : "…"
        return ui.col({ key: "limits-dialog", w: "full", fill: "bg-base" }, [
            ui.dialogHeader({
                key: "header",
                title: t("command.limits"),
                description,
                closeLabel: t("limits.close"),
            }),
            ui.col({ key: "body", w: "full", gap: 9, px: 16, pt: 4, pb: 8 }, body),
            ui.row({ key: "footer", w: "full", px: 16, py: 12, justify: "between", align: "center", gap: 8 }, [
                ui.row({ key: "footer-left", gap: 6, align: "center" }, footerLeft),
                ui.row({ key: "footer-right", gap: 8, align: "center" }, footerRight),
            ]),
        ])
    }

    /**
     * @param {View} view
     * @param {PanelProps} props
     */
    function renderAnalyticsPanel(view, props) {
        const version = `${state.version()}:${state.lang()}:${state.historySnapshots().length}:${props?.width ?? 0}:${props?.compact === true ? 1 : 0}`
        return view.Memo("opencode-limits-go-analytics", version, () => buildAnalyticsPanel(props))
    }

    /** @param {PanelProps} props */
    function buildAnalyticsPanel(props) {
        const p = state.guiPrefs()
        const l = state.lang()
        const t = state.t
        const now = Date.now()
        const snapshots = state.historySnapshots()
        const loading = state.historyLoading()
        const card = state.card()
        const z = state.zenActivity()

        /** @type {UiNode[]} */
        const body = []

        body.push(
            ui.row({ key: "analytics-head", w: "full", justify: "between", align: "center", gap: 8 }, [
                ui.col({ key: "titles", gap: 2, grow: 1, shrink: true, minW: 0 }, [
                    ui.text(t("analytics.title"), { key: "title", size: 14, weight: "medium", color: "text-strong" }),
                    ui.text(t("analytics.description"), { key: "desc", size: 11, color: "text-weak", wrap: true }),
                ]),
                ui.row({ key: "actions", gap: 4, align: "center", wrap: true }, [
                    ui.button({
                        key: "refresh",
                        text: t("analytics.refresh"),
                        icon: "refresh",
                        variant: "neutral",
                        size: "small",
                        loading,
                        onPress: () => state.openAnalytics(),
                    }),
                    ui.button({
                        key: "export-csv",
                        text: t("analytics.exportCsv"),
                        variant: "neutral",
                        size: "small",
                        onPress: () => void state.exportHistory("csv"),
                    }),
                    ui.button({
                        key: "export-json",
                        text: t("analytics.exportJson"),
                        variant: "neutral",
                        size: "small",
                        onPress: () => void state.exportHistory("json"),
                    }),
                ]),
            ]),
        )

        if (card && card.ok) {
            /** @type {UiNode[]} */
            const budgetLines = []
            for (const row of card.rows) {
                const budget = core.windowBudget(row, now, card.snapshots)
                if (!budget) continue
                const color =
                    budget.status === "exhausted"
                        ? "status-danger-strong"
                        : budget.status === "over" || budget.status === "tight"
                          ? "status-warning"
                          : "text-weak"
                budgetLines.push(
                    ui.text(core.budgetText(budget, l), {
                        key: `budget-${budget.key}`,
                        size: 10,
                        color,
                        tabular: true,
                        wrap: true,
                    }),
                )
            }
            if (budgetLines.length) {
                body.push(
                    ui.col(
                        { key: "analytics-budgets", gap: 3, pad: 8, px: 10, radius: 8, border: "border-weak", fill: "surface-1" },
                        [
                            ui.text(t("analytics.budgetTitle"), { key: "title", size: 11, weight: "medium", color: "text-strong" }),
                            ...budgetLines,
                        ],
                    ),
                )
            }
        }

        if (snapshots.length) {
            const week = core.summarizeHistoryWeek(snapshots, now)
            body.push(
                ui.col(
                    { key: "analytics-week", gap: 3, pad: 8, px: 10, radius: 8, border: "border-weak", fill: "surface-1" },
                    [
                        ui.text(t("analytics.weekSummaryTitle"), {
                            key: "title",
                            size: 11,
                            weight: "medium",
                            color: "text-strong",
                        }),
                        ui.text(
                            t("analytics.weekSummary", {
                                r: week.peakRolling,
                                w: week.peakWeekly,
                                m: week.peakMonthly,
                                resets: week.resets,
                            }),
                            { key: "value", size: 10, color: "text-weak", tabular: true, wrap: true },
                        ),
                    ],
                ),
            )
        }

        if (!snapshots.length) {
            body.push(
                ui.col(
                    { key: "analytics-empty", gap: 6, pad: 12, px: 12, radius: 8, border: "border-weak", fill: "surface-1", align: "center" },
                    loading
                        ? [
                              ui.loader({ key: "loader", size: 16 }),
                              ui.text(t("analytics.loading"), { key: "text", size: 11, color: "text-weak" }),
                          ]
                        : [ui.text(t("analytics.empty"), { key: "text", size: 11, color: "text-weak", wrap: true })],
                ),
            )
        } else {
            const days = core.buildDailyHistory(snapshots, 14, now)
            const resetEvents = core
                .detectUsageResets(snapshots)
                .filter((/** @type {any} */ e) => e.at >= now - 14 * 86_400_000)
            /** @type {Record<string, number>} */
            const forecasts = {}
            if (card && card.ok) {
                for (const row of card.rows) {
                    const key = core.rowWindowKey(row)
                    const budget = core.windowBudget(row, now, card.snapshots)
                    if (key && budget) forecasts[key] = budget.projectedPct
                }
            }
            const forecastParts = []
            for (const item of [
                { key: "rolling", label: core.windowLabel({ key: "rolling", label: "5h" }, l) },
                { key: "weekly", label: core.windowLabel({ key: "weekly", label: "1w" }, l) },
                { key: "monthly", label: core.windowLabel({ key: "monthly", label: "1m" }, l) },
            ]) {
                if (forecasts[item.key] === undefined) continue
                forecastParts.push(t("analytics.forecastValue", { label: item.label, pct: forecasts[item.key] }))
            }
            /** @type {Array<{ key: "rolling" | "weekly" | "monthly", name: string, values: number[], color: Color }>} */
            const series = [
                {
                    key: "rolling",
                    name: core.windowLabel({ key: "rolling", label: "5h" }, l),
                    values: days.map((/** @type {any} */ d) => Number(d.rolling) || 0),
                    color: "status-success",
                },
                {
                    key: "weekly",
                    name: core.windowLabel({ key: "weekly", label: "1w" }, l),
                    values: days.map((/** @type {any} */ d) => Number(d.weekly) || 0),
                    color: "accent",
                },
                {
                    key: "monthly",
                    name: core.windowLabel({ key: "monthly", label: "1m" }, l),
                    values: days.map((/** @type {any} */ d) => Number(d.monthly) || 0),
                    color: "status-warning",
                },
            ]
            const labelW = 48
            const forecastW = 42
            const seriesRows = series.map((item) => {
                const projected = forecasts[item.key]
                const projectedColor =
                    projected === undefined
                        ? "text-weak"
                        : projected >= 100
                          ? "status-danger"
                          : projected >= 90
                            ? "status-warning"
                            : "text-weak"
                /** @type {UiNode[]} */
                const rowChildren = [
                    ui.row({ key: "label", w: labelW, gap: 4, align: "center" }, [
                        ui.box({ key: "dot", w: 8, h: 8, radius: 99, fill: item.color }),
                        ui.text(item.name, { key: "name", size: 10, color: "text-weak" }),
                    ]),
                    ui.row(
                        { key: "bars", grow: 1, shrink: true, minW: 0, h: 52, gap: 2 },
                        item.values.map((value, index) => {
                            const pct = Math.min(100, Math.max(0, Math.round(value)))
                            return ui.col({ key: `col-${index}`, grow: 1, minW: 1, h: 52, justify: "end" }, [
                                ui.box({
                                    key: "bar",
                                    w: "full",
                                    h: pct > 0 ? Math.max(2, Math.round((pct / 100) * 52)) : 1,
                                    radius: 2,
                                    fill: item.color,
                                    opacity: pct > 0 ? 0.85 : 0.2,
                                    help: `${fmt.shortDay(days[index]?.at ?? now)} · ${item.name} ${pct}%`,
                                }),
                            ])
                        }),
                    ),
                ]
                if (projected !== undefined) {
                    const barH = Math.max(2, Math.round((Math.min(120, Math.max(0, projected)) / 120) * 52))
                    rowChildren.push(
                        ui.col({ key: "forecast", w: forecastW, h: 52, gap: 2, justify: "end", align: "center" }, [
                            ui.text(`${projected}%`, {
                                key: "pct",
                                size: 9,
                                color: projectedColor,
                                tabular: true,
                                help: t("analytics.forecastHint"),
                            }),
                            ui.box({
                                key: "bar",
                                w: 5,
                                h: barH,
                                radius: 2,
                                fill: projectedColor === "text-weak" ? item.color : projectedColor,
                                opacity: 0.7,
                                help: t("analytics.forecastHint"),
                            }),
                        ]),
                    )
                }
                return ui.row({ key: `series-${item.name}`, w: "full", gap: 6 }, rowChildren)
            })
            const resetStrip = ui.row({ key: "reset-row", w: "full", gap: 6, align: "center" }, [
                ui.spacer({ key: "spacer", w: labelW }),
                ui.row(
                    { key: "reset-strip", grow: 1, gap: 2, align: "center" },
                    days.map((/** @type {any} */ d, /** @type {number} */ index) =>
                        ui.box({
                            key: `reset-${index}`,
                            grow: 1,
                            minW: 1,
                            h: 5,
                            radius: 2,
                            fill: d.resetKeys.length ? "status-info" : "surface-3",
                            help:
                                d.resetKeys.length > 0
                                    ? `${fmt.shortDay(d.at)} · ${d.resetKeys
                                          .map((/** @type {string} */ k) => core.windowLabel({ key: k, label: k }, l))
                                          .join(", ")}`
                                    : fmt.shortDay(d.at),
                        }),
                    ),
                ),
                forecastParts.length > 0 ? ui.spacer({ key: "forecast-spacer", w: forecastW }) : null,
            ])
            const recentResets = resetEvents
                .slice(-6)
                .reverse()
                .map(
                    (/** @type {any} */ e) =>
                        `${core.windowLabel({ key: e.key, label: e.key }, l)} ${core.shortDate(e.at, p.timeFormat)}`,
                )
                .join(" · ")
            body.push(
                ui.col(
                    { key: "analytics-history", gap: 6, pad: 10, px: 12, radius: 8, border: "border-weak", fill: "surface-1" },
                    [
                        ui.row({ key: "history-head", w: "full", justify: "between", align: "center", gap: 8 }, [
                            ui.text(t("analytics.historyTitle"), {
                                key: "title",
                                size: 11,
                                weight: "medium",
                                color: "text-strong",
                            }),
                            ui.text(t("analytics.scaleHint"), {
                                key: "scale",
                                size: 9,
                                color: "text-weak",
                                tabular: true,
                            }),
                        ]),
                        forecastParts.length > 0
                            ? ui.text(t("analytics.forecast", { value: forecastParts.join(" · ") }), {
                                  key: "forecast-line",
                                  size: 10,
                                  color: "text-weak",
                                  tabular: true,
                                  wrap: true,
                              })
                            : null,
                        ...seriesRows,
                        ui.row({ key: "history-axis", w: "full", gap: 6 }, [
                            ui.spacer({ key: "spacer", w: labelW }),
                            ui.row({ key: "dates", grow: 1, justify: "between" }, [
                                ui.text(fmt.shortDay(days[0]?.at ?? now), {
                                    key: "start",
                                    size: 9,
                                    color: "text-weak",
                                    tabular: true,
                                }),
                                ui.text(fmt.shortDay(days[days.length - 1]?.at ?? now), {
                                    key: "end",
                                    size: 9,
                                    color: "text-weak",
                                    tabular: true,
                                }),
                            ]),
                            forecastParts.length > 0
                                ? ui.text(t("analytics.forecastHint"), {
                                      key: "forecast-axis",
                                      w: forecastW,
                                      size: 9,
                                      color: "text-weak",
                                      textAlign: "center",
                                  })
                                : null,
                        ]),
                        ui.text(t("analytics.resetMarkers"), { key: "reset-title", size: 10, color: "text-weak" }),
                        resetStrip,
                        ui.text(recentResets || t("analytics.noResets"), {
                            key: "resets-text",
                            size: 10,
                            color: "text-weak",
                            tabular: true,
                            wrap: true,
                        }),
                    ],
                ),
            )

            const heat = core.buildUsageHeatmap(snapshots, now, 28)
            const cellHeight = props && props.width && props.width < 340 ? 8 : 11
            const maxHeat = heat.max > 0 ? heat.max : 1
            /** @type {UiNode[]} */
            const heatRows = []
            for (let weekday = 0; weekday < 7; weekday++) {
                /** @type {UiNode[]} */
                const cells = [
                    ui.text(t(`analytics.weekday.${weekday}`), {
                        key: "day",
                        w: 28,
                        size: 10,
                        color: "text-weak",
                    }),
                ]
                for (let hour = 0; hour < 24; hour++) {
                    const value = Number(heat.cells[weekday]?.[hour]) || 0
                    const ratio = value > 0 ? value / maxHeat : 0
                    const fill =
                        value <= 0
                            ? "surface-3"
                            : ratio < 0.33
                              ? "status-success"
                              : ratio < 0.66
                                ? "status-warning"
                                : "status-danger"
                    cells.push(
                        ui.box({
                            key: `cell-${hour}`,
                            grow: 1,
                            minW: 4,
                            h: cellHeight,
                            radius: 2,
                            fill,
                            opacity: value > 0 ? 0.2 + 0.8 * ratio : 1,
                            help: `${t(`analytics.weekday.${weekday}`)} ${fmt.hourLabel(hour)} · +${Math.round(value)}%`,
                        }),
                    )
                }
                heatRows.push(ui.row({ key: `heat-${weekday}`, w: "full", gap: 2, align: "center" }, cells))
            }
            const hourTicks = ui.row(
                { key: "heat-hours", w: "full", gap: 2, align: "center" },
                [
                    ui.spacer({ key: "spacer", w: 28 }),
                    ...Array.from({ length: 24 }, (_, hour) =>
                        ui.text(hour % 6 === 0 ? String(hour).padStart(2, "0") : "", {
                            key: `hour-${hour}`,
                            grow: 1,
                            minW: 4,
                            size: 9,
                            color: "text-weak",
                            tabular: true,
                        }),
                    ),
                ],
            )
            body.push(
                ui.col(
                    { key: "analytics-heatmap", gap: 4, pad: 10, px: 12, radius: 8, border: "border-weak", fill: "surface-1" },
                    [
                        ui.text(t("analytics.heatmapTitle"), { key: "title", size: 11, weight: "medium", color: "text-strong" }),
                        ui.text(t("analytics.heatmapHint"), { key: "hint", size: 10, color: "text-weak", wrap: true }),
                        ...heatRows,
                        hourTicks,
                        ui.text(
                            heat.total > 0
                                ? t("analytics.heatmapTotal", { total: Math.round(heat.total) })
                                : t("analytics.heatmapEmpty"),
                            { key: "total", size: 10, color: "text-weak", tabular: true },
                        ),
                    ],
                ),
            )
        }

        const activityRows = [
            { key: "today", label: t("analytics.today"), summary: z?.today },
            { key: "week", label: t("analytics.week"), summary: z?.week },
        ]
        /** @type {UiNode[]} */
        const modelNodes = []
        for (const item of activityRows) {
            const summary = item.summary
            if (!summary) continue
            const hasData =
                summary.goTokens > 0 ||
                summary.zenTokens > 0 ||
                summary.zenCostUsd > 0 ||
                (Array.isArray(summary.topModels) && summary.topModels.length > 0)
            if (!hasData) continue
            const parts = []
            if (summary.goTokens > 0) parts.push(`Go ${core.formatTokensCompact(summary.goTokens)} · ${summary.goSteps} ${t("limits.steps")}`)
            if (summary.zenTokens > 0 || summary.zenCostUsd > 0) {
                parts.push(`Zen ${core.formatUsd(summary.zenCostUsd)} (${core.formatTokensCompact(summary.zenTokens)})`)
            }
            modelNodes.push(
                ui.text(`${item.label}: ${parts.join(" · ")}`, {
                    key: `${item.key}-totals`,
                    size: 11,
                    color: "text-weak",
                    tabular: true,
                    wrap: true,
                }),
            )
            for (const m of summary.topModels || []) {
                const modelParts = [
                    m.modelID,
                    `${core.formatTokensCompact(m.tokens)} ${t("analytics.tokens")}`,
                    ...(m.costUsd > 0 ? [core.formatUsd(m.costUsd)] : []),
                ]
                modelNodes.push(
                    ui.text(modelParts.join(" · "), {
                        key: `${item.key}-${m.providerID}-${m.modelID}`,
                        size: 10,
                        color: "text-weak",
                        tabular: true,
                        wrap: true,
                    }),
                )
            }
        }
        if (!modelNodes.length) {
            modelNodes.push(
                ui.text(loading ? t("analytics.loading") : t("analytics.noModels"), {
                    key: "no-models",
                    size: 10,
                    color: "text-weak",
                    wrap: true,
                }),
            )
        }
        body.push(
            ui.col(
                { key: "analytics-models", gap: 4, pad: 10, px: 12, radius: 8, border: "border-weak", fill: "surface-1" },
                [
                    ui.text(t("analytics.modelsTitle"), { key: "title", size: 11, weight: "medium", color: "text-strong" }),
                    ...modelNodes,
                ],
            ),
        )

        return ui.col({ key: "analytics-panel", w: "full", gap: 10, px: 12, py: 10 }, body)
    }

    /**
     * @param {View} view
     * @param {SettingsPageProps} _props
     */
    function renderSettingsPage(view, _props) {
        return view.Memo("opencode-limits-go-settings", `${state.version()}:${state.lang()}`, () => buildSettingsPage())
    }

    /**
     * @param {string} id
     * @param {string} title
     * @param {string | undefined} description
     * @param {UiNode} control
     */
    function row(id, title, description, control) {
        return ui.settingsRow({ key: id, id, title, description }, control)
    }

    /**
     * @param {string} id
     * @param {string} title
     * @param {string} description
     * @param {string} value
     * @param {Array<{ value: string, label: string }>} options
     * @param {(value: string) => void} onChange
     */
    function selectRow(id, title, description, value, options, onChange) {
        return row(
            id,
            title,
            description,
            ui.select({
                key: `${id}-select`,
                label: title,
                value,
                options,
                shrink: true,
                minW: 0,
                onChange: (event) => onChange(event.value ?? ""),
            }),
        )
    }

    /**
     * @param {string} id
     * @param {string} title
     * @param {string} description
     * @param {boolean} checked
     * @param {(checked: boolean) => void} onChange
     */
    function switchRow(id, title, description, checked, onChange) {
        return row(
            id,
            title,
            description,
            ui.switch({
                key: `${id}-switch`,
                label: title,
                checked: checked === true,
                onChange: (event) => onChange(event.checked === true),
            }),
        )
    }

    /** @param {string} path */
    function labels(path) {
        return (/** @type {string[]} */ values) => values.map((value) => ({ value, label: state.t(`${path}.${value}`) }))
    }

    function buildSettingsPage() {
        const p = state.guiPrefs()
        const s = state.sharedPrefs()
        const l = state.lang()
        const t = state.t
        const v = state.visibleWindows()
        const info = state.updateInfo()
        const managedByDev = !!(info && info.managedByDev)

        const placements = Array.isArray(p.placements) ? p.placements : []
        const placementText =
            placements.length > 0
                ? fmt.PLACEMENTS.filter((key) => placements.includes(key))
                      .map((key) => t(`settings.placement.${key}`))
                      .join(" + ")
                : t("settings.placement.none")
        const preview = buildStrip({
            card: PREVIEW_CARD,
            variant: placements.includes("top")
                ? "top"
                : placements.includes("titlebar")
                  ? "titlebar"
                  : placements.includes("bottom")
                    ? "bottom"
                    : "bottom",
            preview: true,
        })
        const hourOptions = Array.from({ length: 24 }, (_, hour) => ({
            value: String(hour),
            label: fmt.hourLabel(hour),
        }))
        const presetKeys = ["standard", "only5h", "text", "minimal"]
        const active = state.activePreset()
        const presetButtons = presetKeys.map((key) =>
            ui.button({
                key,
                text: t(`settings.presets.${key}`),
                size: "small",
                variant: active === key ? "contrast" : "neutral",
                onPress: () => state.applyPreset(key),
            }),
        )
        const winKeys = ["rolling", "weekly", "monthly"]
        const winButtons = winKeys.map((key) => {
            const on = !!state.visibleWindows()[key]
            return ui.button({
                key,
                text: core.windowLabel({ key, label: key }, l),
                size: "small",
                variant: on ? "contrast" : "neutral",
                onPress: () => state.toggleWindow(key),
            })
        })
        const activeCount = Number(v.rolling) + Number(v.weekly) + Number(v.monthly)
        if (activeCount < 3) {
            winButtons.push(
                ui.button({
                    key: "all",
                    text: t("settings.windows.all"),
                    size: "small",
                    variant: "ghost",
                    onPress: () => state.showAllWindows(),
                }),
            )
        }

        const placementButtons = fmt.PLACEMENTS.map((key) => {
            const on = placements.includes(key)
            return ui.button({
                key,
                text: t(`settings.placement.${key}`),
                size: "small",
                variant: on ? "contrast" : "neutral",
                onPress: () => {
                    const next = on
                        ? placements.filter((/** @type {string} */ item) => item !== key)
                        : fmt.PLACEMENTS.filter((item) => item === key || placements.includes(item))
                    state.updateGuiPrefs({ placements: next })
                },
            })
        })

        const stripRows = [
            row(
                "opencode-limits-go-preview",
                t("settings.preview.label"),
                placementText,
                ui.row({ key: "preview", w: "full", justify: "end", align: "center", py: 4 }, preview ? [preview] : []),
            ),
            row(
                "opencode-limits-go-presets",
                t("settings.presets.title"),
                undefined,
                ui.row({ key: "presets", gap: 4, wrap: true, justify: "end" }, presetButtons),
            ),
            row(
                "opencode-limits-go-placement",
                t("settings.placement.title"),
                t("settings.placement.description"),
                ui.row({ key: "placements", gap: 4, wrap: true, justify: "end" }, placementButtons),
            ),
            selectRow(
                "opencode-limits-go-titlebarcompact",
                t("settings.titlebarCompact.title"),
                t("settings.titlebarCompact.description"),
                p.titlebarCompact,
                labels("settings.titlebarCompact")(fmt.TITLEBAR_MODES),
                (value) => state.updateGuiPrefs({ titlebarCompact: value }),
            ),
            selectRow(
                "opencode-limits-go-stripmode",
                t("settings.stripMode.title"),
                t("settings.stripMode.description"),
                p.stripMode,
                labels("settings.stripMode")(fmt.STRIP_MODES),
                (value) => state.updateGuiPrefs({ stripMode: value }),
            ),
            row(
                "opencode-limits-go-windows",
                t("settings.windows.title"),
                t("settings.windows.description"),
                ui.row({ key: "windows", gap: 4, wrap: true, justify: "end" }, winButtons),
            ),
            selectRow(
                "opencode-limits-go-style",
                t("settings.style.title"),
                t("settings.style.description"),
                state.stripStyle(),
                labels("settings.style")(["bars_pct", "text", "bars"]),
                (value) => state.setStripStyle(value),
            ),
            selectRow(
                "opencode-limits-go-palette",
                t("settings.palette.title"),
                t("settings.palette.description"),
                fmt.resolvePalette(p.palette),
                labels("settings.palette")(fmt.PALETTES),
                (value) => state.updateGuiPrefs({ palette: value }),
            ),
            selectRow(
                "opencode-limits-go-density",
                t("settings.density.title"),
                t("settings.density.description"),
                p.density,
                labels("settings.density")(fmt.DENSITIES),
                (value) => state.updateGuiPrefs({ density: value }),
            ),
            selectRow(
                "opencode-limits-go-autohide",
                t("settings.autoHide.title"),
                t("settings.autoHide.description"),
                String(p.autoHideBelow),
                labels("settings.autoHide")(["0", "50", "70", "80"]),
                (value) => state.updateGuiPrefs({ autoHideBelow: Number(value) }),
            ),
            selectRow(
                "opencode-limits-go-stripreset",
                t("settings.stripReset.title"),
                t("settings.stripReset.description"),
                p.stripReset,
                labels("settings.stripReset")(fmt.STRIP_RESETS),
                (value) => state.updateGuiPrefs({ stripReset: value }),
            ),
            switchRow(
                "opencode-limits-go-labels",
                t("settings.labels.title"),
                t("settings.labels.description"),
                p.showLabels,
                (checked) => state.updateGuiPrefs({ showLabels: checked }),
            ),
            switchRow(
                "opencode-limits-go-remaining",
                t("settings.remaining.title"),
                t("settings.remaining.description"),
                s.showRemaining,
                (checked) => void state.setShared({ showRemaining: checked }),
            ),
            switchRow(
                "opencode-limits-go-paceicon",
                t("settings.paceIcon.title"),
                t("settings.paceIcon.description"),
                p.showPaceIcon,
                (checked) => state.updateGuiPrefs({ showPaceIcon: checked }),
            ),
            switchRow(
                "opencode-limits-go-elapsedtick",
                t("settings.elapsedTick.title"),
                t("settings.elapsedTick.description"),
                p.showElapsedTick,
                (checked) => state.updateGuiPrefs({ showElapsedTick: checked }),
            ),
        ]

        const dialogRows = [
            selectRow(
                "opencode-limits-go-timeformat",
                t("settings.timeFormat.title"),
                t("settings.timeFormat.description"),
                p.timeFormat,
                labels("settings.timeFormat")(fmt.TIME_FORMATS),
                (value) => state.updateGuiPrefs({ timeFormat: value }),
            ),
            selectRow(
                "opencode-limits-go-resetformat",
                t("settings.resetFormat.title"),
                t("settings.resetFormat.description"),
                p.resetFormat,
                labels("settings.resetFormat")(fmt.RESET_FORMATS),
                (value) => state.updateGuiPrefs({ resetFormat: value }),
            ),
            selectRow(
                "opencode-limits-go-identity",
                t("settings.identity.title"),
                t("settings.identity.description"),
                s.identityDisplay,
                labels("settings.identity")(fmt.IDENTITY_DISPLAYS),
                (value) => void state.setShared({ identityDisplay: value }),
            ),
            selectRow(
                "opencode-limits-go-account",
                t("settings.account.title"),
                t("settings.account.description"),
                s.activeAccount || "",
                [
                    { value: "", label: t("settings.account.auto") },
                    ...state.accounts().map((/** @type {any} */ acc) => ({
                        value: String(acc.id || ""),
                        label: fmt.accountLabel(acc, s, t, l),
                    })),
                ],
                (value) => void state.setActiveAccount(value),
            ),
            switchRow(
                "opencode-limits-go-dialogpace",
                t("settings.dialogPace.title"),
                t("settings.dialogPace.description"),
                p.dialogPace,
                (checked) => state.updateGuiPrefs({ dialogPace: checked }),
            ),
            switchRow(
                "opencode-limits-go-dialogbudget",
                t("settings.dialogBudget.title"),
                t("settings.dialogBudget.description"),
                p.dialogBudget,
                (checked) => state.updateGuiPrefs({ dialogBudget: checked }),
            ),
            switchRow(
                "opencode-limits-go-sparkline",
                t("settings.dialogSparkline.title"),
                t("settings.dialogSparkline.description"),
                p.dialogSparkline,
                (checked) => state.updateGuiPrefs({ dialogSparkline: checked }),
            ),
            switchRow(
                "opencode-limits-go-zenstats",
                t("settings.zenStats.title"),
                t("settings.zenStats.description"),
                p.showZenStats,
                (checked) => state.updateGuiPrefs({ showZenStats: checked }),
            ),
            switchRow(
                "opencode-limits-go-dialogsource",
                t("settings.dialogSource.title"),
                t("settings.dialogSource.description"),
                p.dialogSource,
                (checked) => state.updateGuiPrefs({ dialogSource: checked }),
            ),
        ]

        const notificationRows = [
            switchRow(
                "opencode-limits-go-alerts",
                t("settings.alerts.title"),
                t("settings.alerts.description"),
                s.alerts,
                (checked) => void state.setShared({ alerts: checked }),
            ),
            switchRow(
                "opencode-limits-go-systemnotify",
                t("settings.systemNotify.title"),
                t("settings.systemNotify.description"),
                s.systemNotifications,
                (checked) => void state.setShared({ systemNotifications: checked }),
            ),
            switchRow(
                "opencode-limits-go-alertthreshold",
                t("settings.alertThreshold.title"),
                t("settings.alertThreshold.description"),
                s.alertThreshold !== false,
                (checked) => void state.setShared({ alertThreshold: checked }),
            ),
            switchRow(
                "opencode-limits-go-alertreset",
                t("settings.alertReset.title"),
                t("settings.alertReset.description"),
                s.alertReset !== false,
                (checked) => void state.setShared({ alertReset: checked }),
            ),
            switchRow(
                "opencode-limits-go-alerttight",
                t("settings.alertTight.title"),
                t("settings.alertTight.description"),
                s.alertTight !== false,
                (checked) => void state.setShared({ alertTight: checked }),
            ),
            switchRow(
                "opencode-limits-go-alertspike",
                t("settings.alertSpike.title"),
                t("settings.alertSpike.description"),
                s.alertSpike !== false,
                (checked) => void state.setShared({ alertSpike: checked }),
            ),
            switchRow(
                "opencode-limits-go-alertbudget",
                t("settings.alertBudget.title"),
                t("settings.alertBudget.description"),
                s.alertBudget !== false,
                (checked) => void state.setShared({ alertBudget: checked }),
            ),
            selectRow(
                "opencode-limits-go-threshold-rolling",
                t("settings.thresholdRolling.title"),
                t("settings.thresholdRolling.description"),
                String(s.warnRolling),
                labels("settings.threshold")(["50", "70", "80", "90", "0"]),
                (value) => void state.setShared({ warnRolling: Number(value) }),
            ),
            selectRow(
                "opencode-limits-go-threshold-weekly",
                t("settings.thresholdWeekly.title"),
                t("settings.thresholdWeekly.description"),
                String(s.warnWeekly),
                labels("settings.threshold")(["50", "70", "80", "90", "0"]),
                (value) => void state.setShared({ warnWeekly: Number(value) }),
            ),
            selectRow(
                "opencode-limits-go-threshold-monthly",
                t("settings.thresholdMonthly.title"),
                t("settings.thresholdMonthly.description"),
                String(s.warnMonthly),
                labels("settings.threshold")(["50", "70", "80", "90", "0"]),
                (value) => void state.setShared({ warnMonthly: Number(value) }),
            ),
            selectRow(
                "opencode-limits-go-burnspike",
                t("settings.burnSpike.title"),
                t("settings.burnSpike.description"),
                String(s.burnSpikePct),
                labels("settings.burnSpike")(["0", "15", "20", "30"]),
                (value) => void state.setShared({ burnSpikePct: Number(value) }),
            ),
            switchRow(
                "opencode-limits-go-quiet",
                t("settings.quiet.title"),
                t("settings.quiet.description"),
                s.quietEnabled === true,
                (checked) => void state.setShared({ quietEnabled: checked }),
            ),
            selectRow(
                "opencode-limits-go-quietstart",
                t("settings.quietStart.title"),
                "",
                String(s.quietStart),
                hourOptions,
                (value) => void state.setShared({ quietStart: Number(value) }),
            ),
            selectRow(
                "opencode-limits-go-quietend",
                t("settings.quietEnd.title"),
                "",
                String(s.quietEnd),
                hourOptions,
                (value) => void state.setShared({ quietEnd: Number(value) }),
            ),
        ]

        const behaviorRows = [
            switchRow(
                "opencode-limits-go-modelpicker",
                t("settings.modelPicker.title"),
                t("settings.modelPicker.description"),
                p.showModelPicker !== false,
                (checked) => state.updateGuiPrefs({ showModelPicker: checked }),
            ),
            selectRow(
                "opencode-limits-go-lang",
                t("settings.lang.title"),
                t("settings.lang.description"),
                s.langOverride,
                labels("settings.lang")(fmt.LANG_OVERRIDES),
                (value) => void state.setShared({ langOverride: value }),
            ),
            selectRow(
                "opencode-limits-go-poll",
                t("settings.poll.title"),
                t("settings.poll.description"),
                String(p.pollSeconds),
                labels("settings.poll")(["30", "90", "300"]),
                (value) => state.updateGuiPrefs({ pollSeconds: Number(value) }),
            ),
            row(
                "opencode-limits-go-diagnostics",
                t("settings.diagnostics.title"),
                t("settings.diagnostics.description"),
                ui.button({
                    key: "copy",
                    text: t("settings.diagnostics.copy"),
                    icon: "copy",
                    variant: "neutral",
                    size: "small",
                    onPress: () => void state.copyDiagnostics(),
                }),
            ),
        ]

        const updateRows = [
            managedByDev
                ? row(
                      "opencode-limits-go-autoupdate",
                      t("settings.autoUpdate.title"),
                      t("settings.autoUpdate.dev"),
                      ui.text("git", { key: "managed", size: 11, color: "text-weak" }),
                  )
                : switchRow(
                      "opencode-limits-go-autoupdate",
                      t("settings.autoUpdate.title"),
                      t("settings.autoUpdate.description"),
                      s.autoUpdate === true,
                      (checked) => void state.setAutoUpdate(checked),
                  ),
            row(
                "opencode-limits-go-version",
                t("settings.version.title"),
                fmt.updateDescription(info, t),
                info && info.updateAvailable && !info.restartRequired && !managedByDev
                    ? ui.button({
                          key: "install",
                          text: t("settings.update.install"),
                          icon: "download",
                          variant: "contrast",
                          size: "small",
                          loading: state.updateBusy(),
                          onPress: () => void state.installUpdate(),
                      })
                    : ui.button({
                          key: "check",
                          text: t("settings.update.check"),
                          icon: "refresh",
                          variant: "neutral",
                          size: "small",
                          loading: state.updateBusy(),
                          onPress: () => void state.checkUpdates(true),
                      }),
            ),
        ]

        return ui.col({ key: "settings-page", w: "full", gap: 12 }, [
            ui.settingsList({ key: "strip", title: t("settings.section.strip") }, stripRows),
            ui.settingsList({ key: "dialog", title: t("settings.section.dialog") }, dialogRows),
            ui.settingsList({ key: "notifications", title: t("settings.section.notifications") }, notificationRows),
            ui.settingsList({ key: "behavior", title: t("settings.section.behavior") }, behaviorRows),
            ui.settingsList({ key: "updates", title: t("settings.section.updates") }, updateRows),
        ])
    }

    /**
     * @param {View} view
     */
    function renderSettingsActions(view) {
        return view.Memo("opencode-limits-go-settings-actions", `${state.version()}:${state.lang()}`, () =>
            ui.row({ key: "actions", gap: 8, align: "center" }, [
                ui.button({
                    key: "reset",
                    text: state.t("settings.reset"),
                    variant: "ghost-muted",
                    onPress: () => void state.resetSettings(),
                }),
                ui.button({
                    key: "console",
                    text: state.t("limits.console"),
                    icon: "square-arrow-top-right",
                    variant: "ghost",
                    onPress: () => state.openConsole(),
                }),
                ui.button({
                    key: "refresh",
                    text: state.t("limits.refresh"),
                    icon: "refresh",
                    variant: "neutral",
                    loading: state.refreshing(),
                    onPress: () => void state.refresh(true),
                }),
            ]),
        )
    }

    return {
        renderStripSlot,
        composerPillView,
        renderComposerMenu,
        renderPluginSetting,
        renderLimitsDialog,
        renderAnalyticsPanel,
        renderSettingsPage,
        renderSettingsActions,
        buildStrip,
    }
}

module.exports = { createViews, PREVIEW_CARD }
