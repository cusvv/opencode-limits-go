import { test } from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const { mergeGuiPrefs } = require("../../gui/state.js") as {
  mergeGuiPrefs: (raw: unknown) => Record<string, any> & { placements: string[] }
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
