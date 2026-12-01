/**
 * pdf.routes.ts — vector invoice PDFs rendered by headless Edge/Chrome
 */
import type { FastifyInstance } from 'fastify'
import { renderInvoicePdf, takePrintJob, type InvoicePrintPayload } from '../services/pdf-render.service.js'

export async function pdfRoutes(app: FastifyInstance) {
  // Used by the print-only page that the headless browser opens
  app.get<{ Params: { token: string } }>('/api/pdf/job/:token', async (req, reply) => {
    const payload = takePrintJob(req.params.token)
    if (!payload) return reply.code(404).send({ error: 'Print job expired' })
    return payload
  })

  app.post<{ Body: InvoicePrintPayload }>('/api/pdf/invoice', async (req, reply) => {
    const body = req.body
    if (!body || typeof body.doc !== 'object' || body.doc === null) {
      return reply.code(400).send({ error: 'doc is required' })
    }
    const fontScale = Number(body.fontScale)
    const payload: InvoicePrintPayload = {
      doc: body.doc,
      profile: body.profile,
      fontScale: Number.isFinite(fontScale) && fontScale >= 0.5 && fontScale <= 1.5 ? fontScale : 1,
      pageSize: body.pageSize === 'A4' || body.pageSize === 'A5' ? body.pageSize : 'auto',
    }
    try {
      const pdf = await renderInvoicePdf(payload, req.socket.localPort || 54321)
      return reply.type('application/pdf').send(pdf)
    } catch (e: any) {
      req.log.warn({ err: e?.message }, 'vector PDF render failed')
      return reply.code(500).send({ error: e?.message || 'PDF rendering failed' })
    }
  })
}
