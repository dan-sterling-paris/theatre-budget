import { lineBreakdown } from '../../calc/lineCost'
import { Label, MoneyInput, NumberInput, Segmented, Stepper, TextInput, Toggle } from '../../components/ui'
import { formatGBP } from '../../lib/money'
import type { BudgetLine, CalcType, Settings } from '../../lib/types'

export type Draft = Pick<
  BudgetLine,
  | 'calc_type' | 'qty' | 'unit_rate_pence' | 'weeks' | 'holiday' | 'employer_ni' | 'pension'
  | 'per_diem_pence' | 'per_diem_days' | 'vat_rate' | 'unit' | 'notes'
>

export const draftOf = (l: BudgetLine): Draft => ({
  calc_type: l.calc_type, qty: l.qty, unit_rate_pence: l.unit_rate_pence, weeks: l.weeks, holiday: l.holiday,
  employer_ni: l.employer_ni, pension: l.pension, per_diem_pence: l.per_diem_pence, per_diem_days: l.per_diem_days,
  vat_rate: l.vat_rate, unit: l.unit, notes: l.notes,
})

const CALC_OPTIONS: { value: CalcType; label: string }[] = [
  { value: 'fixed', label: 'Lump sum' },
  { value: 'qty_rate', label: 'Qty × rate' },
  { value: 'people', label: 'People' },
]

export function CostEditor({
  draft, onChange, settings, vatRegistered, autoFocus,
}: {
  draft: Draft
  onChange: (patch: Partial<Draft>) => void
  settings: Omit<Settings, 'user_id'>
  vatRegistered: boolean
  autoFocus?: boolean
}) {
  const b = lineBreakdown(draft, settings, vatRegistered)
  const vatNote = draft.vat_rate === 0 ? 'no VAT' : vatRegistered ? 'ex VAT (reclaimed)' : `inc ${draft.vat_rate}% VAT`

  return (
    <div className="space-y-4">
      <Segmented value={draft.calc_type} options={CALC_OPTIONS} onChange={(calc_type) => onChange({ calc_type, vat_rate: calc_type === 'people' ? 0 : draft.vat_rate || 20 })} />

      {draft.calc_type === 'fixed' && (
        <div>
          <Label hint="ex VAT">Amount</Label>
          <MoneyInput autoFocus={autoFocus} value={draft.unit_rate_pence} onChange={(unit_rate_pence) => onChange({ unit_rate_pence })} />
        </div>
      )}

      {draft.calc_type === 'qty_rate' && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Quantity</Label>
            <Stepper value={draft.qty} onChange={(qty) => onChange({ qty })} />
          </div>
          <div>
            <Label hint="ex VAT">Rate{draft.unit ? ` per ${draft.unit}` : ''}</Label>
            <MoneyInput autoFocus={autoFocus} value={draft.unit_rate_pence} onChange={(unit_rate_pence) => onChange({ unit_rate_pence })} />
          </div>
          <div className="col-span-2">
            <Label hint="optional">Unit</Label>
            <TextInput placeholder="e.g. week, item, performance" value={draft.unit ?? ''} onChange={(e) => onChange({ unit: e.target.value || null })} />
          </div>
        </div>
      )}

      {draft.calc_type === 'people' && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <Label hint="per person">Weekly fee</Label>
              <MoneyInput autoFocus={autoFocus} value={draft.unit_rate_pence} onChange={(unit_rate_pence) => onChange({ unit_rate_pence })} />
            </div>
            <div>
              <Label>People</Label>
              <Stepper value={draft.qty} min={1} onChange={(qty) => onChange({ qty })} />
            </div>
            <div>
              <Label>Weeks</Label>
              <Stepper value={draft.weeks} onChange={(weeks) => onChange({ weeks })} />
            </div>
          </div>
          <div className="rounded-xl bg-zinc-50 px-3 ring-1 ring-zinc-200">
            <Toggle checked={draft.holiday} onChange={(holiday) => onChange({ holiday })} label="Holiday pay" hint={`${settings.holiday_pct}% · ${formatGBP(b.weekly?.holiday ?? 0)}/wk`} />
            <Toggle checked={draft.employer_ni} onChange={(employer_ni) => onChange({ employer_ni })} label="Employer's NI" hint={`${settings.employer_ni_pct}% over ${formatGBP(settings.ni_weekly_threshold_pence, true)}/wk · ${formatGBP(b.weekly?.employerNi ?? 0)}/wk`} />
            <Toggle checked={draft.pension} onChange={(pension) => onChange({ pension })} label="Pension" hint={`${settings.pension_pct}% · ${formatGBP(b.weekly?.pension ?? 0)}/wk`} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label hint="per person">Per diem</Label>
              <MoneyInput value={draft.per_diem_pence} onChange={(per_diem_pence) => onChange({ per_diem_pence })} />
            </div>
            <div>
              <Label>Days</Label>
              <NumberInput value={draft.per_diem_days} onChange={(per_diem_days) => onChange({ per_diem_days })} />
            </div>
          </div>
        </>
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
          Line budget
          <div className="text-[11px] text-zinc-400">{vatNote}</div>
          {draft.calc_type === 'people' && b.weekly && (
            <div className="text-[11px] text-zinc-400">
              {formatGBP(b.weekly.total)}/wk loaded{b.perDiems ? ` + ${formatGBP(b.perDiems)} per diems` : ''}
            </div>
          )}
        </div>
        <div className="num text-2xl font-semibold text-accent">{formatGBP(b.cost)}</div>
      </div>
    </div>
  )
}
