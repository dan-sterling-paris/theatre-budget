import { useEffect, useState } from 'react'
import { Button, Card, ErrorNote, Header, Label, MoneyInput, NumberInput, Page } from '../../components/ui'
import { useSaveSettings, useSettings } from '../../lib/api'
import { supabase } from '../../lib/supabase'
import { DEFAULT_SETTINGS, type Settings } from '../../lib/types'

type S = Omit<Settings, 'user_id'>

export function SettingsPage({ email }: { email?: string }) {
  const settings = useSettings()
  const save = useSaveSettings()
  const [v, setV] = useState<S>(DEFAULT_SETTINGS)
  useEffect(() => { if (settings.data) setV(settings.data) }, [settings.data])
  const set = (p: Partial<S>) => setV((o) => ({ ...o, ...p }))

  return (
    <>
      <Header title="Settings" back="/" />
      <Page className="space-y-4">
        <Card className="space-y-4">
          <div>
            <div className="font-medium">People on-costs</div>
            <p className="text-sm text-zinc-500">Added to every wages line, on pre-production and weekly running. Check the NI rate and threshold each April.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Holiday pay</Label><NumberInput value={v.holiday_pct} onChange={(holiday_pct) => set({ holiday_pct })} suffix="%" /></div>
            <div><Label>Pension</Label><NumberInput value={v.pension_pct} onChange={(pension_pct) => set({ pension_pct })} suffix="%" /></div>
            <div><Label>Employer's NI</Label><NumberInput value={v.employer_ni_pct} onChange={(employer_ni_pct) => set({ employer_ni_pct })} suffix="%" /></div>
            <div><Label hint="weekly">NI threshold</Label><MoneyInput value={v.ni_weekly_threshold_pence} onChange={(ni_weekly_threshold_pence) => set({ ni_weekly_threshold_pence })} /></div>
          </div>
          <ErrorNote error={save.error} />
          <Button className="w-full" disabled={save.isPending} onClick={() => save.mutate(v)}>{save.isSuccess ? 'Saved' : 'Save'}</Button>
        </Card>
        <Card className="space-y-4">
          <div>
            <div className="font-medium">Theatre Tax Relief</div>
            <p className="text-sm text-zinc-500">Relief = rate × UK core expenditure, capped at a share of total core. Rates from April 2025; check them each Budget.</p>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div><Label>Non-touring</Label><NumberInput value={v.ttr_rate_pct} onChange={(ttr_rate_pct) => set({ ttr_rate_pct })} suffix="%" /></div>
            <div><Label>Touring</Label><NumberInput value={v.ttr_touring_rate_pct} onChange={(ttr_touring_rate_pct) => set({ ttr_touring_rate_pct })} suffix="%" /></div>
            <div><Label hint="of core">UK cap</Label><NumberInput value={v.ttr_cap_pct} onChange={(ttr_cap_pct) => set({ ttr_cap_pct })} suffix="%" /></div>
          </div>
          <Button className="w-full" disabled={save.isPending} onClick={() => save.mutate(v)}>{save.isSuccess ? 'Saved' : 'Save'}</Button>
        </Card>
        <Card className="flex items-center justify-between text-sm">
          <span className="truncate text-zinc-500">{email}</span>
          <Button variant="secondary" onClick={() => supabase.auth.signOut()}>Sign out</Button>
        </Card>
      </Page>
    </>
  )
}
