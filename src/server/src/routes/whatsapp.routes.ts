/**
 * whatsapp.routes.ts — Automatic WhatsApp Desktop sending (Windows only)
 */
import type { FastifyInstance } from 'fastify'
import { sendViaWhatsAppDesktop, whatsappDesktopSupported } from '../services/whatsapp-desktop.service.js'

const MAX_FILES = 4
const MAX_FILE_BYTES = 15 * 1024 * 1024

export async function whatsappRoutes(app: FastifyInstance) {
  app.get('/api/whatsapp/capability', async () => ({ desktopAutomation: whatsappDesktopSupported() }))

  app.post<{ Body: { phone?: string; text?: string; files?: { name?: string; dataBase64?: string }[] } }>(
    '/api/whatsapp/send',
    { bodyLimit: 64 * 1024 * 1024 },
    async (req, reply) => {
      // This drives the desktop app with keystrokes: only the machine ApexBill runs on may trigger it
      const ip = req.ip || ''
      if (!(ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1')) {
        return reply.code(403).send({ status: 'error', message: 'Automatic WhatsApp sending is only allowed from this computer.' })
      }
      const { phone, text, files } = req.body || {}
      const digits = String(phone || '').replace(/\D/g, '')
      if (digits.length < 8 || digits.length > 15) {
        return reply.code(400).send({ status: 'error', message: 'Invalid phone number.' })
      }
      if (!Array.isArray(files) || files.length === 0 || files.length > MAX_FILES) {
        return reply.code(400).send({ status: 'error', message: `Send 1 to ${MAX_FILES} files.` })
      }

      const decoded: { name: string; data: Buffer }[] = []
      for (const f of files) {
        if (!f?.name || !f?.dataBase64) return reply.code(400).send({ status: 'error', message: 'Each file needs a name and data.' })
        const data = Buffer.from(f.dataBase64, 'base64')
        if (data.length === 0 || data.length > MAX_FILE_BYTES) {
          return reply.code(400).send({ status: 'error', message: `${f.name} is empty or larger than 15 MB.` })
        }
        decoded.push({ name: f.name, data })
      }

      return sendViaWhatsAppDesktop({ phone: digits, text: String(text || ''), files: decoded })
    },
  )
}
