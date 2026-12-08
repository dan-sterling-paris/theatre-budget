import { AnimatePresence, motion, type PanInfo } from 'motion/react'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Header, ProgressBar } from './ui'

export interface Step {
  title: string
  sub?: ReactNode
  body: ReactNode
  /** false blocks Next. */
  canNext?: boolean
  /** Shows "Skip" instead of "Next". */
  blank?: boolean
}

/** One question per card, swipe or tap between them. Used for new shows and income setup. */
export function StepDeck({
  title, steps, onFinish, finishLabel, busy, exitTo, initial = 0,
}: {
  title: string
  steps: Step[]
  onFinish: () => void
  finishLabel: string
  busy?: boolean
  exitTo: string
  initial?: number
}) {
  const nav = useNavigate()
  const [step, setStep] = useState(Math.min(initial, steps.length - 1))
  const [dir, setDir] = useState(1)
  const cur = steps[step]
  const last = step === steps.length - 1

  function go(d: number) {
    const next = step + d
    if (next < 0) return nav(exitTo)
    if (next >= steps.length) return
    if (d > 0 && cur.canNext === false) return
    setDir(d)
    setStep(next)
  }

  function onDragEnd(_: unknown, info: PanInfo) {
    // Ignore drags that start on form controls (sliders, text selection).
    if (info.offset.x < -90) go(1)
    else if (info.offset.x > 90) go(-1)
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <Header title={title} back={exitTo} sub={`Step ${step + 1} of ${steps.length}`} />
      <div className="mx-auto w-full max-w-md px-4 pt-3"><ProgressBar value={step + 1} max={steps.length} tone="accent" /></div>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col overflow-hidden px-4 pb-6 pt-6">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div
            key={step}
            custom={dir}
            drag="x"
            dragListener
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
            transition={{ duration: 0.18 }}
            className="flex-1"
          >
            <h2 className="text-2xl font-semibold tracking-tight">{cur.title}</h2>
            {cur.sub && <div className="mt-1 text-sm text-zinc-500">{cur.sub}</div>}
            <div className="mt-6" onPointerDownCapture={(e) => (e.target as HTMLElement).closest('input,textarea,select,[data-nodrag]') && e.stopPropagation()}>
              {cur.body}
            </div>
          </motion.div>
        </AnimatePresence>
        <div className="mt-6 grid grid-cols-[auto_1fr] gap-3">
          <Button variant="ghost" size="lg" onClick={() => go(-1)}>{step === 0 ? 'Cancel' : 'Back'}</Button>
          {last ? (
            <Button size="lg" onClick={onFinish} disabled={busy}>{busy ? 'Saving…' : finishLabel}</Button>
          ) : (
            <Button size="lg" onClick={() => go(1)} disabled={cur.canNext === false}>{cur.blank ? 'Skip' : 'Next'}</Button>
          )}
        </div>
      </main>
    </div>
  )
}
