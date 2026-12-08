import { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Button, Card, Header, Label, Page, Segmented, Sheet, TextInput } from '../../components/ui'
import { blankLine, useDeleteLine, useInsertLine, useRestoreLines, useUpdateLine } from '../../lib/api'
import { formatGBP } from '../../lib/money'
import type { BudgetLine } from '../../lib/types'
import { accountCodes } from '../../master/masterText'
import { CostEditor, draftOf, type Draft } from '../build/CostEditor'
import { departmentsOf, useShowCtx } from '../shows/context'

type Editing = { line: BudgetLine | null; draft: Draft; name: string; department: string }
type View = 'pre' | 'weekly' | 'total'

export function ReviewPage() {
  const { show, lines, totals, ttr } = useShowCtx()
  const { hash } = useLocation()
  const [editing, setEditing] = useState<Editing | null>(null)
  const [showSkipped, setShowSkipped] = useState(false)
  const [view, setView] = useState<View>('pre')
  const skipped = lines.filter((l) => l.decision === 'skip')
  const restore = useRestoreLines(show.current_version_id)
  const codes = useMemo(() => accountCodes(lines), [lines])
  const undecided = lines.filter((l) => l.decision === 'pending' || l.decision === 'later').length

  useEffect(() => {
    if (hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: 'start' })
  }, [hash])

  const open = (line: BudgetLine) => setEditing({ line, draft: draftOf(line), name: line.name, department: line.department })
  const openNew = (department: string) => setEditing({ line: null, draft: draftOf(blankLine(show.current_version_id!, department)), name: '', department })
  const pick = (x: { pre: number; weekly: number; budget: number }) => (view === 'pre' ? x.pre : view === 'weekly' ? x.weekly : x.budget)

  return (
    <>
      <Header title="Budget" sub={`${show.title}${undecided ? ` · ${undecided} still to decide` : ''}`} back=".." right={<Button variant="ghost" onClick={() => openNew('')}>+ Line</Button>} />
      <Page className="space-y-4">
        <Segmented value={view} onChange={setView} options={[{ value: 'pre', label: 'Pre-production' }, { value: 'weekly', label: 'Weekly running' }, { value: 'total', label: 'Whole run' }]} />

        {totals.departments.map((d) => (
          <section key={d.department} id={d.department} className="scroll-mt-16">
            <div className="mb-2 flex items-baseline justify-between px-1">
              <h2 className="text-sm font-semibold text-zinc-700"><span className="num font-normal text-zinc-400">{codes.dept.get(d.department)}</span> {d.department}</h2>
              <span className="num text-sm text-zinc-500">{formatGBP(pick(d), true)}</span>
            </div>
            <Card className="divide-y divide-zinc-100 p-0">
              {d.lines.map((lt) => (
                <button key={lt.line.id} onClick={() => open(lt.line)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-zinc-50">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm"><span className="num mr-2 text-[11px] text-zinc-400">{codes.line.get(lt.line.id)}</span>{lt.line.name}</div>
                    <div className="num truncate text-xs text-zinc-400">
                      {lt.line.decision !== 'include' ? 'not budgeted' : view === 'total'
                        ? lt.actual > 0 ? <>spent {formatGBP(lt.actual, true)} · <span className={lt.remaining < 0 ? 'text-red-600' : ''}>{formatGBP(lt.remaining, true)} left</span></> : 'nothing spent'
                        : view === 'pre'
                          ? lt.pre ? `${lt.line.pre_qty} × ${formatGBP(lt.line.pre_rate_pence)} × ${lt.b.preX} = ${formatGBP(lt.b.pre.parts.pay)}${lt.pre !== lt.b.pre.parts.pay ? ` + ${formatGBP(lt.pre - lt.b.pre.parts.pay)} ${lt.line.wages ? 'on-costs' : 'VAT'}` : ''}` : '—'
                          : lt.weekly ? `${lt.line.run_qty} × ${formatGBP(lt.line.run_rate_pence)}${lt.line.run_x !== 1 ? ` × ${lt.line.run_x}` : ''} = ${formatGBP(lt.b.week.parts.pay)}${lt.weekly !== lt.b.week.parts.pay ? ` + ${formatGBP(lt.weekly - lt.b.week.parts.pay)} ${lt.line.wages ? 'on-costs' : 'VAT'}` : ''} /wk` : '—'}
                    </div>
                  </div>
                  <div className={`num text-sm font-medium ${pick(lt) ? '' : 'text-zinc-300'}`}>{formatGBP(pick(lt), true)}</div>
                </button>
              ))}
              <button onClick={() => openNew(d.department)} className="w-full px-4 py-3 text-left text-sm text-accent">+ Add a line to {d.department}</button>
            </Card>
          </section>
        ))}

        <Card className="num space-y-1 text-sm">
          <Row label="Pre-production" value={totals.preSubtotal} />
          <Row label={`Contingency (${show.contingency_pct}%)`} value={totals.contingency} />
          <Row label="Pre-production total" value={totals.preTotal} strong />
          <Row label="Weekly running costs" value={totals.weekly} strong />
          <Row label={`Capitalisation (+ ${show.reserve_weeks} weeks running)`} value={totals.capitalisation} />
          {ttr.enabled && <Row label={`Theatre Tax Relief (est. ${ttr.rate}%)`} value={-ttr.credit} />}
          {ttr.enabled && <Row label="Capitalisation after TTR" value={totals.capitalisation - ttr.credit} strong />}
          <div className="flex justify-between border-t border-zinc-100 pt-2 text-base font-semibold"><span>Whole run ({totals.runningWeeks} running weeks)</span><span>{formatGBP(totals.total)}</span></div>
          <div className="text-xs text-zinc-400">{show.vat_registered ? 'Ex VAT' : 'Inc VAT'}</div>
        </Card>

        {skipped.length > 0 && (
          <div>
            <button onClick={() => setShowSkipped(!showSkipped)} className="px-1 text-sm text-zinc-500">
              {showSkipped ? '▾' : '▸'} Not needed ({skipped.length})
            </button>
            {showSkipped && (
              <Card className="mt-2 divide-y divide-zinc-100 p-0">
                <button onClick={() => restore.mutate(skipped.map((l) => l.id))} disabled={restore.isPending} className="w-full px-4 py-3 text-left text-sm font-medium text-accent">
                  ↺ Put all {skipped.length} back in the deck
                </button>
                {skipped.map((l) => (
                  <button key={l.id} onClick={() => open(l)} className="flex w-full justify-between gap-3 px-4 py-3 text-left text-sm text-zinc-500">
                    <span className="truncate">{l.department} › {l.name}</span>
                    {l.skipped_by_company && <span className="shrink-0 text-xs text-accent">covered by company</span>}
                  </button>
                ))}
              </Card>
            )}
          </div>
        )}
      </Page>

      <LineSheet editing={editing} setEditing={setEditing} departments={departmentsOf(lines)} />
    </>
  )
}

function Row({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return <div className={`flex justify-between ${strong ? 'font-medium text-zinc-900' : 'text-zinc-600'}`}><span>{label}</span><span>{formatGBP(value)}</span></div>
}

function LineSheet({ editing, setEditing, departments }: { editing: Editing | null; setEditing: (e: Editing | null) => void; departments: string[] }) {
  const { show, settings, expenses, quickAdd } = useShowCtx()
  const update = useUpdateLine(show.current_version_id)
  const insert = useInsertLine(show.current_version_id)
  const del = useDeleteLine(show.current_version_id)
  if (!editing) return null
  const { line, draft } = editing
  const close = () => setEditing(null)
  const isNew = !line
  const spent = line ? expenses.filter((e) => e.budget_line_id === line.id).length : 0
  const valid = editing.name.trim() && editing.department.trim()

  async function save(decision: BudgetLine['decision'] = 'include') {
    const patch = { ...draft, name: editing!.name.trim(), department: editing!.department.trim(), decision, skipped_by_company: false, decided_at: new Date().toISOString() }
    if (isNew) await insert.mutateAsync({ ...blankLine(show.current_version_id!, patch.department), ...patch })
    else update.mutate({ id: line.id, patch })
    close()
  }

  return (
    <Sheet open onClose={close} title={isNew ? 'New line' : line.name}>
      <div className="space-y-4">
        {(isNew || line.source !== 'master') && (
          <div className="grid gap-3">
            <div>
              <Label>Name</Label>
              <TextInput autoFocus={isNew} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            </div>
            <div>
              <Label>Department</Label>
              <TextInput list="depts" value={editing.department} onChange={(e) => setEditing({ ...editing, department: e.target.value })} />
              <datalist id="depts">{departments.map((d) => <option key={d} value={d} />)}</datalist>
            </div>
          </div>
        )}
        {line?.decision === 'skip' && (
          <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
            {line.skipped_by_company ? 'Not budgeted: a named person in the company list covers this.' : 'You marked this as not needed.'} Saving adds it back into the budget.
          </div>
        )}
        <CostEditor draft={draft} onChange={(p) => setEditing({ ...editing, draft: { ...draft, ...p } })} settings={settings} show={show} />
        <Button size="lg" className="w-full" disabled={!valid} onClick={() => save('include')}>
          {line?.decision === 'include' ? 'Save' : 'Add to budget'}
        </Button>
        {line && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => { close(); quickAdd(line.id) }}>Log spend</Button>
            {line.decision === 'include' && <Button variant="secondary" className="flex-1" onClick={() => save('skip')}>Not needed</Button>}
            {line.source === 'custom' && (
              <Button
                variant="danger"
                className="flex-1"
                onClick={() => {
                  if (confirm(spent ? `Delete this line? ${spent} expense(s) will become unallocated.` : 'Delete this line?')) {
                    del.mutate(line.id)
                    close()
                  }
                }}
              >
                Delete
              </Button>
            )}
          </div>
        )}
      </div>
    </Sheet>
  )
}
