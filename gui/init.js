"use strict"

const plugin = require("@opencode/plugin")
const ui = require("@opencode/ui")
const fmt = require("./format.js")
const { createAppState } = require("./state.js")
const { createViews } = require("./view.js")

module.exports = plugin.defineWindow((ctx) => {
    const state = createAppState(ctx)
    const views = createViews({ ui, state })

    ctx.AddCommand({
        id: "limits",
        title: state.t("command.limits"),
        group: "OpenCode Go",
        bind: "mod+shift+l",
        slash: { name: "limits" },
        run: () => {
            void state.showLimits(true)
        },
    })

    ctx.AddCommand({
        id: "analytics",
        title: state.t("command.analytics"),
        group: "OpenCode Go",
        slash: { name: "limits-analytics" },
        run: () => state.openAnalyticsPanel(),
    })

    ctx.AddCommand({
        id: "settings",
        title: state.t("command.settings"),
        group: "OpenCode Go",
        slash: { name: "limits-settings" },
        run: () => state.openSettings(),
    })

    ctx.AddDialog({
        id: "limits",
        size: "normal",
        render: (view) => views.renderLimitsDialog(view),
    })

    ctx.AddSettingsPage({
        id: "opencode-limits-go",
        title: state.t("settings.title"),
        description: state.t("settings.description"),
        icon: "sliders",
        entries: fmt.settingsEntries(state.t),
        render: (view, props) => views.renderSettingsPage(view, props),
        renderActions: (view) => views.renderSettingsActions(view),
    })

    ctx.AddPanel({
        id: "analytics",
        title: state.t("analytics.title"),
        description: state.t("analytics.description"),
        icon: "status",
        order: 50,
        width: 360,
        tabTitle: () => state.t("analytics.title"),
        mobile: {
            title: state.t("analytics.title"),
            order: 50,
            kind: "drawer",
            icon: "status",
        },
        onFocus: () => state.openAnalytics(),
        render: (view, props) => views.renderAnalyticsPanel(view, props),
    })

    ctx.AddSlot({
        id: "strip-bottom",
        at: "window.bottom",
        order: 10,
        render: (view, props) => views.renderStripSlot(view, "bottom", props),
    })

    ctx.AddSlot({
        id: "strip-top",
        at: "session.header",
        order: 20,
        render: (view, props) => views.renderStripSlot(view, "top", props),
    })

    ctx.AddSlot({
        id: "strip-titlebar",
        at: "titlebar.end",
        order: 30,
        render: (view, props) => views.renderStripSlot(view, "titlebar", props),
    })

    ctx.AddComposerPill({
        id: "limits",
        order: 10,
        show: () => views.composerPillView(),
        renderMenu: (view, props) => views.renderComposerMenu(view, props),
    })

    ctx.AddSetting({
        id: "opencode-limits-go",
        title: state.t("settings.title"),
        description: state.t("setting.plugins.description"),
        keywords: "opencode go limits quota usage open analytics",
        render: (view) => views.renderPluginSetting(view),
    })

    const models = ctx.GetService("Models")
    function syncModelPicker() {
        if (state.guiPrefs().showModelPicker === false) {
            models.SetGoUsage(undefined)
            models.SetBadges([])
            return
        }
        const card = state.card()
        const usage = card && card.ok ? fmt.modelPickerUsage(card) : null
        models.SetGoUsage(usage || undefined)
        if (!usage) {
            models.SetBadges([])
            return
        }
        const badge = fmt.modelPickerBadge(card, state.sharedPrefs(), state.lang(), Date.now())
        if (!badge) {
            models.SetBadges([])
            return
        }
        const catalog = models.List()
        models.SetBadges(
            catalog
                .filter((model) => model.providerId === "opencode-go")
                .map((model) => ({
                    providerId: model.providerId,
                    modelId: model.modelId,
                    label: badge.label,
                    critical: badge.critical,
                })),
        )
    }
    state.signal.Connect(syncModelPicker)
    models.Changed.Connect(syncModelPicker)
    syncModelPicker()
})
