import type { UsageSnapshot, WindowKey } from "./types.ts"

const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000

export type UsageResetEvent = {
  at: number
  key: WindowKey
}

export type HistoryDay = {
  at: number
  rolling: number
  weekly: number
  monthly: number
  resetKeys: WindowKey[]
}

export type UsageHeatmap = {
  /** Monday-first weekday rows, 24 local-hour columns; values are summed rolling deltas in %. */
  cells: number[][]
  max: number
  total: number
}

export type WeekSummary = {
  days: number
  peakRolling: number
  peakWeekly: number
  peakMonthly: number
  resets: number
}

const WINDOW_KEYS: readonly WindowKey[] = ["rolling", "weekly", "monthly"]

function sortedSnapshots(snapshots: readonly UsageSnapshot[]): UsageSnapshot[] {
  return snapshots
    .filter((s) => s && typeof s.at === "number" && Number.isFinite(s.at))
    .slice()
    .sort((a, b) => a.at - b.at)
}

export function detectUsageResets(snapshots: readonly UsageSnapshot[]): UsageResetEvent[] {
  const sorted = sortedSnapshots(snapshots)
  const events: UsageResetEvent[] = []
  const lastReset = new Map<WindowKey, number>()
  const lastUsed = new Map<WindowKey, number>()
  for (const snap of sorted) {
    for (const key of WINDOW_KEYS) {
      const value = snap[key]
      const resetAt = snap.resets?.[key]
      let resetHere = false
      if (typeof resetAt === "number" && Number.isFinite(resetAt)) {
        const prevReset = lastReset.get(key)
        if (prevReset !== undefined && prevReset !== resetAt) resetHere = true
        lastReset.set(key, resetAt)
      }
      if (!resetHere && typeof value === "number" && Number.isFinite(value)) {
        const prevUsed = lastUsed.get(key)
        if (prevUsed !== undefined && prevUsed - value >= 15) resetHere = true
      }
      if (resetHere) events.push({ at: snap.at, key })
      if (typeof value === "number" && Number.isFinite(value)) lastUsed.set(key, value)
    }
  }
  return events.sort((a, b) => a.at - b.at)
}

export function buildDailyHistory(
  snapshots: readonly UsageSnapshot[],
  days = 14,
  now = Date.now(),
): HistoryDay[] {
  const count = Math.min(40, Math.max(1, Math.trunc(days)))
  const sorted = sortedSnapshots(snapshots)
  const resets = detectUsageResets(sorted)
  const today = new Date(now)
  const out: HistoryDay[] = []
  for (let i = count - 1; i >= 0; i--) {
    const startDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i)
    const endDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i + 1)
    const start = startDate.getTime()
    const end = endDate.getTime()
    const day: HistoryDay = { at: start, rolling: 0, weekly: 0, monthly: 0, resetKeys: [] }
    for (const snap of sorted) {
      if (snap.at < start || snap.at >= end) continue
      for (const key of WINDOW_KEYS) {
        const value = snap[key]
        if (typeof value === "number" && Number.isFinite(value) && value > day[key]) day[key] = value
      }
    }
    for (const event of resets) {
      if (event.at >= start && event.at < end && !day.resetKeys.includes(event.key)) day.resetKeys.push(event.key)
    }
    out.push(day)
  }
  return out
}

export function summarizeHistoryWeek(
  snapshots: readonly UsageSnapshot[],
  now = Date.now(),
): WeekSummary {
  const days = buildDailyHistory(snapshots, 7, now)
  const resets = detectUsageResets(snapshots).filter((event) => event.at >= now - 7 * DAY_MS && event.at <= now)
  return {
    days: days.length,
    peakRolling: days.reduce((max, day) => Math.max(max, day.rolling), 0),
    peakWeekly: days.reduce((max, day) => Math.max(max, day.weekly), 0),
    peakMonthly: days.reduce((max, day) => Math.max(max, day.monthly), 0),
    resets: resets.length,
  }
}

export function buildUsageHeatmap(
  snapshots: readonly UsageSnapshot[],
  now = Date.now(),
  days = 28,
): UsageHeatmap {
  const span = Math.min(40, Math.max(1, Math.trunc(days)))
  const cutoff = now - span * DAY_MS
  const sorted = sortedSnapshots(snapshots).filter((s) => s.at >= cutoff && s.at <= now)
  const cells = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0))
  let max = 0
  let total = 0
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1]
    const curr = sorted[i]
    if (curr.at - prev.at > 24 * HOUR_MS) continue
    if (typeof prev.rolling !== "number" || typeof curr.rolling !== "number") continue
    const prevReset = prev.resets?.rolling
    const currReset = curr.resets?.rolling
    if (typeof prevReset === "number" && typeof currReset === "number" && prevReset !== currReset) continue
    const delta = curr.rolling - prev.rolling
    if (delta <= 0 || delta > 60) continue
    const date = new Date(curr.at)
    const row = (date.getDay() + 6) % 7
    const hour = date.getHours()
    cells[row][hour] += delta
    if (cells[row][hour] > max) max = cells[row][hour]
    total += delta
  }
  return { cells, max, total }
}
