import { DEFAULT_PATTERN, type Show } from './types'

export type TimelineShow = Pick<Show, 'rehearsal_start' | 'rehearsal_weeks' | 'tech_weeks' | 'run_weeks' | 'first_perf'> &
  Partial<Pick<Show, 'timeline_anchor' | 'closing' | 'perf_pattern'>>

export interface Timeline {
  start: string | null
  techStart: string | null
  runStart: string | null
  firstPerf: string | null
  /** Last performance. */
  closing: string | null
  /** Last day of the final block. */
  end: string | null
  rehearsalWeeks: number
  techWeeks: number
  runWeeks: number
  /** Weeks paid at running (weekly) rates: tech/previews + run. */
  runningWeeks: number
  totalWeeks: number
}

export function addDays(iso: string, days: number): string {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + Math.round(days))
  return d.toISOString().slice(0, 10)
}

export function daysBetween(a: string, b: string): number {
  return Math.round((new Date(b + 'T00:00:00Z').getTime() - new Date(a + 'T00:00:00Z').getTime()) / 86400000)
}

const weekday = (iso: string) => new Date(iso + 'T00:00:00Z').getUTCDay()

/** Days in a number of weeks. Half a week is 3 days: a Monday start puts the next block on Thursday. */
export const weekDays = (weeks: number) => Math.floor(weeks * 7 + 1e-9)

export function timeline(s: TimelineShow): Timeline {
  const rehearsalWeeks = Number(s.rehearsal_weeks) || 0
  const techWeeks = Number(s.tech_weeks) || 0
  const runWeeks = Number(s.run_weeks) || 0
  const totalWeeks = rehearsalWeeks + techWeeks + runWeeks
  const fromClosing = s.timeline_anchor === 'closing' && !!s.closing

  let start = s.rehearsal_start
  if (fromClosing) {
    // The final week ends on the Sunday on or after the closing date; count back from there.
    const end = addDays(s.closing!, (7 - weekday(s.closing!)) % 7)
    start = addDays(end, -weekDays(totalWeeks) + 1)
  }
  const techStart = start ? addDays(start, weekDays(rehearsalWeeks)) : null
  const runStart = start ? addDays(start, weekDays(rehearsalWeeks + techWeeks)) : null
  const end = start && totalWeeks > 0 ? addDays(start, weekDays(totalWeeks) - 1) : null
  // Tech takes the first half of its block; previews start midway (Thursday of a Monday week).
  const techDays = techStart && runStart ? daysBetween(techStart, runStart) : 0
  const pattern = s.perf_pattern ?? DEFAULT_PATTERN
  const showDays = new Set([...pattern.eve, ...pattern.mat])
  let firstPerf = s.first_perf ?? (techStart ? (techDays > 0 ? addDays(techStart, Math.floor(techDays / 2)) : runStart) : null)
  if (!s.first_perf && firstPerf && showDays.size) {
    // Move forward to the first day that actually has a performance.
    for (let i = 0; i < 7 && !showDays.has(weekday(firstPerf)); i++) firstPerf = addDays(firstPerf, 1)
  }

  let closing = end
  if (fromClosing) closing = s.closing!
  else if (end && showDays.size) {
    // The last day in the final block with a performance in the weekly pattern.
    for (let i = 0; i < 7; i++) {
      const d = addDays(end, -i)
      if (firstPerf && d < firstPerf) break
      if (showDays.has(weekday(d))) {
        closing = d
        break
      }
    }
  }
  return { start, techStart, runStart, firstPerf, closing, end, rehearsalWeeks, techWeeks, runWeeks, runningWeeks: techWeeks + runWeeks, totalWeeks }
}

/** 3.5 → "3½" */
export const fmtWeeks = (w: number) => {
  const whole = Math.floor(w)
  const half = Math.abs(w - whole - 0.5) < 1e-9
  return half ? `${whole || ''}½` : String(Math.round(w * 100) / 100)
}
