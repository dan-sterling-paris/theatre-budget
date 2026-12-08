import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { parseCompany } from '../../company/company'
import { StepDeck } from '../../components/StepDeck'
import { TimelineEditor } from '../../components/Timeline'
import { Chips, cx, ErrorNote, NumberInput, TextInput } from '../../components/ui'
import { useCreateShow, useMaster, type ShowInput } from '../../lib/api'
import { shortDate } from '../../lib/dates'
import { fmtWeeks, timeline } from '../../lib/timeline'
import { CompanyField } from '../company/CompanyPage'

export const SCALES = ['Fringe', 'Small-scale', 'Mid-scale', 'Touring', 'West End', 'Amateur', 'Schools']

export function NewShowWizard() {
  const nav = useNavigate()
  const master = useMaster()
  const create = useCreateShow()
  const [v, setV] = useState<ShowInput>({
    title: '', scale: null, venue: null, vat_registered: true, rehearsal_start: null, rehearsal_weeks: 4, tech_weeks: 1, run_weeks: 3,
    timeline_anchor: 'start', closing: null,
    contingency_pct: 10, company_text: '',
  })
  const set = (p: Partial<ShowInput>) => setV((o) => ({ ...o, ...p }))
  const people = parseCompany(v.company_text).length
  const masterCount = master.data?.filter((m) => m.active).length ?? 0
  const t = timeline({ ...v, first_perf: null })

  async function finish() {
    if (!master.data) return
    const show = await create.mutateAsync({ input: { ...v, title: v.title.trim() }, master: master.data })
    nav(`/show/${show.id}/build`, { replace: true })
  }

  return (
    <StepDeck
      title="New show"
      exitTo="/"
      finishLabel="Start swiping →"
      busy={create.isPending || !master.data}
      onFinish={finish}
      steps={[
        {
          title: "What's the show called?",
          canNext: v.title.trim().length > 0,
          body: <TextInput autoFocus placeholder="Show title" value={v.title} onChange={(e) => set({ title: e.target.value })} />,
        },
        { title: 'What scale is it?', blank: !v.scale, body: <Chips options={SCALES} value={v.scale} onChange={(scale) => set({ scale })} /> },
        { title: 'Where is it?', sub: 'Venue, or "Tour" for a tour.', blank: !v.venue, body: <TextInput placeholder="Venue" value={v.venue ?? ''} onChange={(e) => set({ venue: e.target.value || null })} /> },
        {
          title: 'Timeline',
          sub: 'Weeks in each block, from a start date or back from a closing date. The other dates follow.',
          body: <TimelineEditor value={v} onChange={set} />,
        },
        {
          title: 'Is the production VAT registered?',
          sub: 'If it is, VAT is reclaimed, so the budget is ex VAT. If not, VAT is a cost and the budget includes it.',
          body: (
            <div className="grid grid-cols-2 gap-3">
              {[true, false].map((b) => (
                <button
                  key={String(b)}
                  onClick={() => set({ vat_registered: b })}
                  className={cx('h-24 rounded-2xl text-lg font-medium ring-1', v.vat_registered === b ? 'bg-accent text-white ring-accent' : 'bg-white ring-zinc-200')}
                >
                  {b ? 'Yes' : 'No'}
                </button>
              ))}
            </div>
          ),
        },
        {
          title: 'Contingency',
          sub: 'Added to pre-production costs.',
          body: (
            <div className="space-y-3">
              <Chips options={['0%', '5%', '7.5%', '10%', '15%']} value={`${v.contingency_pct}%`} onChange={(c) => set({ contingency_pct: Number(c.replace('%', '')) })} />
              <NumberInput value={v.contingency_pct} onChange={(contingency_pct) => set({ contingency_pct })} suffix="%" />
            </div>
          ),
        },
        {
          title: "Who's in the company?",
          sub: 'Optional, and you can add people later. Each person gets their own card for their rehearsal and weekly fees.',
          blank: !v.company_text.trim(),
          body: <CompanyField value={v.company_text} onChange={(company_text) => set({ company_text })} rows={8} />,
        },
        {
          title: 'Ready to build',
          body: (
            <div className="space-y-3 text-sm">
              <Summary k="Show" v={v.title} />
              <Summary k="Scale" v={v.scale ?? '–'} />
              <Summary k="Venue" v={v.venue ?? '–'} />
              <Summary k="Timeline" v={`${fmtWeeks(v.rehearsal_weeks)} rehearsal + ${fmtWeeks(v.tech_weeks)} tech + ${fmtWeeks(v.run_weeks)} run = ${fmtWeeks(t.totalWeeks)} weeks`} />
              {t.start && <Summary k="Dates" v={`${shortDate(t.start)} – ${shortDate(t.closing)}`} />}
              <Summary k="VAT" v={v.vat_registered ? 'Registered (ex VAT)' : 'Not registered (inc VAT)'} />
              <Summary k="Contingency" v={`${v.contingency_pct}%`} />
              <Summary k="Cards to go through" v={`${masterCount} from master list${people ? ` + ${people} people` : ''}`} />
              {master.data && masterCount === 0 && <p className="rounded-xl bg-amber-50 p-3 text-amber-800">Your master list is empty. Paste it in later and add its lines from the show settings.</p>}
              <ErrorNote error={create.error} />
            </div>
          ),
        },
      ]}
    />
  )
}

function Summary({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-4 border-b border-zinc-100 pb-2"><span className="text-zinc-500">{k}</span><span className="text-right font-medium">{v}</span></div>
}
