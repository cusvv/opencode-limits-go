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
})
