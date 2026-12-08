import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, Chips, ErrorNote, Header, Label, NumberInput, Page, TextInput, Toggle } from '../../components/ui'
import { missingMasterLines, useAddMasterLines, useDeleteShow, useMaster, useUpdateShow } from '../../lib/api'
import type { Show } from '../../lib/types'
import { useShowCtx } from './context'

const SCALES = ['Fringe', 'Small-scale', 'Mid-scale', 'Touring', 'West End', 'Amateur', 'Schools']

export function ShowSettings() {
  const { show, lines, settings } = useShowCtx()
  const nav = useNavigate()
  const master = useMaster()
  const update = useUpdateShow()
  const addLines = useAddMasterLines()
  const del = useDeleteShow()
  const [v, setV] = useState<Show>(show)
  const set = (p: Partial<Show>) => setV((o) => ({ ...o, ...p }))
  const missing = master.data ? missingMasterLines(master.data, lines) : []
  const dirty = JSON.stringify(v) !== JSON.stringify(show)

  const date = (k: 'rehearsal_start' | 'first_preview' | 'press_night' | 'closing', label: string) => (
    <div><Label>{label}</Label><TextInput type="date" value={v[k] ?? ''} onChange={(e) => set({ [k]: e.target.value || null })} /></div>
  )

  function save() {
    const { title, scale, venue, vat_registered, rehearsal_start, first_preview, press_night, closing, contingency_pct } = v
    update.mutate({ id: show.id, patch: { title: title.trim() || show.title, scale, venue, vat_registered, rehearsal_start, first_preview, press_night, closing, contingency_pct } })
  }

  return (
    <>
      <Header title="Show settings" back=".." right={<Button disabled={!dirty || update.isPending} onClick={save}>Save</Button>} />
      <Page className="space-y-4">
        <ErrorNote error={update.error || addLines.error || del.error} />
        {missing.length > 0 && (
          <Card className="space-y-3">
            <div className="text-sm"><span className="font-medium">{missing.length} master list line{missing.length === 1 ? '' : 's'}</span> {missing.length === 1 ? "isn't" : "aren't"} in this budget yet.</div>
            <Button className="w-full" disabled={addLines.isPending} onClick={() => addLines.mutate({ show, add: missing, settings }, { onSuccess: () => nav('../build') })}>
              Add them as cards to swipe
            </Button>
          </Card>
        )}
        <Card className="space-y-4">
          <div><Label>Title</Label><TextInput value={v.title} onChange={(e) => set({ title: e.target.value })} /></div>
          <div><Label>Scale</Label><Chips options={SCALES} value={v.scale} onChange={(scale) => set({ scale })} /></div>
          <div><Label>Venue</Label><TextInput value={v.venue ?? ''} onChange={(e) => set({ venue: e.target.value || null })} /></div>
          <div className="grid grid-cols-2 gap-3">
            {date('rehearsal_start', 'Rehearsals start')}
            {date('first_preview', 'First preview')}
            {date('press_night', 'Press night')}
            {date('closing', 'Closing')}
          </div>
          <Toggle checked={v.vat_registered} onChange={(vat_registered) => set({ vat_registered })} label="VAT registered" hint={v.vat_registered ? 'Budget is ex VAT' : 'Budget includes VAT'} />
          <div><Label>Contingency</Label><NumberInput value={v.contingency_pct} onChange={(contingency_pct) => set({ contingency_pct })} suffix="%" /></div>
        </Card>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={() => update.mutate({ id: show.id, patch: { status: show.status === 'active' ? 'archived' : 'active' } }, { onSuccess: () => nav('/') })}>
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
