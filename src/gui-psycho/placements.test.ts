import { test } from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const { mergeGuiPrefs } = require("../../gui/state.js") as {
  mergeGuiPrefs: (raw: unknown) => Record<string, any> & { placements: string[] }
}
const { findHostPluginTarget } = require("../../gui/format.js") as {
  findHostPluginTarget: (list: unknown) => string
}

test("GUI placement prefs accept combinations and migrate legacy single values", () => {
  assert.deepEqual(mergeGuiPrefs({}).placements, ["bottom"])
  assert.deepEqual(mergeGuiPrefs({ placement: "both" }).placements, ["bottom", "top"])
  assert.deepEqual(mergeGuiPrefs({ placement: "hidden" }).placements, [])
  assert.deepEqual(mergeGuiPrefs({ placement: "titlebar" }).placements, ["titlebar"])
  assert.deepEqual(mergeGuiPrefs({ placements: ["titlebar", "bottom", "titlebar", "nope"] }).placements, ["titlebar", "bottom"])
  assert.deepEqual(mergeGuiPrefs({ placements: [] }).placements, [])
  const defaults = mergeGuiPrefs({})
  assert.equal(defaults.titlebarCompact, "full")
  assert.equal(defaults.dialogBudget, true)
  assert.equal(defaults.showModelPicker, true)
})

test("host plugin target is resolved only for package-sourced installs", () => {
  assert.equal(
    findHostPluginTarget([
      { id: "other", source: "package", target: "other" },
      { id: "opencode-limits-go", source: "package", target: "opencode-limits-go@latest" },
    ]),
    "opencode-limits-go@latest",
  )
  assert.equal(findHostPluginTarget([{ id: "opencode-limits-go", source: "local" }]), "")
  assert.equal(findHostPluginTarget(null), "")
})
