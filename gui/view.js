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
     * @param {{ card: any, variant: "bottom" | "top", preview?: boolean, active?: boolean, compact?: boolean }} opts
     * @returns {UiNode | null}
     */
    function buildStrip(opts) {
        const { card, variant, preview, active, compact } = opts
        const p = state.guiPrefs()
        const s = state.sharedPrefs()
        const l = state.lang()
        const t = state.t
        if (!preview) {
            if (state.isAutoHidden()) return null
            const placement = p.placement
            if (variant === "bottom" && placement !== "bottom" && placement !== "both") return null
            if (variant === "top" && placement !== "top" && placement !== "both") return null
            if (variant === "top" && active === false) return null
        }
        const palette = fmt.resolvePalette(p.palette)
        const warnAt = Number(s.warnThreshold) || 0
        const showRemaining = s.showRemaining === true
        const metrics =
            /** @type {Record<string, { fontSize: number, gap: number, barWidth: number, barHeight: number }>} */ (
                fmt.DENSITY_METRICS
            )[String(p.density)] || fmt.DENSITY_METRICS.normal
        const now = Date.now()
        const showBars = p.showBars === true && !(variant === "top" && compact === true)
        const showPct = p.showPercent === true || p.showBars !== true || (variant === "top" && compact === true)
        const rows = card && card.ok ? core.selectStripRows(card.rows, state.visibleWindows(), p.stripMode) : []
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
                            used: row.used,
                            width: metrics.barWidth,
                            height: metrics.barHeight,
                            palette,
                            warnAt,
                            elapsedRatio: p.showElapsedTick ? core.windowElapsedRatio(row, now) : null,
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
                const hint = resetHint(row, now, p.stripReset, warnAt, preview === true, l)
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
                gap: variant === "top" ? 6 : metrics.gap,
                px: variant === "top" ? 8 : 10,
                py: variant === "top" ? 4 : 3,
                radius: 6,
                border: variant === "top" ? "border-base" : undefined,
                fill: variant === "top" ? "surface-1" : undefined,
                hover: preview ? undefined : "surface-hover",
                onPress: preview ? undefined : () => void state.showLimits(true),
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
     * @param {"bottom" | "top"} kind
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

    function titlebarView() {
        const p = state.guiPrefs()
        if (p.placement !== "titlebar" || state.isAutoHidden()) return null
        const card = state.card()
        const l = state.lang()
        const t = state.t
        const s = state.sharedPrefs()
        const rem = s.showRemaining === true
        const rows = card && card.ok ? core.selectStripRows(card.rows, state.visibleWindows(), p.stripMode) : []
        const label =
            card && card.ok
                ? rows
                      .map((/** @type {any} */ r) => {
                          const pct = core.displayPercent(r.used, rem)
                          return p.showLabels ? `${core.windowLabel(r, l)} ${pct}%` : `${pct}%`
                      })
                      .join(" · ")
                : `${t("command.limits")}: ${state.ready() ? core.shortErrorLabel(core.cardErrorText(card, l), l) : "…"}`
        const title =
            card && card.ok
                ? `${t("command.limits")}: ${core.cardText(card, l)}`
                : `${t("command.limits")}: ${core.cardErrorText(card, l) || label}`
        return { label: label || t("command.limits"), title, icon: "status" }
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
                        used: row.used,
                        width: 72,
                        height: 6,
                        palette,
                        warnAt,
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
                                    series: [{ values, color: fmt.tone(data.max, palette, warnAt) }],
                                    h: 26,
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
        const managed = !!(info && (info.managedByPackageManager || info.managedByDev))

        const preview = buildStrip({
            card: PREVIEW_CARD,
            variant: p.placement === "top" ? "top" : "bottom",
            preview: true,
        })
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

        const stripRows = [
            row(
                "opencode-limits-go-preview",
                t("settings.preview.label"),
                t(`settings.placement.${fmt.PLACEMENTS.includes(p.placement) ? p.placement : "bottom"}`),
                ui.row({ key: "preview", w: "full", justify: "end", align: "center", py: 4 }, preview ? [preview] : []),
            ),
            row(
                "opencode-limits-go-presets",
                t("settings.presets.title"),
                undefined,
                ui.row({ key: "presets", gap: 4, wrap: true, justify: "end" }, presetButtons),
            ),
            selectRow(
                "opencode-limits-go-placement",
                t("settings.placement.title"),
                t("settings.placement.description"),
                p.placement,
                labels("settings.placement")(fmt.PLACEMENTS),
                (value) => state.updateGuiPrefs({ placement: value }),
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
            switchRow(
                "opencode-limits-go-dialogpace",
                t("settings.dialogPace.title"),
                t("settings.dialogPace.description"),
                p.dialogPace,
                (checked) => state.updateGuiPrefs({ dialogPace: checked }),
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
            selectRow(
                "opencode-limits-go-threshold",
                t("settings.threshold.title"),
                t("settings.threshold.description"),
                String(s.warnThreshold),
                labels("settings.threshold")(["50", "70", "80", "90", "0"]),
                (value) => void state.setShared({ warnThreshold: Number(value) }),
            ),
            selectRow(
                "opencode-limits-go-burnspike",
                t("settings.burnSpike.title"),
                t("settings.burnSpike.description"),
                String(s.burnSpikePct),
                labels("settings.burnSpike")(["0", "15", "20", "30"]),
                (value) => void state.setShared({ burnSpikePct: Number(value) }),
            ),
        ]

        const behaviorRows = [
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
            managed
                ? row(
                      "opencode-limits-go-autoupdate",
                      t("settings.autoUpdate.title"),
                      info.managedByDev ? t("settings.autoUpdate.dev") : t("settings.autoUpdate.managed"),
                      ui.text(info.managedByDev ? "git" : "CLI", { key: "managed", size: 11, color: "text-weak" }),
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
                info && info.updateAvailable && !info.restartRequired && !managed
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
        renderLimitsDialog,
        renderSettingsPage,
        renderSettingsActions,
        titlebarView,
        buildStrip,
    }
}

module.exports = { createViews, PREVIEW_CARD }
