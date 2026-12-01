// components/print/PrintJobView.tsx
// Print-only page opened by the headless browser that renders invoice PDFs (/?printJob=TOKEN).
// It shows nothing but the invoice, at the real paper size, using the same template as the preview.
import { useEffect, useState } from 'react'
import A4InvoiceTemplate from './A4InvoiceTemplate'
import { setPrintPageSize } from '../../utils/printHelper'
import { measureFitsInA5 } from '../../utils/measureFit'

interface Job { doc: any; profile?: any; fontScale?: number; pageSize?: 'auto' | 'A4' | 'A5' }

export default function PrintJobView({ token }: { token: string }) {
  const [job, setJob] = useState<Job | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    fetch(`/api/pdf/job/${encodeURIComponent(token)}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(async (j: Job) => {
        const scale = j.fontScale || 1
        let size: 'A4' | 'A5'
        if (j.pageSize === 'A4' || j.pageSize === 'A5') size = j.pageSize
        else size = (await measureFitsInA5(j.doc, j.profile, scale)) ? 'A5' : 'A4'
        setPrintPageSize(size)
        // the template gets the measured size explicitly so layout and paper always agree
        setJob({ ...j, pageSize: size })
      })
      .catch(() => setFailed(true))
  }, [token])

  if (failed) return <p style={{ padding: 16 }}>This print job has expired.</p>
  if (!job) return null
  return (
    <div style={{ background: '#fff', color: '#111' }}>
      <A4InvoiceTemplate doc={job.doc} profile={job.profile} fontScale={job.fontScale || 1} pageSize={job.pageSize || 'auto'} />
    </div>
  )
}
