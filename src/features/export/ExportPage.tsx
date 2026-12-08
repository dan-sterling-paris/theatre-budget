import { useState } from 'react'
import { Button, Card, ErrorNote, Header, Page, Segmented } from '../../components/ui'
import { useShowCtx } from '../shows/context'

type Kind = 'xlsx' | 'pdf'

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

/** Only phones and tablets get a separate Share button; desktop browsers just download. */
const canShareFiles = () =>
  typeof navigator.canShare === 'function' &&
  window.matchMedia('(pointer: coarse)').matches &&
  navigator.canShare({ files: [new File([''], 'x.pdf', { type: 'application/pdf' })] })

export function ExportPage() {
  const ctx = useShowCtx()
  const [detail, setDetail] = useState<'summary' | 'full'>('summary')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)
  const share = canShareFiles()
  const base = ctx.show.title.replace(/[^\w\s-]/g, '').trim() || 'budget'

  async function build(kind: Kind): Promise<{ blob: Blob; filename: string }> {
    const { exportData } = await import('../../export/data')
    const data = exportData(ctx)
    if (kind === 'xlsx') {
      const { buildWorkbook } = await import('../../export/excel')
      const buf = await (await buildWorkbook(data)).xlsx.writeBuffer()
      return { blob: new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename: `${base} budget.xlsx` }
    }
    const { buildPdf } = await import('../../export/pdf')
    return { blob: buildPdf(data, detail === 'full'), filename: `${base} ${detail === 'full' ? 'budget' : 'summary'}.pdf` }
  }

  async function run(kind: Kind, how: 'download' | 'share') {
    setBusy(`${kind}-${how}`)
    setError(null)
    try {
      const { blob, filename } = await build(kind)
      if (how === 'share') {
        try {
          await navigator.share({ files: [new File([blob], filename, { type: blob.type })], title: filename })
        } catch (e) {
          if ((e as Error).name !== 'AbortError') throw e
        }
      } else download(blob, filename)
    } catch (e) {
      setError(e)
    } finally {
      setBusy(null)
    }
  }

  const buttons = (kind: Kind) => (
    <div className={share ? 'grid grid-cols-[1fr_auto] gap-2' : ''}>
      <Button className="w-full" disabled={!!busy} onClick={() => run(kind, 'download')}>
        {busy === `${kind}-download` ? 'Building…' : `Download ${kind === 'xlsx' ? '.xlsx' : 'PDF'}`}
      </Button>
      {share && <Button variant="secondary" disabled={!!busy} onClick={() => run(kind, 'share')}>{busy === `${kind}-share` ? '…' : 'Share…'}</Button>}
    </div>
  )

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
          {buttons('xlsx')}
        </Card>
        <Card className="space-y-3">
          <div>
            <div className="font-medium">PDF</div>
            <p className="text-sm text-zinc-500">For investors, funders and boards. The summary covers the top sheet, capitalisation, recoupment schedule and P&L. Full detail (landscape) adds every line with Qty × Rate × X, spend and box office.</p>
          </div>
          <Segmented value={detail} onChange={setDetail} options={[{ value: 'summary', label: 'Summary' }, { value: 'full', label: 'Full detail' }]} />
          {buttons('pdf')}
        </Card>
        <ErrorNote error={error} />
      </Page>
    </>
  )
}
