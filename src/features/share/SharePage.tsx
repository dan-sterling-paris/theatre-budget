import { useState } from 'react'
import { Button, Card, cx, Empty, ErrorNote, Header, Label, Page, Sheet, Spinner, TextInput, Toggle } from '../../components/ui'
import { useCreateShareLink, useRevokeShareLink, useShareLinks } from '../../lib/api'
import type { ShareSections } from '../../lib/types'
import { useShowCtx } from '../shows/context'
import { DEFAULT_SECTIONS, newToken, SECTIONS, shareUrl } from './shareUtil'

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'never'

const canShare = () => typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches

export function SharePage() {
  const { show } = useShowCtx()
  const links = useShareLinks(show.id)
  const create = useCreateShareLink(show.id)
  const revoke = useRevokeShareLink(show.id)
  const [open, setOpen] = useState(false)
  const [label, setLabel] = useState('')
  const [sections, setSections] = useState<ShareSections>(DEFAULT_SECTIONS)
  const [hideNames, setHideNames] = useState(true)
  const [copied, setCopied] = useState<string | null>(null)
  const active = (links.data ?? []).filter((l) => !l.revoked_at)
  const off = (links.data ?? []).filter((l) => l.revoked_at)

  async function copy(token: string) {
    const url = shareUrl(token)
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      prompt('Copy this link', url)
    }
    setCopied(token)
    setTimeout(() => setCopied(null), 2000)
  }

  async function make() {
    const link = await create.mutateAsync({ token: newToken(), label: label.trim(), sections, hide_names: hideNames })
    setOpen(false)
    setLabel('')
    await copy(link.token)
  }

  return (
    <>
      <Header title="Share" sub={show.title} back=".." right={<Button onClick={() => setOpen(true)}>+ Link</Button>} />
      <Page className="space-y-4">
        <p className="px-1 text-sm text-zinc-500">
          A share link opens a live, read-only view of this budget. Whoever has it doesn't need a login. Turn a link off at any time.
        </p>
        <ErrorNote error={links.error || revoke.error} />
        {links.isLoading ? <Spinner /> : active.length === 0 && (
          <Empty title="No share links yet" action={<Button onClick={() => setOpen(true)}>Create a link</Button>}>
            Make one for investors, a co-producer or your general manager, and choose what they can see.
          </Empty>
        )}
        {active.map((l) => (
          <Card key={l.id} className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium">{l.label || 'Untitled link'}</div>
                <div className="text-xs text-zinc-400">Created {when(l.created_at)} · last viewed {when(l.last_viewed_at)}</div>
              </div>
              <a href={shareUrl(l.token)} target="_blank" rel="noreferrer" className="shrink-0 text-sm text-accent">Open ↗</a>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SECTIONS.filter((s) => l.sections[s.key]).map((s) => (
                <span key={s.key} className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] text-accent">{s.label}</span>
              ))}
              {l.hide_names && <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] text-zinc-500">Names hidden</span>}
            </div>
            <div className="truncate rounded-lg bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-500">{shareUrl(l.token)}</div>
            <div className="grid grid-cols-[1fr_auto_auto] gap-2">
              <Button onClick={() => copy(l.token)}>{copied === l.token ? 'Copied ✓' : 'Copy link'}</Button>
              {canShare() && <Button variant="secondary" onClick={() => navigator.share({ title: show.title, url: shareUrl(l.token) }).catch(() => {})}>Share…</Button>}
              <Button variant="danger" disabled={revoke.isPending} onClick={() => confirm('Turn this link off? Anyone using it will lose access.') && revoke.mutate(l.id)}>Turn off</Button>
            </div>
          </Card>
        ))}
        {off.length > 0 && <p className="px-1 text-xs text-zinc-400">{off.length} link{off.length === 1 ? '' : 's'} turned off.</p>}
      </Page>

      <Sheet open={open} onClose={() => setOpen(false)} title="New share link">
        <div className="space-y-4">
          <div>
            <Label hint="for you, also shown to viewers">Name</Label>
            <TextInput placeholder="e.g. Investors" value={label} onChange={(e) => setLabel(e.target.value)} />
          </div>
          <div>
            <Label>What they can see</Label>
            <div className="divide-y divide-zinc-100 rounded-xl bg-white px-3 ring-1 ring-zinc-200">
              {SECTIONS.map((s) => (
                <Toggle key={s.key} checked={sections[s.key]} onChange={(on) => setSections({ ...sections, [s.key]: on })} label={s.label} hint={s.hint} />
              ))}
            </div>
          </div>
          <div className={cx('rounded-xl bg-white px-3 ring-1 ring-zinc-200')}>
            <Toggle checked={hideNames} onChange={setHideNames} label="Hide people's names" hint='Company lines show as "Company member 1", not the person' />
          </div>
          <ErrorNote error={create.error} />
          <Button size="lg" className="w-full" disabled={create.isPending || !Object.values(sections).some(Boolean)} onClick={make}>
            {create.isPending ? 'Creating…' : 'Create and copy link'}
          </Button>
        </div>
      </Sheet>
    </>
  )
}
