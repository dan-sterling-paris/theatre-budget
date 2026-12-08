import { useState } from 'react'
import { Button, Card, ErrorNote, Header, Page, Segmented } from '../../components/ui'
import { useShowCtx } from '../shows/context'

async function deliver(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type })
  // iOS/Android: the share sheet lets you save to Files, mail or AirDrop it.
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename })
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export function ExportPage() {
  const ctx = useShowCtx()
  const [detail, setDetail] = useState<'summary' | 'full'>('summary')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)
  const base = ctx.show.title.replace(/[^\w\s-]/g, '').trim() || 'budget'

  async function run(kind: 'xlsx' | 'pdf') {
    setBusy(kind)
    setError(null)
    try {
      const { exportData } = await import('../../export/data')
      const data = exportData(ctx)
      if (kind === 'xlsx') {
        const { buildWorkbook } = await import('../../export/excel')
        const wb = await buildWorkbook(data)
        const buf = await wb.xlsx.writeBuffer()
        await deliver(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${base} budget.xlsx`)
      } else {
        const { buildPdf } = await import('../../export/pdf')
        await deliver(buildPdf(data, detail === 'full'), `${base} ${detail === 'full' ? 'budget' : 'summary'}.pdf`)
      }
    } catch (e) {
      setError(e)
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <Header title="Export" sub={ctx.show.title} back=".." />
      <Page className="space-y-4">
        <Card className="space-y-3">
          <div>
            <div className="font-medium">Excel workbook</div>
            <p className="text-sm text-zinc-500">
              The working budget, with live formulas: Top Sheet, Pre-Production & Running Budget, Recoupment Schedule, Box Office, Spend and Assumptions. Change a rate or an on-cost % and everything recalculates.
            </p>
          </div>
          <Button className="w-full" disabled={!!busy} onClick={() => run('xlsx')}>{busy === 'xlsx' ? 'Building…' : 'Download .xlsx'}</Button>
        </Card>
        <Card className="space-y-3">
          <div>
            <div className="font-medium">PDF</div>
            <p className="text-sm text-zinc-500">For investors, funders and boards. The summary covers the top sheet, capitalisation, recoupment schedule and P&L. Full detail adds every line, spend and box office.</p>
          </div>
          <Segmented value={detail} onChange={setDetail} options={[{ value: 'summary', label: 'Summary' }, { value: 'full', label: 'Full detail' }]} />
          <Button className="w-full" disabled={!!busy} onClick={() => run('pdf')}>{busy === 'pdf' ? 'Building…' : 'Download PDF'}</Button>
        </Card>
        <ErrorNote error={error} />
      </Page>
    </>
  )
}
