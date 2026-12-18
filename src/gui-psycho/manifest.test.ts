import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import path from "node:path"

const root = path.resolve(import.meta.dirname, "../..")

test("desktop GUI Psychoscript manifest matches package metadata", async () => {
  const pkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8")) as {
    version: string
    exports: Record<string, string>
    files: string[]
  }
  const toml = await readFile(path.join(root, "gui", "plugin.toml"), "utf8")
  assert.equal(/^version = "([^"]+)"/m.exec(toml)?.[1], pkg.version)
  assert.equal(pkg.exports["./gui-experimental"], "./gui/plugin.toml")
  assert.ok(pkg.files.includes("gui"))
  assert.match(toml, /^id = "opencode-limits-go"$/m)
  assert.match(toml, /^contract = "1\.22"$/m)
  assert.match(toml, /^entry = "init\.js"$/m)
  assert.match(toml, /^app = "app\.js"$/m)
  assert.match(toml, /^capabilities = \["server-rpc", "workspace-write"\]$/m)
  assert.match(toml, /^name = "prefs"$/m)
  assert.match(toml, /^name = "alerts"$/m)
  for (const file of ["init.js", "app.js", "state.js", "view.js", "format.js", "core.js", "package.json", "icons/bolt.svg"]) {
    await assert.doesNotReject(readFile(path.join(root, "gui", file)))
  }
  const guiPkg = JSON.parse(await readFile(path.join(root, "gui", "package.json"), "utf8")) as { type?: string }
  assert.equal(guiPkg.type, "commonjs")
})
