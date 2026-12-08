import { useEffect, useMemo, useState } from 'react'
import { Button, Card, cx, ErrorNote, Header, Page, Spinner } from '../../components/ui'
import { useMaster, useSaveMasterText, useSetMasterTtr, useSetMasterWages } from '../../lib/api'
import { accountCodes, diffMasterText, masterToText, parseMasterText } from '../../master/masterText'

const PLACEHOLDER = `Fees:
Director
Set & Costume Designer
Lighting Designer

Salaries:
Cast / Principals
Stage Manager

Theatre, Theatre Rental
Press & Marketing, Printed Materials`

export function MasterListPage() {
  const master = useMaster()
  const save = useSaveMasterText()
  const setWages = useSetMasterWages()
  const setTtr = useSetMasterTtr()
  const current = useMemo(() => masterToText(master.data ?? []), [master.data])
  const [text, setText] = useState('')
  const [mode, setMode] = useState<'edit' | 'view'>('edit')
  useEffect(() => {
    setText(current)
    if (current) setMode('view')
  }, [current])

  const parsed = useMemo(() => parseMasterText(text), [text])
  const diff = useMemo(() => diffMasterText(master.data ?? [], parsed.lines), [master.data, parsed.lines])
  const dirty = text.trim() !== current.trim()
  const active = (master.data ?? []).filter((m) => m.active)
  const codes = useMemo(() => accountCodes(active), [active])
  const byDept = useMemo(() => {
    const m = new Map<string, typeof active>()
    for (const l of active) m.set(l.department, [...(m.get(l.department) ?? []), l])
    return [...m]
  }, [active])

  if (master.isLoading) return <Spinner />

  return (
    <>
      <Header
        title="Master list"
        sub={`${active.length} lines · ${byDept.length} departments`}
        back="/"
        right={active.length > 0 && <Button variant="ghost" onClick={() => setMode(mode === 'edit' ? 'view' : 'edit')}>{mode === 'edit' ? 'Done' : 'Edit'}</Button>}
      />
      <Page className="space-y-4">
        <ErrorNote error={master.error || save.error || setWages.error} />
        {mode === 'edit' ? (
          <>
            <p className="px-1 text-sm text-zinc-500">
              Paste or type your lines. Write <span className="font-mono">Department, Name</span> on each line, or put a <span className="font-mono">Department:</span> heading above a group of names. Codes are generated for you.
            </p>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={16}
              spellCheck={false}
              placeholder={PLACEHOLDER}
              className="w-full rounded-2xl bg-white p-4 font-mono text-[14px] leading-6 ring-1 ring-zinc-200 outline-none placeholder:text-zinc-300 focus:ring-2 focus:ring-accent"
            />
            {parsed.errors.length > 0 && (
              <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                {parsed.errors.slice(0, 5).map((e) => <div key={e.line}>Line {e.line} “{e.text}”: {e.message}</div>)}
                {parsed.errors.length > 5 && <div>…and {parsed.errors.length - 5} more</div>}
              </div>
            )}
            {dirty && (
              <Card className="space-y-1 text-sm">
                <div className="font-medium">When you save</div>
                {diff.added.length > 0 && <p className="text-emerald-700">+ {diff.added.length} new line{diff.added.length === 1 ? '' : 's'}</p>}
                {diff.removed.length > 0 && <p className="text-red-600">− {diff.removed.length} removed (archived; shows that use them keep them): {diff.removed.slice(0, 6).map((r) => r.name).join(', ')}{diff.removed.length > 6 ? '…' : ''}</p>}
                <p className="text-zinc-500">{parsed.lines.length} lines in {new Set(parsed.lines.map((l) => l.department)).size} departments</p>
              </Card>
            )}
            <Button size="lg" className="w-full" disabled={!dirty || save.isPending || parsed.lines.length === 0} onClick={() => save.mutate(diff, { onSuccess: () => setMode('view') })}>
              {save.isPending ? 'Saving…' : 'Save master list'}
            </Button>
          </>
        ) : (
          <>
            {byDept.map(([dept, ls]) => (
              <section key={dept}>
                <h2 className="mb-2 px-1 text-sm font-semibold text-zinc-700"><span className="num font-normal text-zinc-400">{codes.dept.get(dept)}</span> {dept}</h2>
                <Card className="divide-y divide-zinc-100 p-0">
                  {ls.map((l) => (
                    <div key={l.id} className="flex items-center gap-3 px-4 py-2.5">
                      <span className="num w-16 shrink-0 text-xs text-zinc-400">{codes.line.get(l.id)}</span>
                      <span className="min-w-0 flex-1 truncate text-sm">{l.name}</span>
                      <button
                        onClick={() => setWages.mutate({ id: l.id, wages: !l.wages })}
                        className={cx('shrink-0 rounded-full px-2.5 py-1 text-[11px] ring-1', l.wages ? 'bg-accent-soft text-accent ring-indigo-200' : 'text-zinc-400 ring-zinc-200')}
                        title="Wages lines add holiday pay, NI and pension"
                      >
                        {l.wages ? 'Wages' : 'Cost'}
                      </button>
                      <button
                        onClick={() => setTtr.mutate({ id: l.id, ttr: !l.ttr })}
                        className={cx('w-11 shrink-0 rounded-full py-1 text-[11px] ring-1', l.ttr ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'text-zinc-300 ring-zinc-200')}
                        title="Counts towards Theatre Tax Relief by default"
                      >
                        {l.ttr ? 'TTR' : '–'}
                      </button>
                    </div>
                  ))}
                </Card>
              </section>
            ))}
            <p className="px-1 text-xs text-zinc-400">Tap Wages/Cost to switch whether a line adds holiday pay, NI and pension. Tap TTR to set whether it counts towards Theatre Tax Relief. These are the defaults for new shows.</p>
          </>
        )}
      </Page>
    </>
  )
}
