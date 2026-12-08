import { shortDate } from '../lib/dates'
import { fmtWeeks, timeline, type TimelineShow } from '../lib/timeline'
import { Label, Segmented, Stepper, TextInput } from './ui'

type Value = Pick<TimelineShow, 'rehearsal_start' | 'rehearsal_weeks' | 'tech_weeks' | 'run_weeks'> & Pick<Required<TimelineShow>, 'timeline_anchor' | 'closing'> &
  Partial<Pick<TimelineShow, 'perf_pattern'>>

const BLOCKS = [
  { key: 'rehearsal_weeks', label: 'Rehearsals', tone: 'bg-indigo-200', text: 'text-indigo-900' },
  { key: 'tech_weeks', label: 'Tech & previews', tone: 'bg-indigo-400', text: 'text-white' },
  { key: 'run_weeks', label: 'Run', tone: 'bg-accent', text: 'text-white' },
] as const

const longDate = (iso: string | null) =>
  iso ? new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '—'

/**
 * Three blocks of weeks (halves allowed), anchored on either the start date or the closing date.
 * Changing the weeks moves the other end.
 */
export function TimelineEditor({ value, onChange, firstPerf = null }: { value: Value; onChange: (p: Partial<Value>) => void; firstPerf?: string | null }) {
  const t = timeline({ ...value, first_perf: firstPerf })
  const fromClosing = value.timeline_anchor === 'closing'

  function setAnchor(a: 'start' | 'closing') {
    // Keep the dates where they are; just change which one leads.
    if (a === 'closing') onChange({ timeline_anchor: 'closing', closing: value.closing ?? t.closing })
    else onChange({ timeline_anchor: 'start', rehearsal_start: t.start ?? value.rehearsal_start })
  }

  return (
    <div className="space-y-4">
      <Segmented value={value.timeline_anchor} onChange={setAnchor} options={[{ value: 'start', label: 'From start date' }, { value: 'closing', label: 'From closing date' }]} />
      <div>
        <Label hint={fromClosing ? 'last performance' : 'first day of rehearsals'}>{fromClosing ? 'Closing date' : 'Start date'}</Label>
        {fromClosing ? (
          <TextInput type="date" value={value.closing ?? ''} onChange={(e) => onChange({ closing: e.target.value || null })} />
        ) : (
          <TextInput type="date" value={value.rehearsal_start ?? ''} onChange={(e) => onChange({ rehearsal_start: e.target.value || null })} />
        )}
        <p className="mt-1 px-1 text-xs text-zinc-500">
          {fromClosing ? (t.start ? <>Rehearsals start <b>{longDate(t.start)}</b></> : 'Pick the closing date.') : t.closing ? <>Closes <b>{longDate(t.closing)}</b></> : 'Pick the start date.'}
        </p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {BLOCKS.map((b) => (
          <div key={b.key}>
            <div className="mb-1.5 truncate text-xs font-medium text-zinc-600">{b.label}</div>
            <Stepper value={Number(value[b.key])} step={0.5} format={fmtWeeks} onChange={(n) => onChange({ [b.key]: Math.max(0, n) })} />
          </div>
        ))}
      </div>
      <TimelineBar value={value} firstPerf={firstPerf} />
      <p className="text-xs text-zinc-500">
        Weeks go in halves: half a week is 3 days, so a Monday start puts the next block on a Thursday. Rehearsals are costed as <b>pre-production</b>; tech/previews and the run are paid at <b>weekly running</b> rates ({fmtWeeks(t.runningWeeks)} week{t.runningWeeks === 1 ? '' : 's'}).
      </p>
    </div>
  )
}

export function TimelineBar({ value, firstPerf = null }: { value: Omit<Value, 'timeline_anchor' | 'closing'> & Partial<Pick<Value, 'timeline_anchor' | 'closing'>>; firstPerf?: string | null }) {
  const t = timeline({ ...value, first_perf: firstPerf })
  const total = t.totalWeeks || 1
  return (
    <div>
      <div className="flex h-9 overflow-hidden rounded-xl ring-1 ring-zinc-200">
        {BLOCKS.map((b) => {
          const w = Number(value[b.key])
          if (!w) return null
          return (
            <div key={b.key} className={`${b.tone} ${b.text} flex min-w-0 items-center justify-center text-[11px] font-medium`} style={{ width: `${(w / total) * 100}%` }}>
              <span className="truncate px-1">{fmtWeeks(w)}w</span>
            </div>
          )
        })}
      </div>
      {t.start ? (
        <div className="mt-2 grid grid-cols-3 gap-1 text-[11px] leading-tight text-zinc-500">
          <div>Rehearsals<br /><span className="font-medium text-zinc-800">{shortDate(t.start)}</span></div>
          <div className="text-center">First performance<br /><span className="font-medium text-zinc-800">{shortDate(t.firstPerf)}</span></div>
          <div className="text-right">Closes<br /><span className="font-medium text-zinc-800">{shortDate(t.closing)}</span></div>
        </div>
      ) : (
        <div className="mt-2 text-[11px] text-zinc-400">Add a date to see the timeline.</div>
      )}
    </div>
  )
}
