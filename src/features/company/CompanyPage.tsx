import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { COMPANY_PLACEHOLDER, isEmptyPlan, OTHER_DEPT, parseCompany } from '../../company/company'
import { Button, Card, ErrorNote, Header, Page } from '../../components/ui'
import { companyPlanFor, useSaveCompany } from '../../lib/api'
import { useShowCtx } from '../shows/context'

export function CompanyField({ value, onChange, rows = 10 }: { value: string; onChange: (v: string) => void; rows?: number }) {
  return (
    <>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        spellCheck={false}
        autoCapitalize="words"
        placeholder={COMPANY_PLACEHOLDER}
        className="w-full rounded-2xl bg-white p-4 font-mono text-[15px] leading-7 ring-1 ring-zinc-200 outline-none placeholder:text-zinc-300 focus:ring-2 focus:ring-accent"
      />
      <p className="mt-2 px-1 text-xs text-zinc-500">
        One person per line: <span className="font-mono">Department: Name - Role</span>. Without a department, a line goes into “{OTHER_DEPT}”. Lines starting with # are ignored.
      </p>
    </>
  )
}

export function CompanyPage() {
  const { show, lines, settings } = useShowCtx()
  const [text, setText] = useState(show.company_text)
  const save = useSaveCompany()
  useEffect(() => setText(show.company_text), [show.company_text])

  const members = useMemo(() => parseCompany(text), [text])
  const plan = useMemo(() => companyPlanFor(text, lines), [text, lines])
  const dirty = text !== show.company_text
  const byDept = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of members) m.set(p.department, (m.get(p.department) ?? 0) + 1)
    return [...m]
  }, [members])
  const toBudget = lines.filter((l) => l.source === 'company' && (l.decision === 'pending' || l.decision === 'later')).length

  return (
    <>
      <Header title="Company" sub={`${members.length} ${members.length === 1 ? 'person' : 'people'}`} back=".." />
      <Page className="space-y-4">
        <CompanyField value={text} onChange={setText} />

        {byDept.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {byDept.map(([d, n]) => (
              <span key={d} className="rounded-full bg-white px-3 py-1 text-xs text-zinc-600 ring-1 ring-zinc-200">{d} · {n}</span>
            ))}
          </div>
        )}

        {dirty && !isEmptyPlan(plan) && (
          <Card className="space-y-1 text-sm">
            <div className="mb-1 font-medium">When you save</div>
            {plan.insert.length > 0 && <p className="text-emerald-700">+ {plan.insert.length} new card{plan.insert.length === 1 ? '' : 's'}: {plan.insert.map((i) => i.member.label).join(', ')}</p>}
            {plan.update.some((u) => lines.find((l) => l.id === u.id)?.name !== u.name || lines.find((l) => l.id === u.id)?.department !== u.department) && <p className="text-zinc-600">✎ Some people renamed or moved department</p>}
            {plan.remove.length > 0 && <p className="text-red-600">− Removes {plan.remove.map((l) => l.name).join(', ')} (and their rates)</p>}
            {plan.skip.length > 0 && <p className="text-zinc-600">↷ Replaces generic line{plan.skip.length === 1 ? '' : 's'}: {plan.skip.map((l) => `${l.department} › ${l.name}`).join(', ')}</p>}
            {plan.unskip.length > 0 && <p className="text-zinc-600">↺ Brings back: {plan.unskip.map((l) => l.name).join(', ')}</p>}
          </Card>
        )}

        <ErrorNote error={save.error} />
        <Button size="lg" className="w-full" disabled={!dirty || save.isPending} onClick={() => save.mutate({ show, text, settings })}>
          {save.isPending ? 'Saving…' : 'Save company list'}
        </Button>
        {!dirty && toBudget > 0 && (
          <Link to="../build"><Button variant="secondary" size="lg" className="w-full">Set their fees: {toBudget} card{toBudget === 1 ? '' : 's'} →</Button></Link>
        )}
      </Page>
    </>
  )
}
