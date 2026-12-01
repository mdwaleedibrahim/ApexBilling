#!/usr/bin/env node
/**
 * ApexBill PIN-unlock cipher tool (developer only).
 *
 *   node scripts/unlock-cipher.mjs keygen   [--out <folder>]
 *   node scripts/unlock-cipher.mjs generate --device <DEVICE-ID> [--days 3] [--key <private.pem>] [--out <file>]
 *   node scripts/unlock-cipher.mjs inspect  <cipher-file>
 *
 * How it works: the application contains only a PUBLIC key (src/server/src/services/unlockPublicKey.ts).
 * The matching PRIVATE key stays with the developer. A cipher is a small signed message
 * { device, issued, expires, nonce }. The app accepts it only if the signature is valid, it names this
 * installation's Device ID, it has not expired and it has not been used before. Without the private key
 * nobody can create a valid cipher, and a cipher cannot be reused on another computer.
 *
 * Keep the private key secret and backed up. Never commit it or send it to a customer.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const PREFIX = 'APEX1'
const b64u = (buf) => Buffer.from(buf).toString('base64url')

const args = process.argv.slice(2)
const cmd = args[0]
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const die = (msg) => { console.error(`Error: ${msg}`); process.exit(1) }

if (cmd === 'keygen') {
  const outDir = path.resolve(opt('out', '.'))
  const privPath = path.join(outDir, 'unlock-private.pem')
  if (fs.existsSync(privPath)) die(`${privPath} already exists - refusing to overwrite your private key.`)
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519')
  fs.mkdirSync(outDir, { recursive: true })
  fs.writeFileSync(privPath, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 })
  const pubB64 = publicKey.export({ type: 'spki', format: 'der' }).toString('base64')
  console.log(`Private key written to: ${privPath}   (KEEP SECRET, back it up)`)
  console.log('\nPaste this into src/server/src/services/unlockPublicKey.ts:\n')
  console.log(`export const UNLOCK_PUBLIC_KEY_B64 = '${pubB64}'`)
  console.log('\nThen rebuild the application. Ciphers made with this key work only with builds that contain this public key.')
} else if (cmd === 'generate') {
  const device = (opt('device', '') || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (device.length !== 16) die('--device must be the 16-character Device ID shown on the app\'s "Forgot PIN" screen (e.g. 1A2B-3C4D-5E6F-7A8B).')
  const days = Number(opt('days', '3'))
  if (!(days > 0 && days <= 30)) die('--days must be between 1 and 30.')
  const keyPath = path.resolve(opt('key', process.env.APEXBILL_UNLOCK_KEY || 'unlock-private.pem'))
  if (!fs.existsSync(keyPath)) die(`private key not found: ${keyPath} (use --key <file>, or run "keygen" first).`)
  const privateKey = crypto.createPrivateKey(fs.readFileSync(keyPath))
  const now = Date.now()
  const payload = { v: 1, dev: device, iat: now, exp: now + days * 86_400_000, n: crypto.randomBytes(12).toString('hex') }
  const body = `${PREFIX}.${b64u(JSON.stringify(payload))}`
  const cipher = `${body}.${b64u(crypto.sign(null, Buffer.from(body, 'utf8'), privateKey))}`
  const out = path.resolve(opt('out', `unlock-${device.slice(0, 4)}-${new Date(now).toISOString().slice(0, 10)}.apexunlock`))
  fs.writeFileSync(out, cipher + '\n')
  console.log(`Unlock file written: ${out}`)
  console.log(`Device: ${device.match(/.{4}/g).join('-')}   Valid until: ${new Date(payload.exp).toLocaleString()}   (single use)`)
  console.log('Send this file to the customer. They upload it on the "Forgot PIN" screen.')
} else if (cmd === 'inspect') {
  const file = args[1]
  if (!file || !fs.existsSync(file)) die('usage: inspect <cipher-file>')
  const [prefix, p] = fs.readFileSync(file, 'utf8').trim().split('.')
  if (prefix !== PREFIX || !p) die('not an ApexBill unlock file')
  const d = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'))
  console.log({ device: d.dev, issued: new Date(d.iat).toLocaleString(), expires: new Date(d.exp).toLocaleString(), nonce: d.n })
} else {
  console.log('Usage:\n  node scripts/unlock-cipher.mjs keygen [--out <folder>]\n  node scripts/unlock-cipher.mjs generate --device <ID> [--days 3] [--key <private.pem>] [--out <file>]\n  node scripts/unlock-cipher.mjs inspect <cipher-file>')
  process.exit(cmd ? 1 : 0)
}
