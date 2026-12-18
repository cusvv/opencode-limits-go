"use strict"

const plugin = require("@opencode/plugin")
/** @type {any} */
const core = require("./core.js")

module.exports = plugin.defineApp((ctx) => {
    const app = ctx.GetService("App")
    const store = ctx.GetService("Store")
    const action = store.Value("menuAction", { id: "", at: 0 })

    /** @param {string} key */
    function t(key) {
        const lang = core.normalizeLocale(app.Locale())
        const dict = core.GUI_I18N
        return (dict[lang] && dict[lang][key]) || dict.en[key] || key
    }

    /** @param {string} id */
    function send(id) {
        action.Set({ id, at: Date.now() })
    }

    ctx.AddMenubarItem({
        menu: "view",
        id: "limits",
        label: t("command.limits"),
        order: 100,
        run: () => send("limits"),
    })
    ctx.AddMenubarItem({
        menu: "view",
        id: "analytics",
        label: t("command.analytics"),
        order: 101,
        run: () => send("analytics"),
    })
    ctx.AddMenubarItem({
        menu: "view",
        id: "settings",
        label: t("command.settings"),
        order: 102,
        run: () => send("settings"),
    })
    ctx.AddMenubarItem({
        menu: "view",
        id: "check-updates",
        label: t("menubar.checkUpdates"),
        order: 103,
        run: () => send("updates"),
    })
    ctx.AddMenubarItem({
        menu: "view",
        id: "copy-diagnostics",
        label: t("menubar.copyDiagnostics"),
        order: 104,
        run: () => send("diagnostics"),
    })
})
