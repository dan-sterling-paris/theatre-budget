import { useMemo, useState } from 'react'
import { Button, cx, Sheet, TextInput } from '../../components/ui'
import { missingMasterLines, useAddMasterLines, useMaster, useRestoreLines } from '../../lib/api'
import { formatGBP } from '../../lib/money'
import { accountCodes } from '../../master/masterText'
import { useShowCtx } from '../shows/context'

/** Every line in the show: jump to any of them, or bring lines back into the deck. */
export function LinePicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (id: string) => void }) {
  const { show, lines, totals } = useShowCtx()
  const master = useMaster()
  const restore = useRestoreLines(show.current_version_id)
  const addLines = useAddMasterLines()
  const [q, setQ] = useState('')
  const codes = useMemo(() => accountCodes(lines), [lines])
  const budgetById = useMemo(() => new Map(totals.departments.flatMap((d) => d.lines.map((l) => [l.line.id, l.budget] as const))), [totals])
  const skipped = lines.filter((l) => l.decision === 'skip')
  const missing = master.data ? missingMasterLines(master.data, lines) : []
  const needle = q.trim().toLowerCase()
  const shown = needle ? lines.filter((l) => `${codes.line.get(l.id)} ${l.department} ${l.name}`.toLowerCase().includes(needle)) : lines
  const depts = [...new Set(shown.map((l) => l.department))]

  return (
    <Sheet open={open} onClose={onClose} title="Lines">
      <div className="space-y-3">
        {(skipped.length > 0 || missing.length > 0) && (
          <div className="grid gap-2">
            {skipped.length > 0 && (
              <Button variant="secondary" disabled={restore.isPending} onClick={() => restore.mutate(skipped.map((l) => l.id))}>
                ↺ Bring back {skipped.length} not-needed line{skipped.length === 1 ? '' : 's'}
              </Button>
            )}
            {missing.length > 0 && (
              <Button variant="secondary" disabled={addLines.isPending} onClick={() => addLines.mutate({ show, add: missing })}>
                + Add {missing.length} new master-list line{missing.length === 1 ? '' : 's'}
              </Button>
            )}
          </div>
        )}
        <TextInput placeholder="Find a line…" value={q} onChange={(e) => setQ(e.target.value)} />
        <p className="px-1 text-xs text-zinc-500">Tap a line to budget it now.</p>
        <div className="space-y-3">
          {depts.map((d) => (
            <section key={d}>
              <div className="mb-1 px-1 text-xs font-semibold text-zinc-600"><span className="num font-normal text-zinc-400">{codes.dept.get(d)}</span> {d}</div>
              <div className="divide-y divide-zinc-100 rounded-2xl bg-white ring-1 ring-zinc-200">
                {shown.filter((l) => l.department === d).map((l) => (
                  <div key={l.id} className="flex items-center">
                    <button onClick={() => { onPick(l.id); onClose() }} className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2.5 text-left active:bg-zinc-50">
                      <span className="num w-16 shrink-0 text-[11px] text-zinc-400">{codes.line.get(l.id)}</span>
                      <span className={cx('min-w-0 flex-1 truncate text-sm', l.decision === 'skip' && 'text-zinc-400')}>{l.name}</span>
                      <Status decision={l.decision} amount={budgetById.get(l.id) ?? 0} />
                    </button>
                    {l.decision === 'skip' && (
                      <button aria-label={`Bring back ${l.name}`} title="Back into the deck" className="h-10 w-10 shrink-0 text-accent" onClick={() => restore.mutate([l.id])}>↺</button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </Sheet>
  )
}

function Status({ decision, amount }: { decision: string; amount: number }) {
  const map: Record<string, [string, string]> = {
    pending: ['To do', 'bg-accent-soft text-accent'],
    later: ['Later', 'bg-amber-50 text-amber-700'],
    include: [formatGBP(amount, true), 'bg-emerald-50 text-emerald-700'],
    skip: ['Not needed', 'bg-zinc-100 text-zinc-500'],
  }
  const [label, cls] = map[decision]
  return <span className={cx('num shrink-0 rounded-full px-2 py-0.5 text-[11px]', cls)}>{label}</span>
}
