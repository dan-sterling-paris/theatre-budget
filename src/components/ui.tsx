import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { parseGBP, penceToInput } from '../lib/money'

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'md' | 'lg' }
export function Button({ variant = 'primary', size = 'md', className, ...p }: BtnProps) {
  return (
    <button
      {...p}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none',
        size === 'lg' ? 'h-14 px-6 text-base' : 'h-11 px-4 text-sm',
        variant === 'primary' && 'bg-accent text-white shadow-sm',
        variant === 'secondary' && 'bg-white text-zinc-900 ring-1 ring-zinc-200',
        variant === 'ghost' && 'text-zinc-600 hover:bg-zinc-100',
        variant === 'danger' && 'bg-white text-red-600 ring-1 ring-red-200',
        className,
      )}
    />
  )
}

export function Header({ title, back, right, sub }: { title: ReactNode; back?: string | true; right?: ReactNode; sub?: ReactNode }) {
  const nav = useNavigate()
  return (
    <header className="sticky top-0 z-20 border-b border-zinc-200/70 bg-zinc-50/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-2xl items-center gap-2 px-3">
        {back && (
          <button
            aria-label="Back"
            onClick={() => (back === true ? nav(-1) : nav(back))}
            className="-ml-1 flex h-10 w-10 items-center justify-center rounded-full text-xl text-zinc-600 hover:bg-zinc-100"
          >
            ‹
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-semibold">{title}</h1>
          {sub && <div className="truncate text-xs text-zinc-500">{sub}</div>}
        </div>
        {right}
      </div>
    </header>
  )
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <main className={cx('mx-auto max-w-2xl px-4 pt-4 pb-28', className)}>{children}</main>
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-2xl bg-white p-4 ring-1 ring-zinc-200/80', className)}>{children}</div>
}

export function Label({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between text-sm">
      <span className="font-medium text-zinc-700">{children}</span>
      {hint && <span className="text-xs text-zinc-400">{hint}</span>}
    </div>
  )
}

const inputCls = 'h-12 w-full rounded-xl bg-white px-3 ring-1 ring-zinc-200 outline-none focus:ring-2 focus:ring-accent'

export function TextInput(p: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(inputCls, p.className)} />
}

/** Edits a pence value as pounds. Commits on every valid keystroke. */
export function MoneyInput({ value, onChange, autoFocus, placeholder = '0', id }: { value: number; onChange: (pence: number) => void; autoFocus?: boolean; placeholder?: string; id?: string }) {
  const [text, setText] = useState(penceToInput(value))
  useEffect(() => {
    if (parseGBP(text) !== value && !(text === '' && value === 0)) setText(penceToInput(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400">£</span>
      <input
        id={id}
        inputMode="decimal"
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          onChange(parseGBP(e.target.value) ?? 0)
        }}
        className={cx(inputCls, 'num pl-7')}
      />
    </div>
  )
}

export function NumberInput({ value, onChange, suffix, step }: { value: number; onChange: (n: number) => void; suffix?: string; step?: number }) {
  const [text, setText] = useState(value ? String(value) : '')
  useEffect(() => {
    if (Number(text || 0) !== value) setText(value ? String(value) : '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return (
    <div className="relative">
      <input
        inputMode="decimal"
        step={step}
        placeholder="0"
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          const n = Number(e.target.value)
          if (Number.isFinite(n)) onChange(n)
        }}
        className={cx(inputCls, 'num', suffix && 'pr-14')}
      />
      {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-zinc-400">{suffix}</span>}
    </div>
  )
}

export function Stepper({ value, onChange, min = 0, step = 1, format }: { value: number; onChange: (n: number) => void; min?: number; step?: number; format?: (n: number) => string }) {
  const [text, setText] = useState<string | null>(null)
  const round = (n: number) => Math.round(n / step) * step
  return (
    <div className="flex h-12 items-center rounded-xl bg-white ring-1 ring-zinc-200">
      <button type="button" className="h-full w-11 shrink-0 text-xl text-zinc-500" onClick={() => onChange(Math.max(min, round(value - step)))} aria-label="Decrease">−</button>
      <input
        inputMode="decimal"
        value={text ?? (format ? format(value) : String(value))}
        onFocus={() => setText(String(value))}
        onBlur={() => setText(null)}
        onChange={(e) => {
          setText(e.target.value)
          const n = Number(e.target.value.replace('½', '.5'))
          if (e.target.value !== '' && Number.isFinite(n)) onChange(Math.max(min, n))
        }}
        className="num h-full min-w-0 flex-1 bg-transparent text-center outline-none"
      />
      <button type="button" className="h-full w-11 shrink-0 text-xl text-zinc-500" onClick={() => onChange(round(value + step))} aria-label="Increase">+</button>
    </div>
  )
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (b: boolean) => void; label: ReactNode; hint?: ReactNode }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className="flex w-full items-center justify-between gap-3 py-2 text-left">
      <span>
        <span className="block text-sm text-zinc-800">{label}</span>
        {hint && <span className="block text-xs text-zinc-400">{hint}</span>}
      </span>
      <span className={cx('relative h-7 w-12 shrink-0 rounded-full transition', checked ? 'bg-accent' : 'bg-zinc-300')}>
        <span className={cx('absolute top-1 h-5 w-5 rounded-full bg-white shadow transition', checked ? 'left-6' : 'left-1')} />
      </span>
    </button>
  )
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-xl bg-zinc-100 p-1">
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cx('h-9 flex-1 rounded-lg text-sm transition', value === o.value ? 'bg-white font-medium shadow-sm' : 'text-zinc-500')}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Chips({ options, value, onChange }: { options: string[]; value: string | null; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          type="button"
          key={o}
          onClick={() => onChange(o)}
          className={cx('h-11 rounded-full px-4 text-sm ring-1 transition', value === o ? 'bg-accent text-white ring-accent' : 'bg-white ring-zinc-200')}
        >
          {o}
        </button>
      ))}
    </div>
  )
}

export function ProgressBar({ value, max, tone = 'auto' }: { value: number; max: number; tone?: 'auto' | 'accent' }) {
  const ratio = max > 0 ? value / max : value > 0 ? 1.01 : 0
  const color = tone === 'accent' ? 'bg-accent' : ratio > 1 ? 'bg-red-500' : ratio > 0.9 ? 'bg-amber-500' : 'bg-emerald-500'
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
      <div className={cx('h-full rounded-full transition-all', color)} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
    </div>
  )
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-zinc-900/40" onClick={onClose} />
      <div className="safe-bottom relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-zinc-50 p-4 shadow-xl sm:rounded-3xl">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-zinc-300 sm:hidden" />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="h-9 w-9 rounded-full text-zinc-500 hover:bg-zinc-200" aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <div className="text-base font-semibold">{title}</div>
      {children && <div className="max-w-sm text-sm text-zinc-500">{children}</div>}
      {action}
    </div>
  )
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null
  return <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error instanceof Error ? error.message : String(error)}</div>
}

export function Spinner() {
  return <div className="flex justify-center py-16"><div className="h-6 w-6 animate-spin rounded-full border-2 border-zinc-300 border-t-accent" /></div>
}

export function RowLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="flex items-center justify-between gap-3 rounded-xl px-1 py-3 active:bg-zinc-100">
      {children}
      <span className="text-zinc-300">›</span>
    </Link>
  )
}
