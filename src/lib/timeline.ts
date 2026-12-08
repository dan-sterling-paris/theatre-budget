import type { Show } from './types'

export type TimelineShow = Pick<Show, 'rehearsal_start' | 'rehearsal_weeks' | 'tech_weeks' | 'run_weeks' | 'first_perf'>

export interface Timeline {
  start: string | null
  techStart: string | null
  runStart: string | null
  firstPerf: string | null
  closing: string | null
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

export function timeline(s: TimelineShow): Timeline {
  const rehearsalWeeks = Number(s.rehearsal_weeks) || 0
  const techWeeks = Number(s.tech_weeks) || 0
  const runWeeks = Number(s.run_weeks) || 0
  const totalWeeks = rehearsalWeeks + techWeeks + runWeeks
  const start = s.rehearsal_start
  const techStart = start ? addDays(start, rehearsalWeeks * 7) : null
  const runStart = start ? addDays(start, (rehearsalWeeks + techWeeks) * 7) : null
  // Tech usually takes the first half of the week; previews start on day 4.
  const firstPerf = s.first_perf ?? (techStart ? (techWeeks > 0 ? addDays(techStart, 3) : runStart) : null)
  const closing = start && totalWeeks > 0 ? addDays(start, totalWeeks * 7 - 1) : null
  return { start, techStart, runStart, firstPerf, closing, rehearsalWeeks, techWeeks, runWeeks, runningWeeks: techWeeks + runWeeks, totalWeeks }
}
