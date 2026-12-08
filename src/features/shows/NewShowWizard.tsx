import { AnimatePresence, motion, type PanInfo } from 'motion/react'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { parseCompany } from '../../company/company'
import { Button, Chips, ErrorNote, Header, Label, NumberInput, ProgressBar, TextInput, cx } from '../../components/ui'
import { useCreateShow, useMaster, useSettings, type ShowInput } from '../../lib/api'
import { weeksBetween } from '../../lib/dates'
import { CompanyField } from '../company/CompanyPage'

const SCALES = ['Fringe', 'Small-scale', 'Mid-scale', 'Touring', 'West End', 'Amateur', 'Schools']

export function NewShowWizard() {
  const nav = useNavigate()
  const master = useMaster()
  const settings = useSettings()
  const create = useCreateShow()
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [v, setV] = useState<ShowInput>({
    title: '', scale: null, venue: null, vat_registered: true, rehearsal_start: null, first_preview: null,
    press_night: null, closing: null, contingency_pct: 10, company_text: '',
  })
  const set = (p: Partial<ShowInput>) => setV((o) => ({ ...o, ...p }))
  const dateInput = (k: 'rehearsal_start' | 'first_preview' | 'press_night' | 'closing', label: string) => (
    <div>
      <Label>{label}</Label>
      <TextInput type="date" value={v[k] ?? ''} onChange={(e) => set({ [k]: e.target.value || null })} />
    </div>
  )
  const weeks = weeksBetween(v.rehearsal_start, v.closing)
  const people = parseCompany(v.company_text).length
  const masterCount = master.data?.filter((m) => m.active).length ?? 0

  const steps: { title: string; sub?: string; body: ReactNode; canNext?: boolean }[] = [
    {
      title: "What's the show called?",
      canNext: v.title.trim().length > 0,
      body: <TextInput autoFocus placeholder="Show title" value={v.title} onChange={(e) => set({ title: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && v.title.trim() && go(1)} />,
    },
    { title: 'What scale is it?', body: <Chips options={SCALES} value={v.scale} onChange={(scale) => set({ scale })} /> },
    { title: 'Where is it?', sub: 'Venue, or "Tour" for a tour.', body: <TextInput placeholder="Venue" value={v.venue ?? ''} onChange={(e) => set({ venue: e.target.value || null })} /> },
    {
      title: 'Key dates',
      sub: 'Optional. Rehearsals → closing sets the default weeks on people lines.',
      body: (
        <div className="grid grid-cols-2 gap-3">
          {dateInput('rehearsal_start', 'Rehearsals start')}
          {dateInput('first_preview', 'First preview')}
          {dateInput('press_night', 'Press night')}
          {dateInput('closing', 'Closing')}
          {weeks && <div className="col-span-2 text-sm text-zinc-500">{weeks} weeks from rehearsals to closing.</div>}
        </div>
      ),
    },
    {
      title: 'Is the production VAT registered?',
      sub: 'If it is, VAT is reclaimed, so the budget is ex VAT. If not, VAT is a cost and the budget includes it.',
      body: (
        <div className="grid grid-cols-2 gap-3">
          {[true, false].map((b) => (
            <button
              key={String(b)}
              onClick={() => { set({ vat_registered: b }); go(1) }}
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
      sub: 'Added on top of the budgeted lines.',
      body: (
        <div className="space-y-3">
          <Chips options={['0%', '5%', '7.5%', '10%', '15%']} value={`${v.contingency_pct}%`} onChange={(c) => set({ contingency_pct: Number(c.replace('%', '')) })} />
          <NumberInput value={v.contingency_pct} onChange={(contingency_pct) => set({ contingency_pct })} suffix="%" />
        </div>
      ),
    },
    {
      title: "Who's in the company?",
      sub: 'Optional, and you can add people later. Each person gets their own card for setting their fee.',
      body: <CompanyField value={v.company_text} onChange={(company_text) => set({ company_text })} rows={8} />,
    },
    {
      title: 'Ready to build',
      body: (
        <div className="space-y-3 text-sm">
          <Summary k="Show" v={v.title} />
          <Summary k="Scale" v={v.scale ?? '–'} />
          <Summary k="Venue" v={v.venue ?? '–'} />
          <Summary k="VAT" v={v.vat_registered ? 'Registered (ex VAT)' : 'Not registered (inc VAT)'} />
          <Summary k="Contingency" v={`${v.contingency_pct}%`} />
          <Summary k="Cards to go through" v={`${masterCount} from master list${people ? ` + ${people} people` : ''}`} />
          {masterCount === 0 && <p className="rounded-xl bg-amber-50 p-3 text-amber-800">Your master list is empty. Upload it later and add its lines from the show settings.</p>}
          <ErrorNote error={create.error} />
        </div>
      ),
    },
  ]
  const last = step === steps.length - 1
  const cur = steps[step]

  function go(d: number) {
    const next = step + d
    if (next < 0) return nav('/')
    if (next >= steps.length) return
    if (d > 0 && cur.canNext === false) return
    setDir(d)
    setStep(next)
  }

  async function finish() {
    if (!master.data || !settings.data) return
    const show = await create.mutateAsync({ input: { ...v, title: v.title.trim() }, master: master.data, settings: settings.data })
    nav(`/show/${show.id}/build`, { replace: true })
  }

  function onDragEnd(_: unknown, info: PanInfo) {
    if (info.offset.x < -90) go(1)
    else if (info.offset.x > 90) go(-1)
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <Header title="New show" back="/" sub={`Step ${step + 1} of ${steps.length}`} />
      <div className="mx-auto w-full max-w-md px-4 pt-3"><ProgressBar value={step + 1} max={steps.length} tone="accent" /></div>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col overflow-hidden px-4 pb-6 pt-6">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div
            key={step}
            custom={dir}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.4}
            onDragEnd={onDragEnd}
            variants={{
              enter: (d: number) => ({ x: d * 80, opacity: 0 }),
              center: { x: 0, opacity: 1 },
              exit: (d: number) => ({ x: d * -80, opacity: 0 }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.2 }}
            className="flex-1"
          >
            <h2 className="text-2xl font-semibold tracking-tight">{cur.title}</h2>
            {cur.sub && <p className="mt-1 text-sm text-zinc-500">{cur.sub}</p>}
            <div className="mt-6">{cur.body}</div>
          </motion.div>
        </AnimatePresence>
        <div className="mt-6 grid grid-cols-[auto_1fr] gap-3">
          <Button variant="ghost" size="lg" onClick={() => go(-1)}>{step === 0 ? 'Cancel' : 'Back'}</Button>
          {last ? (
            <Button size="lg" onClick={finish} disabled={create.isPending || !master.data || !settings.data}>{create.isPending ? 'Creating…' : 'Start swiping →'}</Button>
          ) : (
            <Button size="lg" onClick={() => go(1)} disabled={cur.canNext === false}>{step >= 1 && step <= 6 && isBlank(step, v) ? 'Skip' : 'Next'}</Button>
          )}
        </div>
      </main>
    </div>
  )
}

function isBlank(step: number, v: ShowInput) {
  if (step === 1) return !v.scale
  if (step === 2) return !v.venue
  if (step === 3) return !v.rehearsal_start && !v.first_preview && !v.press_night && !v.closing
  if (step === 6) return !v.company_text.trim()
  return false
}

function Summary({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-4 border-b border-zinc-100 pb-2"><span className="text-zinc-500">{k}</span><span className="text-right font-medium">{v}</span></div>
}
