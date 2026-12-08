import { shortDate } from '../lib/dates'
import { timeline, type TimelineShow } from '../lib/timeline'
import { Label, Stepper, TextInput } from './ui'

type Value = Pick<TimelineShow, 'rehearsal_start' | 'rehearsal_weeks' | 'tech_weeks' | 'run_weeks'>

const BLOCKS = [
  { key: 'rehearsal_weeks', label: 'Rehearsals', tone: 'bg-indigo-200', text: 'text-indigo-900' },
  { key: 'tech_weeks', label: 'Tech & previews', tone: 'bg-indigo-400', text: 'text-white' },
  { key: 'run_weeks', label: 'Run', tone: 'bg-accent', text: 'text-white' },
] as const

/** Start date + three blocks of weeks, drawn as a proportional bar with the derived dates. */
export function TimelineEditor({ value, onChange, firstPerf = null }: { value: Value; onChange: (p: Partial<Value>) => void; firstPerf?: string | null }) {
  const t = timeline({ ...value, first_perf: firstPerf })
  const total = t.totalWeeks || 1
  return (
    <div className="space-y-4">
      <div>
        <Label hint="first day of rehearsals">Start date</Label>
        <TextInput type="date" value={value.rehearsal_start ?? ''} onChange={(e) => onChange({ rehearsal_start: e.target.value || null })} />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {BLOCKS.map((b) => (
          <div key={b.key}>
            <div className="mb-1.5 truncate text-xs font-medium text-zinc-600">{b.label}</div>
            <Stepper value={Number(value[b.key])} onChange={(n) => onChange({ [b.key]: Math.max(0, n) })} />
          </div>
        ))}
      </div>
      <TimelineBar value={value} firstPerf={firstPerf} />
      <p className="text-xs text-zinc-500">
        Rehearsal weeks are costed as <b>pre-production</b>. Tech/preview and run weeks are paid at <b>weekly running</b> rates ({t.runningWeeks} week{t.runningWeeks === 1 ? '' : 's'}).
        {total > 0 && ` ${t.totalWeeks} weeks in all.`}
      </p>
    </div>
  )
}

export function TimelineBar({ value, firstPerf = null }: { value: Value; firstPerf?: string | null }) {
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
              <span className="truncate px-1">{w}w</span>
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
        <div className="mt-2 text-[11px] text-zinc-400">Add a start date to see the dates.</div>
      )}
    </div>
  )
}
