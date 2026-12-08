import { pct } from '../lib/money'
import type { BudgetLine, Settings, Show } from '../lib/types'
import { lineBreakdown, type CostShow } from './lineCost'
import type { OnCostSettings } from './oncosts'

export type TtrSettings = Pick<Settings, 'ttr_rate_pct' | 'ttr_touring_rate_pct' | 'ttr_cap_pct'>
export type TtrShow = CostShow & Pick<Show, 'ttr_enabled' | 'ttr_touring' | 'ttr_in_recoup'>

export interface TtrLine { line: BudgetLine; core: number; ukCore: number }

export interface Ttr {
  enabled: boolean
  /** Qualifying pre-production spend (core expenditure). */
  core: number
  /** The UK share of it. */
  ukCore: number
  /** cap% of core: the most that can qualify. */
  cap: number
  qualifying: number
  rate: number
  /** Estimated payable credit. */
  credit: number
  /** What reduces the amount to recoup (0 when switched off for recoupment). */
  towardsRecoup: number
  lines: TtrLine[]
  notes: string[]
}

/**
 * Theatre Tax Relief estimate.
 * Core expenditure is the qualifying pre-production cost (running costs never qualify; contingency is not spend).
 * Relief = rate × min(UK core, cap% × total core); rate is the touring rate for touring productions.
 * Assumes the production's loss is surrendered for a payable credit.
 */
export function ttrEstimate(lines: BudgetLine[], s: OnCostSettings & TtrSettings, show: TtrShow, perfCount?: number): Ttr {
  const out: TtrLine[] = []
  for (const line of lines) {
    if (line.decision !== 'include' || !line.ttr) continue
    const core = lineBreakdown(line, s, show).pre.cost
    if (!core) continue
    out.push({ line, core, ukCore: pct(core, Number(line.ttr_uk_pct)) })
  }
  const core = out.reduce((a, l) => a + l.core, 0)
  const ukCore = out.reduce((a, l) => a + l.ukCore, 0)
  const cap = pct(core, s.ttr_cap_pct)
  const qualifying = Math.min(ukCore, cap)
  const rate = show.ttr_touring ? s.ttr_touring_rate_pct : s.ttr_rate_pct
  const enabled = show.ttr_enabled
  const credit = enabled ? pct(qualifying, rate) : 0
  const notes: string[] = []
  if (enabled && perfCount !== undefined && perfCount > 0 && perfCount < 5) notes.push('TTR needs at least 5 performances to paying audiences (or for education).')
  if (enabled && show.ttr_touring) notes.push('The touring rate needs the production planned for at least 6 separate venues.')
  if (enabled && ukCore > cap) notes.push(`Capped: only ${s.ttr_cap_pct}% of core spend can qualify.`)
  return { enabled, core, ukCore, cap, qualifying, rate, credit, towardsRecoup: enabled && show.ttr_in_recoup ? credit : 0, lines: out, notes }
}
