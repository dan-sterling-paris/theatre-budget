import { useEffect, useState, type ReactNode } from 'react'
import { lineBreakdown, type CostParts, type CostShow } from '../../calc/lineCost'
import { cx, Label, MoneyInput, Segmented, Toggle } from '../../components/ui'
import { formatGBP, pct } from '../../lib/money'
import { fmtWeeks, timeline } from '../../lib/timeline'
import type { BudgetLine, Settings, Show } from '../../lib/types'

export type Draft = Pick<
  BudgetLine,
  | 'pre_qty' | 'pre_rate_pence' | 'pre_x' | 'run_qty' | 'run_rate_pence' | 'run_x'
  | 'wages' | 'holiday' | 'employer_ni' | 'pension' | 'vat_rate' | 'notes' | 'ttr' | 'ttr_uk_pct'
>

export const draftOf = (l: Draft): Draft => ({
  pre_qty: l.pre_qty, pre_rate_pence: l.pre_rate_pence, pre_x: l.pre_x, run_qty: l.run_qty, run_rate_pence: l.run_rate_pence,
  run_x: l.run_x, wages: l.wages, holiday: l.holiday, employer_ni: l.employer_ni, pension: l.pension, vat_rate: l.vat_rate, notes: l.notes,
  ttr: l.ttr, ttr_uk_pct: l.ttr_uk_pct,
})

/** Small numeric field that allows blank (→ null when `nullable`). */
function Num({ value, onChange, placeholder, nullable, label }: { value: number | null; onChange: (n: number | null) => void; placeholder?: string; nullable?: boolean; label: string }) {
  const [text, setText] = useState(value === null ? '' : String(value))
  useEffect(() => {
    const parsed = text === '' ? null : Number(text)
    if (parsed !== value) setText(value === null ? '' : String(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      placeholder={placeholder}
      value={text}
      onChange={(e) => {
        setText(e.target.value)
        if (e.target.value.trim() === '') onChange(nullable ? null : 0)
        else if (Number.isFinite(Number(e.target.value))) onChange(Number(e.target.value))
      }}
      className="num h-12 w-full rounded-xl bg-white px-3 text-center ring-1 ring-zinc-200 outline-none placeholder:text-zinc-400 focus:ring-2 focus:ring-accent"
    />
  )
}

/** The working under a block: Pay + holiday + NI + pension + VAT = total, shown whenever there's more than pay. */
function Working({ parts, total }: { parts: CostParts; total: number }) {
  const extras: [string, number][] = [
    ['holiday', parts.holiday], ['NI', parts.ni], ['pension', parts.pension], ['VAT', parts.vat],
  ].filter(([, v]) => (v as number) > 0) as [string, number][]
  if (!extras.length) return null
  return (
    <div className="num mt-2 rounded-lg bg-white px-2.5 py-1.5 text-[11px] leading-5 text-zinc-500 ring-1 ring-zinc-200">
      {formatGBP(parts.pay)} pay
      {extras.map(([k, v]) => <span key={k}> + {formatGBP(v)} {k}</span>)}
      <span className="font-semibold text-zinc-800"> = {formatGBP(total)}</span>
    </div>
  )
}

function Section({
  title, hint, total, qty, rate, x, xLabel, xPlaceholder, xNullable, onQty, onRate, onX, rateLabel, autoFocus, children,
}: {
  title: string; hint: string; total: number
  qty: number; rate: number; x: number | null; xLabel: string; xPlaceholder?: string; xNullable?: boolean
  onQty: (n: number) => void; onRate: (p: number) => void; onX: (n: number | null) => void; rateLabel: string; autoFocus?: boolean
  children?: ReactNode
}) {
  return (
    <div className="rounded-2xl bg-zinc-50 p-3 ring-1 ring-zinc-200">
      <div className="mb-2 flex items-baseline justify-between">
        <div>
          <div className="text-sm font-semibold">{title}</div>
          <div className="text-[11px] text-zinc-500">{hint}</div>
        </div>
        <div className={cx('num text-sm font-semibold', total ? 'text-zinc-900' : 'text-zinc-400')}>{formatGBP(total)}</div>
      </div>
      <div className="grid grid-cols-[1fr_2fr_1fr] gap-2">
        <div><div className="mb-1 text-[11px] text-zinc-500">No.</div><Num label={`${title} number`} value={qty} onChange={(n) => onQty(n ?? 0)} /></div>
        <div><div className="mb-1 text-[11px] text-zinc-500">{rateLabel}</div><MoneyInput autoFocus={autoFocus} value={rate} onChange={onRate} /></div>
        <div><div className="mb-1 text-[11px] text-zinc-500">{xLabel}</div><Num label={`${title} ${xLabel}`} value={x} placeholder={xPlaceholder} nullable={xNullable} onChange={onX} /></div>
      </div>
      {children}
    </div>
  )
}

export function CostEditor({
  draft, onChange, settings, show, autoFocus,
}: {
  draft: Draft
  onChange: (patch: Partial<Draft>) => void
  settings: Omit<Settings, 'user_id'>
  show: CostShow & Partial<Pick<Show, 'ttr_enabled' | 'ttr_touring'>>
  autoFocus?: boolean
}) {
  const b = lineBreakdown(draft, settings, show)
  const t = timeline(show)
  const vatNote = draft.vat_rate === 0 ? 'no VAT' : show.vat_registered ? 'ex VAT (reclaimed)' : `inc ${draft.vat_rate}% VAT`
  const w = draft.wages
  // A blank X follows the rehearsal weeks, so the cost moves with the timeline.
  const linked = draft.pre_x === null

  return (
    <div className="space-y-3">
      <Toggle
        checked={w}
        onChange={(wages) => onChange({ wages, vat_rate: wages ? 0 : draft.vat_rate || 20 })}
        label="Wages"
        hint={w ? `Adds holiday pay, employer's NI and pension · X = weeks` : 'Fees, purchases and hires'}
      />

      <Section
        title="Pre-production"
        hint={linked ? `× rehearsal weeks (${fmtWeeks(t.rehearsalWeeks)}): moves with the timeline` : 'One-off cost'}
        total={b.pre.cost}
        qty={draft.pre_qty}
        rate={draft.pre_rate_pence}
        rateLabel={w ? 'Rate £/wk' : 'Rate'}
        x={draft.pre_x}
        xLabel={linked ? 'Weeks ⟲' : w ? 'Weeks' : '×'}
        xPlaceholder={fmtWeeks(t.rehearsalWeeks)}
        xNullable
        onQty={(pre_qty) => onChange({ pre_qty })}
        onRate={(pre_rate_pence) => onChange({ pre_rate_pence })}
        onX={(pre_x) => onChange({ pre_x })}
        autoFocus={autoFocus}
      >
        <Working parts={b.pre.parts} total={b.pre.cost} />
      </Section>

      <div className="-mt-1 flex flex-wrap gap-2 text-xs">
        <button
          type="button"
          onClick={() => onChange({ pre_x: linked ? t.rehearsalWeeks : null })}
          className={cx('h-9 rounded-full px-3 ring-1', linked ? 'bg-accent-soft text-accent ring-indigo-200' : 'bg-white text-zinc-500 ring-zinc-200')}
        >
          ⟲ {linked ? 'Follows rehearsal weeks' : 'Link to rehearsal weeks'}
        </button>
        {show.ttr_enabled !== false && (
          <span className={cx('inline-flex h-9 items-center rounded-full ring-1', draft.ttr ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-white text-zinc-400 ring-zinc-200')}>
            <button type="button" className="h-full pl-3 pr-2" onClick={() => onChange({ ttr: !draft.ttr })}>
              {draft.ttr ? '✓ TTR' : 'No TTR'}
            </button>
            {draft.ttr && (
              <label className="flex h-full items-center gap-1 border-l border-emerald-200 pr-3 pl-2">
                UK
                <input
                  aria-label="UK share for TTR"
                  inputMode="decimal"
                  value={draft.ttr_uk_pct}
                  onChange={(e) => Number.isFinite(Number(e.target.value)) && onChange({ ttr_uk_pct: Math.min(100, Math.max(0, Number(e.target.value))) })}
                  className="num w-9 bg-transparent text-right outline-none"
                />
                %
              </label>
            )}
          </span>
        )}
        {show.ttr_enabled !== false && draft.ttr && b.pre.cost > 0 && (
          <span className="self-center text-[11px] text-zinc-400">≈ {formatGBP(pct(pct(b.pre.cost, draft.ttr_uk_pct), show.ttr_touring ? settings.ttr_touring_rate_pct : settings.ttr_rate_pct), true)} relief</span>
        )}
      </div>

      <Section
        title="Weekly running"
        hint={`Per week · × ${t.runningWeeks} running week${t.runningWeeks === 1 ? '' : 's'} = ${formatGBP(b.running, true)}`}
        total={b.week.cost}
        qty={draft.run_qty}
        rate={draft.run_rate_pence}
        rateLabel={w ? 'Rate £/wk' : 'Rate'}
        x={draft.run_x}
        xLabel="×"
        onQty={(run_qty) => onChange({ run_qty })}
        onRate={(run_rate_pence) => onChange({ run_rate_pence })}
        onX={(run_x) => onChange({ run_x: run_x ?? 1 })}
      >
        <Working parts={b.week.parts} total={b.week.cost} />
      </Section>

      {w && (
        <div className="flex flex-wrap gap-2 text-xs">
          {([
            ['holiday', `Holiday ${settings.holiday_pct}%`],
            ['employer_ni', `NI ${settings.employer_ni_pct}%`],
            ['pension', `Pension ${settings.pension_pct}%`],
          ] as const).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => onChange({ [k]: !draft[k] })}
              className={cx('h-9 rounded-full px-3 ring-1', draft[k] ? 'bg-accent-soft text-accent ring-indigo-200' : 'bg-white text-zinc-400 ring-zinc-200 line-through')}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <details className="text-sm">
        <summary className="cursor-pointer text-zinc-500">VAT & notes</summary>
        <div className="mt-3 space-y-3">
          <div>
            <Label>VAT rate</Label>
            <Segmented
              value={String(draft.vat_rate)}
              options={[{ value: '0', label: '0%' }, { value: '5', label: '5%' }, { value: '20', label: '20%' }]}
              onChange={(v) => onChange({ vat_rate: Number(v) })}
            />
          </div>
          <div>
            <Label>Notes</Label>
            <textarea
              rows={2}
              value={draft.notes ?? ''}
              onChange={(e) => onChange({ notes: e.target.value || null })}
              className="w-full rounded-xl bg-white p-3 ring-1 ring-zinc-200 outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        </div>
      </details>

      <div className="flex items-end justify-between rounded-xl bg-accent-soft px-4 py-3">
        <div className="text-xs text-zinc-600">
          Over the run
          <div className="text-[11px] text-zinc-400">{vatNote}</div>
        </div>
        <div className="num text-2xl font-semibold text-accent">{formatGBP(b.total)}</div>
      </div>
    </div>
  )
}
