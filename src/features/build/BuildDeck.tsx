import { AnimatePresence, motion, useMotionValue, useTransform, type PanInfo } from 'motion/react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { lineBreakdown } from '../../calc/lineCost'
import { Button, cx, Empty, Header, ProgressBar } from '../../components/ui'
import { missingMasterLines, useAddMasterLines, useMaster, useRestoreLines, useUpdateLine } from '../../lib/api'
import { formatGBP } from '../../lib/money'
import type { BudgetLine, Decision } from '../../lib/types'
import { useShowCtx } from '../shows/context'
import { CostEditor, draftOf, type Draft } from './CostEditor'
import { LinePicker } from './LinePicker'

type Dir = 'right' | 'left' | 'up'
const THRESHOLD = 110
const EXIT = { right: { x: 600, y: 0, rotate: 20 }, left: { x: -600, y: 0, rotate: -20 }, up: { x: 0, y: -700, rotate: 0 } }

export function BuildDeck() {
  const { show, lines } = useShowCtx()
  const update = useUpdateLine(show.current_version_id)
  const [exitDir, setExitDir] = useState<Dir>('left')
  const [editing, setEditing] = useState<Draft | null>(null)
  const [undo, setUndo] = useState<{ id: string; decision: Decision; skipped_by_company: boolean }[]>([])
  // During the "later" pass, lines parked again go to the back of the queue.
  const [bumped, setBumped] = useState<string[]>([])
  // A line picked from the list jumps the queue and opens straight into the cost editor.
  const [focusId, setFocusId] = useState<string | null>(null)
  const [picker, setPicker] = useState(false)

  const pending = lines.filter((l) => l.decision === 'pending')
  const later = lines.filter((l) => l.decision === 'later')
  const laterPass = pending.length === 0
  const deck = useMemo(() => {
    if (!laterPass) return pending
    return [...later].sort((a, b) => bumped.indexOf(a.id) - bumped.indexOf(b.id))
  }, [laterPass, pending, later, bumped])
  const current: BudgetLine | undefined = (focusId ? lines.find((l) => l.id === focusId) : undefined) ?? deck[0]

  const decided = lines.filter((l) => l.decision === 'include' || l.decision === 'skip').length
  const deptLines = current ? lines.filter((l) => l.department === current.department) : []
  const deptDone = deptLines.filter((l) => l.decision === 'include' || l.decision === 'skip').length

  const decide = useCallback(
    (line: BudgetLine, dir: Dir, draft?: Draft) => {
      const decision: Decision = dir === 'right' ? 'include' : dir === 'left' ? 'skip' : 'later'
      setExitDir(dir)
      setEditing(null)
      setFocusId(null)
      setUndo((u) => [...u.slice(-19), { id: line.id, decision: line.decision, skipped_by_company: line.skipped_by_company }])
      if (laterPass && decision === 'later' && line.decision === 'later') {
        setBumped((b) => [...b.filter((id) => id !== line.id), line.id])
        return
      }
      update.mutate({ id: line.id, patch: { ...draft, decision, skipped_by_company: false, decided_at: new Date().toISOString() } })
    },
    [update, laterPass],
  )

  const undoLast = useCallback(() => {
    const last = undo.at(-1)
    if (!last) return
    setUndo((u) => u.slice(0, -1))
    setEditing(null)
    setFocusId(null)
    setExitDir('left')
    setBumped((b) => b.filter((id) => id !== last.id))
    update.mutate({ id: last.id, patch: { decision: last.decision, skipped_by_company: last.skipped_by_company } })
  }, [undo, update])

  const swipe = useCallback(
    (dir: Dir) => {
      if (!current) return
      if (dir === 'right') setEditing(draftOf(current))
      else decide(current, dir)
    },
    [current, decide],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (editing || (e.target as HTMLElement).closest('input,textarea')) return
      if (e.key === 'ArrowRight') swipe('right')
      else if (e.key === 'ArrowLeft') swipe('left')
      else if (e.key === 'ArrowUp') swipe('up')
      else if (e.key === 'z' || e.key === 'Backspace') undoLast()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [swipe, undoLast, editing])

  function pick(id: string) {
    const line = lines.find((l) => l.id === id)
    if (!line) return
    setFocusId(id)
    setEditing(draftOf(line))
  }

  if (!lines.length) {
    return (
      <>
        <Header title="Build budget" back=".." />
        <Empty
          title="No lines to go through yet"
          action={
            <div className="flex flex-col gap-2">
              <Link to="/master"><Button>Paste in your master list</Button></Link>
              <Link to="../company"><Button variant="secondary">Add the company</Button></Link>
            </div>
          }
        >
          Paste in your master list, or write the company list, and every line becomes a card here.
        </Empty>
      </>
    )
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <Header
        title="Build budget"
        back=".."
        sub={current ? `${decided} of ${lines.length} decided${laterPass ? ' · parked lines' : ''}` : 'All done'}
        right={
          <div className="flex">
            <button onClick={() => setPicker(true)} className="h-10 rounded-full px-3 text-sm text-accent">☰ Lines</button>
            <button onClick={undoLast} disabled={!undo.length} className="h-10 rounded-full px-3 text-sm text-zinc-600 disabled:opacity-30">↶ Undo</button>
          </div>
        }
      />
      <div className="mx-auto w-full max-w-2xl px-4 pt-3">
        <ProgressBar value={decided} max={lines.length} tone="accent" />
      </div>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-24 pt-4">
        {!current ? (
          <DoneCard onPick={() => setPicker(true)} />
        ) : (
          <>
            <div className="mb-2 flex items-center justify-between text-xs text-zinc-500">
              <span className="font-medium text-zinc-700">{current.department}</span>
              {focusId ? (
                <button className="text-accent" onClick={() => { setFocusId(null); setEditing(null) }}>Back to the deck</button>
              ) : (
                <span>{deptDone} of {deptLines.length} in department</span>
              )}
            </div>
            <div className="relative flex-1">
              <AnimatePresence initial={false} custom={exitDir}>
                <SwipeCard
                  key={current.id}
                  line={current}
                  editing={editing}
                  onEdit={setEditing}
                  onSwipe={swipe}
                  onSave={(d) => decide(current, 'right', d)}
                  exitDir={exitDir}
                />
              </AnimatePresence>
            </div>
            {!editing && (
              <div className="mt-5 grid grid-cols-3 gap-3">
                <DeckButton label="Not needed" icon="✕" tone="red" onClick={() => swipe('left')} />
                <DeckButton label="Later" icon="↑" tone="amber" onClick={() => swipe('up')} />
                <DeckButton label="Budget it" icon="✓" tone="green" onClick={() => swipe('right')} />
              </div>
            )}
            {!editing && <p className="mt-3 hidden text-center text-xs text-zinc-400 sm:block">Keys: ← not needed · ↑ later · → budget it · Z undo</p>}
          </>
        )}
      </main>
      <LinePicker open={picker} onClose={() => setPicker(false)} onPick={pick} />
    </div>
  )
}

function DoneCard({ onPick }: { onPick: () => void }) {
  const { totals, show, lines } = useShowCtx()
  const master = useMaster()
  const restore = useRestoreLines(show.current_version_id)
  const addLines = useAddMasterLines()
  const skipped = lines.filter((l) => l.decision === 'skip')
  const missing = master.data ? missingMasterLines(master.data, lines) : []
  return (
    <div className="flex flex-1 flex-col items-center justify-center text-center">
      <div className="mb-3 text-4xl">🎭</div>
      <h2 className="text-xl font-semibold">Every line decided</h2>
      <p className="mt-1 text-sm text-zinc-500">
        {totals.departments.reduce((a, d) => a + d.lines.length, 0)} lines budgeted · {formatGBP(totals.total, true)} including contingency
      </p>
      <div className="mt-6 flex w-full flex-col gap-2">
        <Link to="../review"><Button size="lg" className="w-full">Review the budget</Button></Link>
        {skipped.length > 0 && (
          <Button variant="secondary" size="lg" className="w-full" disabled={restore.isPending} onClick={() => restore.mutate(skipped.map((l) => l.id))}>
            ↺ Bring back not-needed ({skipped.length})
          </Button>
        )}
        {missing.length > 0 && (
          <Button variant="secondary" size="lg" className="w-full" disabled={addLines.isPending} onClick={() => addLines.mutate({ show, add: missing })}>
            + Add new master-list lines ({missing.length})
          </Button>
        )}
        <Button variant="ghost" size="lg" className="w-full" onClick={onPick}>Pick a line to change</Button>
      </div>
    </div>
  )
}

function SwipeCard({
  line, editing, onEdit, onSwipe, onSave, exitDir,
}: {
  line: BudgetLine
  editing: Draft | null
  onEdit: (d: Draft | null) => void
  onSwipe: (d: Dir) => void
  onSave: (d: Draft) => void
  exitDir: Dir
}) {
  const { settings, show } = useShowCtx()
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const rotate = useTransform(x, [-250, 250], [-14, 14])
  const yes = useTransform(x, [20, THRESHOLD], [0, 1])
  const no = useTransform(x, [-THRESHOLD, -20], [1, 0])
  const up = useTransform(y, [-THRESHOLD, -20], [1, 0])

  function onDragEnd(_: unknown, info: PanInfo) {
    const { offset, velocity } = info
    if (offset.x > THRESHOLD || velocity.x > 600) onSwipe('right')
    else if (offset.x < -THRESHOLD || velocity.x < -600) onSwipe('left')
    else if (offset.y < -THRESHOLD || velocity.y < -600) onSwipe('up')
  }

  const existing = line.pre_rate_pence > 0 || line.run_rate_pence > 0 ? lineBreakdown(line, settings, show).total : 0

  return (
    <motion.div
      className="absolute inset-0"
      style={{ x, y, rotate }}
      drag={!editing}
      dragSnapToOrigin
      dragElastic={0.9}
      onDragEnd={onDragEnd}
      initial={{ scale: 0.95, opacity: 0, y: 12 }}
      animate={{ scale: 1, opacity: 1, y: 0, x: 0 }}
      custom={exitDir}
      variants={{ exit: (d: Dir) => ({ ...EXIT[d], opacity: 0, transition: { duration: 0.28 } }) }}
      exit="exit"
      transition={{ type: 'spring', stiffness: 400, damping: 32 }}
    >
      <div className={cx('relative flex h-full flex-col overflow-hidden rounded-3xl bg-white shadow-lg ring-1 ring-zinc-200', !editing && 'cursor-grab active:cursor-grabbing')}>
        {!editing && (
          <>
            <motion.div style={{ opacity: yes }} className="pointer-events-none absolute left-5 top-5 z-10 rotate-[-10deg] rounded-lg border-2 border-emerald-500 px-2 py-1 text-sm font-bold text-emerald-600">BUDGET IT</motion.div>
            <motion.div style={{ opacity: no }} className="pointer-events-none absolute right-5 top-5 z-10 rotate-[10deg] rounded-lg border-2 border-red-500 px-2 py-1 text-sm font-bold text-red-600">NOT NEEDED</motion.div>
            <motion.div style={{ opacity: up }} className="pointer-events-none absolute left-1/2 top-5 z-10 -translate-x-1/2 rounded-lg border-2 border-amber-500 px-2 py-1 text-sm font-bold text-amber-600">LATER</motion.div>
          </>
        )}

        {editing ? (
          <div className="flex h-full flex-col">
            <div className="border-b border-zinc-100 px-5 pb-3 pt-4">
              <div className="text-xs text-zinc-500">{line.department}</div>
              <div className="text-lg font-semibold leading-tight">{line.name}</div>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              <CostEditor draft={editing} onChange={(p) => onEdit({ ...editing, ...p })} settings={settings} show={show} autoFocus />
            </div>
            <div className="grid grid-cols-[auto_1fr] gap-2 border-t border-zinc-100 p-3">
              <Button variant="ghost" onClick={() => onEdit(null)}>Back</Button>
              <Button size="lg" onClick={() => onSave(editing)}>Save & next →</Button>
            </div>
          </div>
        ) : (
          <div className="flex h-full select-none flex-col justify-between p-6">
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs text-zinc-600">{line.department}</span>
              {line.source === 'company' && <span className="rounded-full bg-accent-soft px-3 py-1 text-xs text-accent">From company list</span>}
              {line.decision === 'later' && <span className="rounded-full bg-amber-50 px-3 py-1 text-xs text-amber-700">Parked earlier</span>}
            </div>
            <div>
              <h2 className="text-3xl font-semibold leading-tight tracking-tight">{line.name}</h2>
              <p className="mt-2 text-sm text-zinc-500">{line.wages ? 'Wages · pre-production + weekly running' : 'Pre-production and/or weekly running'}</p>
              {line.notes && <p className="mt-4 text-sm text-zinc-600">{line.notes}</p>}
            </div>
            <div className="text-sm text-zinc-400">
              {existing > 0 ? <>Previously {formatGBP(existing)}</> : 'Swipe right to budget it, left if not needed, up to decide later.'}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  )
}

function DeckButton({ label, icon, tone, onClick }: { label: string; icon: string; tone: 'red' | 'amber' | 'green'; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={cx(
        'flex h-16 flex-col items-center justify-center rounded-2xl bg-white text-xs font-medium ring-1 transition active:scale-95',
        tone === 'red' && 'text-red-600 ring-red-200',
        tone === 'amber' && 'text-amber-600 ring-amber-200',
        tone === 'green' && 'text-emerald-600 ring-emerald-200',
      )}
    >
      <span className="text-xl leading-none">{icon}</span>
      {label}
    </button>
  )
}
