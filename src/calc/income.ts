import { pct, rnd } from '../lib/money'
import { addDays, daysBetween, timeline, type TimelineShow } from '../lib/timeline'
import type { IncomeLine, PerfPattern, Performance, Royalty, Show } from '../lib/types'

export const TICKET_VAT_RATE = 20

export type IncomeShow = TimelineShow &
  Pick<
    Show,
    | 'capacity' | 'avg_ticket_pence' | 'sold_pct' | 'ticket_vat' | 'booking_fee_pct' | 'perf_pattern'
    | 'deal_type' | 'venue_pct' | 'venue_min_pence' | 'producer_guarantee_pence' | 'guarantee_fee_pence'
    | 'guarantee_per' | 'coprod_share_pct'
  >

export type RoyaltyInput = Pick<Royalty, 'name' | 'pct' | 'base'>

// ---------- performances ----------

export interface PlannedPerf { perf_date: string; kind: 'eve' | 'mat' }

/** Every performance from the first performance to closing, following the weekly pattern. */
export function generatePerformances(pattern: PerfPattern, firstPerf: string | null, closing: string | null): PlannedPerf[] {
  if (!firstPerf || !closing) return []
  const out: PlannedPerf[] = []
  const n = daysBetween(firstPerf, closing)
  for (let i = 0; i <= n && i < 2000; i++) {
    const date = addDays(firstPerf, i)
    const dow = new Date(date + 'T00:00:00Z').getUTCDay()
    if (pattern.mat.includes(dow)) out.push({ perf_date: date, kind: 'mat' })
    if (pattern.eve.includes(dow)) out.push({ perf_date: date, kind: 'eve' })
  }
  return out
}

export const perfsPerWeek = (p: PerfPattern) => p.eve.length + p.mat.length

// ---------- one week of box office ----------

export interface Week {
  perfs: number
  gross: number
  nbor: number
  venue: number
  charges: number
  /** What reaches the producer from the box office (or the guarantee). */
  producer: number
  royalties: number
  running: number
  profit: number
}

/**
 * The weekly recoupment maths, from the producer's side:
 * gross → NBOR (less ticket VAT) → venue share / box office charges → producer's share,
 * less royalties and weekly running costs.
 */
export function weekFromGross(gross: number, perfs: number, show: IncomeShow, royalties: RoyaltyInput[], weeklyRunning: number, runWeeks: number): Week {
  const nbor = show.ticket_vat ? rnd(gross / (1 + TICKET_VAT_RATE / 100)) : gross
  const charges = pct(nbor, show.booking_fee_pct)
  let venue = 0
  let producer: number
  switch (show.deal_type) {
    case 'split':
      venue = Math.max(pct(nbor, show.venue_pct), Number(show.venue_min_pence))
      producer = Math.max(nbor - venue - charges, Number(show.producer_guarantee_pence))
      break
    case 'hire':
      producer = nbor - charges
      break
    case 'guarantee':
      producer = show.guarantee_per === 'week' ? Number(show.guarantee_fee_pence) : rnd(Number(show.guarantee_fee_pence) / Math.max(runWeeks, 1))
      venue = nbor - charges - producer
      break
  }
  const roy = royalties.reduce((a, r) => a + pct(r.base === 'gbor' ? gross : nbor, r.pct), 0)
  return { perfs, gross, nbor, venue, charges, producer, royalties: roy, running: weeklyRunning, profit: producer - roy - weeklyRunning }
}

export function projectedPerfGross(show: Pick<IncomeShow, 'capacity' | 'avg_ticket_pence'>, soldPct: number, capacity?: number | null): number {
  return rnd(((capacity ?? show.capacity) * Number(show.avg_ticket_pence) * soldPct) / 100)
}

/** A full week at the pattern's performance count: the recoupment schedule row. */
export function weekAt(show: IncomeShow, soldPct: number, royalties: RoyaltyInput[], weeklyRunning: number): Week {
  const perfs = perfsPerWeek(show.perf_pattern)
  const gross = projectedPerfGross(show, soldPct) * perfs
  return weekFromGross(gross, perfs, show, royalties, weeklyRunning, timeline(show).runningWeeks)
}

// ---------- the whole run ----------

export interface RunInputs {
  show: IncomeShow
  royalties: RoyaltyInput[]
  otherIncome: Pick<IncomeLine, 'amount_pence'>[]
  /** Theatre Tax Relief counted towards recoupment (0 if not). */
  ttrCredit?: number
  /** Pre-production incl. contingency: the amount to recoup. */
  preTotal: number
  weeklyRunning: number
  /** Stored performances (entered ones use their actual gross); generated from the pattern if empty. */
  performances?: Pick<Performance, 'perf_date' | 'kind' | 'capacity' | 'entered' | 'gross_pence'>[]
}

export interface RunSummary {
  weeks: (Week & { start: string | null })[]
  otherIncome: number
  ttr: number
  /** Pre-production + contingency − other income − TTR. */
  recoupable: number
  producerTotal: number
  royaltiesTotal: number
  runningTotal: number
  /** Net over the run after recouping. */
  net: number
  yourShare: number
  /** Running week (1-based) in which cumulative profit covers the recoupable amount. */
  recoupWeek: number | null
  gross: number
  perfCount: number
}

export function runSummary(inp: RunInputs, soldPct = inp.show.sold_pct): RunSummary {
  const { show, royalties } = inp
  const t = timeline(show)
  const runWeeks = t.runningWeeks
  const otherIncome = inp.otherIncome.reduce((a, l) => a + Number(l.amount_pence), 0)
  const ttr = inp.ttrCredit ?? 0
  const recoupable = inp.preTotal - otherIncome - ttr
  const perfs = inp.performances?.length ? inp.performances : generatePerformances(show.perf_pattern, t.firstPerf, t.closing).map((p) => ({ ...p, capacity: null, entered: false, gross_pence: 0 }))

  // Gross per running week. Without dates, assume every running week plays the full pattern.
  const weekly: { start: string | null; perfs: number; gross: number }[] = Array.from({ length: Math.ceil(runWeeks) }, (_, i) => ({
    start: t.techStart ? addDays(t.techStart, i * 7) : null,
    perfs: 0,
    gross: 0,
  }))
  if (t.techStart && perfs.length) {
    for (const p of perfs) {
      const i = Math.floor(daysBetween(t.techStart, p.perf_date) / 7)
      const w = weekly[Math.min(Math.max(i, 0), weekly.length - 1)]
      if (!w) continue
      w.perfs++
      w.gross += p.entered ? Number(p.gross_pence) : projectedPerfGross(show, soldPct, p.capacity)
    }
  } else {
    const ppw = perfsPerWeek(show.perf_pattern)
    for (const w of weekly) {
      w.perfs = ppw
      w.gross = projectedPerfGross(show, soldPct) * ppw
    }
  }
  // A part week (e.g. 2.5 run weeks) carries a part share of the running costs.
  const weeks = weekly.map((w, i) => {
    const share = Math.min(1, runWeeks - i)
    return { start: w.start, ...weekFromGross(w.gross, w.perfs, show, royalties, rnd(inp.weeklyRunning * share), runWeeks) }
  })

  let cum = 0
  let recoupWeek: number | null = null
  weeks.forEach((w, i) => {
    cum += w.profit
    if (recoupWeek === null && cum >= recoupable) recoupWeek = i + 1
  })
  const sum = (f: (w: Week) => number) => weeks.reduce((a, w) => a + f(w), 0)
  const net = sum((w) => w.profit) - recoupable
  return {
    weeks,
    otherIncome,
    ttr,
    recoupable,
    producerTotal: sum((w) => w.producer),
    royaltiesTotal: sum((w) => w.royalties),
    runningTotal: sum((w) => w.running),
    net,
    yourShare: pct(net, show.coprod_share_pct),
    recoupWeek,
    gross: sum((w) => w.gross),
    perfCount: sum((w) => w.perfs),
  }
}

/** Smallest % sold (0–100) at which f(%) ≥ 0, or null if not reachable at 100%. */
export function solvePct(f: (pct: number) => number): number | null {
  if (f(100) < 0) return null
  if (f(0) >= 0) return 0
  let lo = 0
  let hi = 100
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (f(mid) >= 0) hi = mid
    else lo = mid
  }
  return Math.ceil(hi * 10) / 10
}

export interface BreakEven {
  /** % sold for a weekly operating profit of zero. */
  weeklyPct: number | null
  /** % sold to recoup within the run. */
  recoupPct: number | null
}

export function breakEven(inp: RunInputs): BreakEven {
  const projectionOnly = { ...inp, performances: inp.performances?.map((p) => ({ ...p, entered: false })) }
  return {
    weeklyPct: solvePct((p) => weekAt(inp.show, p, inp.royalties, inp.weeklyRunning).profit),
    recoupPct: solvePct((p) => runSummary(projectionOnly, p).net),
  }
}

export interface RecoupRow extends Week { pct: number; weeksToRecoup: number | null; runProfit: number }

/** The recoupment schedule: 100% down to 10% sold. */
export function recoupmentSchedule(inp: RunInputs, recoupable: number): RecoupRow[] {
  const runWeeks = timeline(inp.show).runningWeeks
  return [100, 90, 80, 70, 60, 50, 40, 30, 20, 10].map((p) => {
    const w = weekAt(inp.show, p, inp.royalties, inp.weeklyRunning)
    return {
      pct: p,
      ...w,
      // Nothing to recoup (other income covers it) is 0 weeks; otherwise round up to the quarter week.
      weeksToRecoup: recoupable <= 0 ? 0 : w.profit > 0 ? Math.ceil((recoupable / w.profit) * 4) / 4 : null,
      runProfit: rnd(w.profit * runWeeks) - recoupable,
    }
  })
}

/** True once the income side has the minimum to project anything. */
export const incomeReady = (s: Pick<Show, 'capacity' | 'avg_ticket_pence'>) => s.capacity > 0 && s.avg_ticket_pence > 0
