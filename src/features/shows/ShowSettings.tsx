import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { TimelineEditor } from '../../components/Timeline'
import { Button, Card, Chips, ErrorNote, Header, Label, NumberInput, Page, TextInput, Toggle } from '../../components/ui'
import { missingMasterLines, useAddMasterLines, useDeleteShow, useMaster, useUpdateShow } from '../../lib/api'
import type { Show } from '../../lib/types'
import { SCALES } from './NewShowWizard'
import { useShowCtx } from './context'
import { showTotals } from '../../calc/totals'
import { formatGBP } from '../../lib/money'

export function ShowSettings() {
  const { show, lines } = useShowCtx()
  const nav = useNavigate()
  const master = useMaster()
  const update = useUpdateShow()
  const addLines = useAddMasterLines()
  const del = useDeleteShow()
  const [v, setV] = useState<Show>(show)
  const set = (p: Partial<Show>) => setV((o) => ({ ...o, ...p }))
  const missing = master.data ? missingMasterLines(master.data, lines) : []
  const dirty = JSON.stringify(v) !== JSON.stringify(show)

  function save() {
    const { title, scale, venue, vat_registered, rehearsal_start, rehearsal_weeks, tech_weeks, run_weeks, timeline_anchor, closing, contingency_pct, reserve_weeks, ttr_enabled, ttr_touring, ttr_in_recoup } = v
    update.mutate({ show, patch: { title: title.trim() || show.title, scale, venue, vat_registered, rehearsal_start, rehearsal_weeks, tech_weeks, run_weeks, timeline_anchor, closing, contingency_pct, reserve_weeks, ttr_enabled, ttr_touring, ttr_in_recoup } })
  }

  return (
    <>
      <Header title="Show settings" back=".." right={<Button disabled={!dirty || update.isPending} onClick={save}>Save</Button>} />
      <Page className="space-y-4">
        <ErrorNote error={update.error || addLines.error || del.error} />
        {missing.length > 0 && (
          <Card className="space-y-3">
            <div className="text-sm"><span className="font-medium">{missing.length} master list line{missing.length === 1 ? '' : 's'}</span> {missing.length === 1 ? "isn't" : "aren't"} in this budget yet.</div>
            <Button className="w-full" disabled={addLines.isPending} onClick={() => addLines.mutate({ show, add: missing }, { onSuccess: () => nav('../build') })}>
              Add them as cards to swipe
            </Button>
          </Card>
        )}
        <Card className="space-y-4">
          <div><Label>Title</Label><TextInput value={v.title} onChange={(e) => set({ title: e.target.value })} /></div>
          <div><Label>Scale</Label><Chips options={SCALES} value={v.scale} onChange={(scale) => set({ scale })} /></div>
          <div><Label>Venue</Label><TextInput value={v.venue ?? ''} onChange={(e) => set({ venue: e.target.value || null })} /></div>
        </Card>
        <Card>
          <div className="mb-3 font-medium">Timeline</div>
          <TimelineEditor value={v} onChange={set} firstPerf={v.first_perf} />
          <BudgetImpact draft={v} />
        </Card>
        <Card className="space-y-4">
          <Toggle checked={v.vat_registered} onChange={(vat_registered) => set({ vat_registered })} label="VAT registered" hint={v.vat_registered ? 'Budget is ex VAT' : 'Budget includes VAT'} />
          <div className="grid grid-cols-2 gap-3">
            <div><Label hint="on pre-production">Contingency</Label><NumberInput value={v.contingency_pct} onChange={(contingency_pct) => set({ contingency_pct })} suffix="%" /></div>
            <div><Label hint="in capitalisation">Running reserve</Label><NumberInput value={v.reserve_weeks} onChange={(reserve_weeks) => set({ reserve_weeks })} suffix="wks" /></div>
          </div>
        </Card>
        <Card>
          <div className="mb-1 font-medium">Theatre Tax Relief</div>
          <Toggle checked={v.ttr_enabled} onChange={(ttr_enabled) => set({ ttr_enabled })} label="Claim TTR" hint="Estimate on qualifying pre-production (core) costs" />
          {v.ttr_enabled && (
            <>
              <Toggle checked={v.ttr_touring} onChange={(ttr_touring) => set({ ttr_touring })} label="Touring production" hint={`Touring rate (planned for 6+ venues) instead of the non-touring rate`} />
              <Toggle checked={v.ttr_in_recoup} onChange={(ttr_in_recoup) => set({ ttr_in_recoup })} label="Count towards recoupment" hint="Off for a cautious view: break-even and net ignore TTR" />
            </>
          )}
        </Card>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={() => update.mutate({ show, patch: { status: show.status === 'active' ? 'archived' : 'active' } }, { onSuccess: () => nav('/') })}>
            {show.status === 'active' ? 'Archive show' : 'Unarchive'}
          </Button>
          <Button variant="danger" onClick={() => confirm(`Delete "${show.title}" and all its budget and spend? This can't be undone.`) && del.mutate(show.id, { onSuccess: () => nav('/') })}>
            Delete show
          </Button>
        </div>
      </Page>
    </>
  )
}

/** What the timeline change does to the budget, before saving: rehearsal-linked lines and running weeks move with it. */
function BudgetImpact({ draft }: { draft: Show }) {
  const { show, lines, expenses, settings, totals } = useShowCtx()
  const next = showTotals(lines, expenses, settings, draft)
  const linked = lines.filter((l) => l.decision === 'include' && l.pre_x === null && l.pre_rate_pence > 0).length
  const rows: [string, number, number][] = [
    ['Pre-production', totals.preTotal, next.preTotal],
    ['Running over the run', totals.running, next.running],
    ['Whole run', totals.total, next.total],
  ]
  const changed = rows.some(([, a, b]) => a !== b)
  return (
    <div className="mt-4 rounded-xl bg-zinc-50 p-3 text-sm ring-1 ring-zinc-200">
      <div className="mb-1 text-xs text-zinc-500">
        {linked} line{linked === 1 ? '' : 's'} follow the rehearsal weeks; running costs follow the tech + run weeks.
      </div>
      {changed ? (
        rows.map(([k, a, b]) => (
          <div key={k} className="num flex justify-between">
            <span className="text-zinc-600">{k}</span>
            <span>
              {formatGBP(a, true)} → <b>{formatGBP(b, true)}</b>{' '}
              <span className={b < a ? 'text-emerald-700' : b > a ? 'text-red-600' : 'text-zinc-400'}>({b >= a ? '+' : ''}{formatGBP(b - a, true)})</span>
            </span>
          </div>
        ))
      ) : (
        <div className="text-xs text-zinc-400">Change the weeks to see the effect on {show.title}'s budget.</div>
      )}
    </div>
  )
}
