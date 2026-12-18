import { estimateWindowPace } from "./pace.ts"
import {
  type LimitRow,
  type UsageSnapshot,
  type WindowKey,
  WINDOW_BY_KEY,
  WINDOW_DURATION_MS,
  rowWindowKey,
} from "./types.ts"

const HOUR_MS = 3_600_000
const DAY_MS = 86_400_000

export type BudgetStatus = "ok" | "tight" | "over" | "exhausted"

export type WindowBudget = {
  key: WindowKey
  label: string
  unit: "hour" | "day"
  remainingMs: number
  remainingPct: number
  allowedPerUnit: number
  currentPerUnit: number | null
  projectedPct: number
  overByPct: number
  status: BudgetStatus
}

/** How much of a window can be spent per hour/day to last until reset, vs current pace. */
export function windowBudget(
  row: LimitRow,
  now = Date.now(),
  history?: readonly UsageSnapshot[],
): WindowBudget | null {
  const key = rowWindowKey(row)
  const resetsAtMs = row.resetsAtMs ?? 0
  if (!key || resetsAtMs <= now) return null
  const remainingMs = resetsAtMs - now
  const label = WINDOW_BY_KEY.get(key)?.label ?? row.label
  const unit = key === "rolling" ? "hour" : "day"
  const unitMs = unit === "hour" ? HOUR_MS : DAY_MS
  const exhausted = row.used >= 100 || row.status === "limited"
  const remainingPct = exhausted ? 0 : Math.max(0, 100 - Math.min(100, row.used))
  const unitsLeft = Math.max(remainingMs / unitMs, 1 / 60)
  const allowedPerUnit = exhausted ? 0 : remainingPct / unitsLeft
  const pace = estimateWindowPace(row, now, history)
  const projectedPct = exhausted ? Math.max(100, row.used) : pace ? pace.projectedPct : Math.round(row.used)
  const currentPerUnit =
    !exhausted && pace && pace.elapsedRatio >= 0.01
      ? Math.round(((pace.projectedPct * unitMs) / WINDOW_DURATION_MS[key]) * 10) / 10
      : null
  const overByPct =
    currentPerUnit !== null && allowedPerUnit > 0.05
      ? Math.max(0, Math.round((currentPerUnit / allowedPerUnit - 1) * 100))
      : 0
  const status: BudgetStatus = exhausted
    ? "exhausted"
    : currentPerUnit !== null && (projectedPct > 100 || overByPct > 5)
      ? "over"
      : currentPerUnit !== null && (projectedPct >= 90 || overByPct > 0)
        ? "tight"
        : "ok"
  return {
    key,
    label,
    unit,
    remainingMs,
    remainingPct,
    allowedPerUnit,
    currentPerUnit,
    projectedPct,
    overByPct,
    status,
  }
}
