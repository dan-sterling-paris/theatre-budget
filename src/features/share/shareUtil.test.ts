import { describe, expect, it } from 'vitest'
import { showTotals } from '../../calc/totals'
import { ttrEstimate } from '../../calc/ttr'
import { DEFAULT_PATTERN, DEFAULT_SETTINGS } from '../../lib/types'
import { line, SHOW } from '../../test/fixtures'
import { newToken, shareUrl, sharedView } from './shareUtil'

describe('tokens and URLs', () => {
  it('makes long url-safe tokens', () => {
    const a = newToken()
    expect(a).toMatch(/^[A-Za-z0-9_-]{32}$/)
    expect(newToken()).not.toBe(a)
  })
  it('builds the hash-route link', () => {
    expect(shareUrl('abc', 'https://x.github.io/theatre-budget/#/show/1')).toBe('https://x.github.io/theatre-budget/#/s/abc')
  })
})

describe('sharedView', () => {
  it('gives the viewer the same figures as the owner', () => {
    const show = {
      ...SHOW, id: 's', title: 'T', scale: null, venue: null, first_preview: null, closing: null, timeline_anchor: 'start', status: 'active',
      current_version_id: 'v', company_text: '', capacity: 100, avg_ticket_pence: '2500', sold_pct: '60', ticket_vat: true, booking_fee_pct: '0',
      perf_pattern: DEFAULT_PATTERN, deal_type: 'split', venue_pct: '30', venue_min_pence: '0', producer_guarantee_pence: '0', guarantee_fee_pence: '0',
      guarantee_per: 'week', coprod_share_pct: '100', ttr_enabled: true, ttr_touring: false, ttr_in_recoup: true, created_at: '',
    }
    const lines = [
      line({ id: 'a', pre_rate_pence: 100000, pre_x: 1 }),
      line({ id: 'b', department: 'Salaries', name: 'Company member 1', wages: true, pre_x: null, pre_rate_pence: 60000, run_rate_pence: 60000, vat_rate: 0 }),
    ]
    // Postgres numerics arrive as strings.
    const raw = { link: { label: 'Investors', sections: { spend: false }, hide_names: true }, show, settings: null, lines: lines.map((l) => ({ ...l, pre_rate_pence: String(l.pre_rate_pence) })), expenses: [], performances: [], royalties: [], income_lines: [] }
    const v = sharedView(raw)
    const owner = showTotals(lines, [], DEFAULT_SETTINGS, { ...SHOW, vat_registered: true })
    expect(v.totals.total).toBe(owner.total)
    expect(v.totals.capitalisation).toBe(owner.capitalisation)
    expect(v.ttr.credit).toBe(ttrEstimate(lines, DEFAULT_SETTINGS, { ...SHOW, ttr_enabled: true, ttr_touring: false, ttr_in_recoup: true }).credit)
    expect(v.sections).toMatchObject({ summary: true, detail: true, spend: false })
    expect(v.run).not.toBeNull()
  })
})
