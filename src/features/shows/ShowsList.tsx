import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, Empty, ErrorNote, Header, Page, Spinner } from '../../components/ui'
import { useMaster, useShows } from '../../lib/api'
import { shortDate } from '../../lib/dates'

export function ShowsList() {
  const shows = useShows()
  const master = useMaster()
  const [archived, setArchived] = useState(false)
  const list = (shows.data ?? []).filter((s) => (s.status === 'archived') === archived)
  const masterCount = master.data?.filter((m) => m.active).length ?? 0

  return (
    <>
      <Header
        title="Shows"
        right={
          <div className="flex gap-1">
            <Link to="/master" className="rounded-full px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-100">Master list</Link>
            <Link to="/settings" className="flex h-10 w-10 items-center justify-center rounded-full text-lg text-zinc-500 hover:bg-zinc-100" aria-label="Settings">⚙︎</Link>
          </div>
        }
      />
      <Page className="space-y-3">
        <ErrorNote error={shows.error || master.error} />
        {master.data && masterCount === 0 && (
          <Link to="/master" className="block">
            <Card className="bg-amber-50 text-sm ring-amber-200">
              <span className="font-medium">Start by pasting in your master line list.</span> Just department and name. Every line becomes a card you swipe through when building a show's budget.
            </Card>
          </Link>
        )}
        {shows.isLoading ? (
          <Spinner />
        ) : list.length === 0 ? (
          <Empty title={archived ? 'No archived shows' : 'No shows yet'}>{!archived && 'Create a show to start building its budget.'}</Empty>
        ) : (
          list.map((s) => (
            <Link key={s.id} to={`/show/${s.id}`} className="block">
              <Card className="active:bg-zinc-50">
                <div className="font-semibold">{s.title}</div>
                <div className="mt-0.5 text-sm text-zinc-500">
                  {[s.venue, s.scale, s.first_preview && `from ${shortDate(s.first_preview)}`].filter(Boolean).join(' · ') || 'No details yet'}
                </div>
              </Card>
            </Link>
          ))
        )}
        <Link to="/new" className="block pt-2"><Button size="lg" className="w-full">+ New show</Button></Link>
        <button className="w-full pt-2 text-center text-sm text-zinc-400" onClick={() => setArchived(!archived)}>
          {archived ? 'Back to current shows' : 'Archived shows'}
        </button>
      </Page>
    </>
  )
}
