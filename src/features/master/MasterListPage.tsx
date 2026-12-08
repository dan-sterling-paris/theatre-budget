import { useMemo, useRef, useState } from 'react'
import { Button, Card, cx, Empty, ErrorNote, Header, Page, Segmented, Sheet, Spinner } from '../../components/ui'
import { diffMaster, parseMasterCsv, TEMPLATE_CSV, toCsv, type MasterDiff, type ParseResult } from '../../csv/masterList'
import { useImportMaster, useMaster, useSetMasterActive } from '../../lib/api'
import type { MasterLine } from '../../lib/types'

const CALC = { fixed: 'Lump sum', qty_rate: 'Qty × rate', people: 'People' }

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  URL.revokeObjectURL(url)
}

export function MasterListPage() {
  const master = useMaster()
  const setActive = useSetMasterActive()
  const fileRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<{ file: string; parsed: ParseResult; diff: MasterDiff } | null>(null)
  const [showArchived, setShowArchived] = useState(false)

  const lines = master.data ?? []
  const visible = lines.filter((l) => showArchived || l.active)
  const byDept = useMemo(() => {
    const m = new Map<string, MasterLine[]>()
    for (const l of visible) m.set(l.department, [...(m.get(l.department) ?? []), l])
    return [...m]
  }, [visible])
  const archivedCount = lines.filter((l) => !l.active).length

  async function onFile(f: File | undefined) {
    if (!f) return
    const parsed = parseMasterCsv(await f.text())
    setPreview({ file: f.name, parsed, diff: diffMaster(lines, parsed.lines) })
    if (fileRef.current) fileRef.current.value = ''
  }

  return (
    <>
      <Header title="Master list" sub={`${lines.length - archivedCount} active lines`} back="/" />
      <Page className="space-y-4">
        <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        <div className="grid grid-cols-2 gap-2">
          <Button className="col-span-2" size="lg" onClick={() => fileRef.current?.click()}>Upload CSV</Button>
          <Button variant="secondary" onClick={() => download('master-list-template.csv', TEMPLATE_CSV)}>Template</Button>
          <Button variant="secondary" disabled={!lines.length} onClick={() => download('master-list.csv', toCsv(lines.filter((l) => l.active)))}>Export</Button>
        </div>
        <ErrorNote error={master.error || setActive.error} />

        {master.isLoading ? (
          <Spinner />
        ) : lines.length === 0 ? (
          <Empty title="Your master list is empty">
            Upload a CSV with at least <span className="font-mono">department</span> and <span className="font-mono">name</span> columns. Optional columns:{' '}
            <span className="font-mono">code, calc_type (fixed / qty_rate / people), unit, vat_rate, cashflow_phase, notes</span>. Download the template to see the format.
          </Empty>
        ) : (
          <>
            {byDept.map(([dept, ls]) => (
              <section key={dept}>
                <h2 className="mb-2 px-1 text-sm font-semibold text-zinc-700">{dept} <span className="font-normal text-zinc-400">· {ls.length}</span></h2>
                <Card className="divide-y divide-zinc-100 p-0">
                  {ls.map((l) => (
                    <div key={l.id} className={cx('flex items-center gap-3 px-4 py-3', !l.active && 'opacity-50')}>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm">{l.name}</div>
                        <div className="text-xs text-zinc-400">{[l.code, CALC[l.calc_type], l.unit && `per ${l.unit}`, `${l.default_vat_rate}% VAT`].filter(Boolean).join(' · ')}</div>
                      </div>
                      <button className="text-xs text-zinc-500" onClick={() => setActive.mutate({ id: l.id, active: !l.active })}>
                        {l.active ? 'Archive' : 'Restore'}
                      </button>
                    </div>
                  ))}
                </Card>
              </section>
            ))}
            {archivedCount > 0 && (
              <button className="w-full text-center text-sm text-zinc-400" onClick={() => setShowArchived(!showArchived)}>
                {showArchived ? 'Hide' : 'Show'} {archivedCount} archived
              </button>
            )}
          </>
        )}
      </Page>
      <ImportSheet preview={preview} onClose={() => setPreview(null)} />
    </>
  )
}

function ImportSheet({ preview, onClose }: { preview: { file: string; parsed: ParseResult; diff: MasterDiff } | null; onClose: () => void }) {
  const [mode, setMode] = useState<'merge' | 'replace'>('merge')
  const imp = useImportMaster()
  if (!preview) return null
  const { parsed, diff } = preview
  const nothing = !diff.added.length && !diff.changed.length && (mode === 'merge' || !diff.missing.length)

  return (
    <Sheet open onClose={onClose} title={`Import ${preview.file}`}>
      <div className="space-y-4 text-sm">
        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat n={diff.added.length} label="new" tone="text-emerald-600" />
          <Stat n={diff.changed.length} label="changed" tone="text-accent" />
          <Stat n={diff.unchanged.length} label="unchanged" tone="text-zinc-500" />
        </div>
        {diff.missing.length > 0 && (
          <div className="space-y-2">
            <div className="text-zinc-600">{diff.missing.length} current line{diff.missing.length === 1 ? ' is' : 's are'} not in this file.</div>
            <Segmented value={mode} onChange={setMode} options={[{ value: 'merge', label: 'Merge: keep them' }, { value: 'replace', label: 'Replace: archive them' }]} />
            <p className="text-xs text-zinc-400">Archived lines stay in shows that already use them.</p>
          </div>
        )}
        {parsed.errors.length > 0 && (
          <div className="max-h-32 overflow-y-auto rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
            {parsed.errors.map((e, i) => <div key={i}>Row {e.row}: {e.message}</div>)}
          </div>
        )}
        <details>
          <summary className="cursor-pointer text-zinc-500">See the changes</summary>
          <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto text-xs">
            {diff.added.map((l, i) => <li key={`a${i}`} className="text-emerald-700">+ {l.department} › {l.name}</li>)}
            {diff.changed.map((c) => <li key={c.existing.id} className="text-accent">✎ {c.next.department} › {c.next.name} <span className="text-zinc-400">({c.fields.join(', ')})</span></li>)}
            {mode === 'replace' && diff.missing.map((l) => <li key={l.id} className="text-red-600">− {l.department} › {l.name}</li>)}
          </ul>
        </details>
        <ErrorNote error={imp.error} />
        <Button size="lg" className="w-full" disabled={nothing || imp.isPending} onClick={() => imp.mutate({ diff, mode }, { onSuccess: onClose })}>
          {imp.isPending ? 'Importing…' : nothing ? 'Nothing to change' : 'Apply'}
        </Button>
      </div>
    </Sheet>
  )
}

function Stat({ n, label, tone }: { n: number; label: string; tone: string }) {
  return (
    <div className="rounded-xl bg-white py-3 ring-1 ring-zinc-200">
      <div className={cx('num text-2xl font-semibold', tone)}>{n}</div>
      <div className="text-xs text-zinc-500">{label}</div>
    </div>
  )
}
