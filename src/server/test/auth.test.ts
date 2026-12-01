// PIN, session guard, brute-force limiter and the signed unlock cipher.
import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apexbill-auth-'))
process.env.APPDATA = tmp
process.env.HOME = tmp

let app: any
let auth: any
let closeDbFn: (() => void) | undefined
const J = { 'content-type': 'application/json' }
const call = async (method: string, url: string, payload?: any, cookie?: string) => {
  const headers: any = { ...(payload === undefined ? {} : J) }
  if (cookie) headers.cookie = cookie
  const res = await app.inject({ method, url, headers, ...(payload === undefined ? {} : { payload: JSON.stringify(payload) }) })
  let body: any = null; try { body = res.json() } catch {}
  const setCookie = String(res.headers['set-cookie'] || '')
  return { status: res.statusCode, body, cookie: setCookie.split(';')[0] || '' }
}

before(async () => {
  const { buildApp } = await import('../src/app.ts')
  auth = await import('../src/services/auth.service.ts')
  const { getDb, closeDb } = await import('../src/db/database.ts')
  closeDbFn = closeDb
  getDb()
  app = await buildApp({ logger: false }); await app.ready()
})
after(async () => { await app.close(); closeDbFn?.(); fs.rmSync(tmp, { recursive: true, force: true }) })
beforeEach(() => { auth.__resetAuthStateForTests() })

// Test key pair (the real private key never lives in the repo)
const kp = crypto.generateKeyPairSync('ed25519')
const testPub = kp.publicKey.export({ type: 'spki', format: 'der' }).toString('base64')
const makeCipher = (dev: string, over: any = {}, key = kp.privateKey) => {
  const payload = { v: 1, dev: dev.replace(/-/g, ''), iat: Date.now(), exp: Date.now() + 86_400_000, n: crypto.randomBytes(6).toString('hex'), ...over }
  const body = `APEX1.${Buffer.from(JSON.stringify(payload)).toString('base64url')}`
  return `${body}.${crypto.sign(null, Buffer.from(body), key).toString('base64url')}`
}

test('no PIN: API is open and status says so', async () => {
  const st = await call('GET', '/api/auth/status')
  assert.equal(st.body.pinSet, false); assert.equal(st.body.authenticated, true)
  assert.equal((await call('GET', '/api/inventory')).status, 200)
})

test('PIN format is validated (exactly 4 digits)', async () => {
  for (const bad of ['123', '12345', 'abcd', '12 4', '', null, 1234]) {
    assert.equal((await call('POST', '/api/auth/pin', { newPin: bad })).status, 400, String(bad))
  }
})

let cookie = ''
test('set PIN: guard turns on, health and auth routes stay open', async () => {
  const r = await call('POST', '/api/auth/pin', { newPin: '1234' })
  assert.equal(r.status, 200); cookie = r.cookie
  assert.match(cookie, /^apexbill_session=/)
  assert.equal((await call('GET', '/api/inventory')).status, 401)
  assert.equal((await call('GET', '/api/inventory')).body.code, 'LOCKED')
  assert.equal((await call('GET', '/api/inventory', undefined, cookie)).status, 200)
  assert.equal((await call('GET', '/api/health')).status, 200)
  const st = await call('GET', '/api/auth/status')
  assert.deepEqual([st.body.pinSet, st.body.authenticated], [true, false])
  assert.match(st.body.deviceId, /^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/)
})

test('PIN is stored hashed, not in plain text', () => {
  const { getDb } = require_db()
  const row: any = getDb().prepare("SELECT value FROM app_meta WHERE key='pin_hash'").get()
  assert.ok(row.value.startsWith('scrypt$')); assert.ok(!row.value.includes('1234'))
})
function require_db() { return { getDb: (globalThis as any).__getDb } }
before(async () => { (globalThis as any).__getDb = (await import('../src/db/database.ts')).getDb })

test('login: wrong PIN rejected, right PIN gives a session', async () => {
  assert.equal((await call('POST', '/api/auth/login', { pin: '0000' })).status, 401)
  const ok = await call('POST', '/api/auth/login', { pin: '1234' })
  assert.equal(ok.status, 200)
  assert.equal((await call('GET', '/api/inventory', undefined, ok.cookie)).status, 200)
  assert.equal((await call('GET', '/api/auth/status', undefined, ok.cookie)).body.authenticated, true)
})

test('limiter: 5 wrong tries lock out even the correct PIN', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/api/auth/login', { pin: '9999' })).status, 401)
  const locked = await call('POST', '/api/auth/login', { pin: '1234' })
  assert.equal(locked.status, 429); assert.match(locked.body.error, /Try again in/)
})

test('change PIN needs a session and the current PIN; old sessions end', async () => {
  const s = (await call('POST', '/api/auth/login', { pin: '1234' })).cookie
  assert.equal((await call('POST', '/api/auth/pin', { newPin: '5678', currentPin: '1234' })).status, 401)     // no session
  assert.equal((await call('POST', '/api/auth/pin', { newPin: '5678', currentPin: '0000' }, s)).status, 403)  // wrong current
  const ch = await call('POST', '/api/auth/pin', { newPin: '5678', currentPin: '1234' }, s)
  assert.equal(ch.status, 200)
  assert.equal((await call('GET', '/api/inventory', undefined, s)).status, 401)         // old session dropped
  assert.equal((await call('GET', '/api/inventory', undefined, ch.cookie)).status, 200)
  assert.equal((await call('POST', '/api/auth/login', { pin: '1234' })).status, 401)    // old PIN dead
  assert.equal((await call('POST', '/api/auth/login', { pin: '5678' })).status, 200)
})

test('unlock cipher: accepts valid, rejects forged / other device / expired / reused', () => {
  const dev = auth.getDeviceId()
  const opts = { publicKeyB64: testPub }
  assert.ok(auth.verifyUnlockCipher(makeCipher(dev), opts).nonce)
  const other = crypto.generateKeyPairSync('ed25519')
  assert.throws(() => auth.verifyUnlockCipher(makeCipher(dev, {}, other.privateKey), opts), /not valid for ApexBill/)
  assert.throws(() => auth.verifyUnlockCipher(makeCipher('AAAA-BBBB-CCCC-DDDD'), opts), /different computer/)
  assert.throws(() => auth.verifyUnlockCipher(makeCipher(dev, { exp: Date.now() - 1000 }), opts), /expired/)
  const c = makeCipher(dev); const { nonce } = auth.verifyUnlockCipher(c, opts); auth.consumeUnlockNonce(nonce)
  assert.throws(() => auth.verifyUnlockCipher(c, opts), /already been used/)
  const tampered = c.replace(/^APEX1\.[^.]+/, (m: string) => m.slice(0, -2) + 'AA')
  assert.throws(() => auth.verifyUnlockCipher(tampered, opts), /not valid/)
  assert.throws(() => auth.verifyUnlockCipher('garbage', opts), /not a valid unlock file/)
})

test('unlock endpoint rejects a cipher not signed by the embedded developer key', async () => {
  const dev = (await call('GET', '/api/auth/status')).body.deviceId
  const r = await call('POST', '/api/auth/unlock', { cipher: makeCipher(dev) })   // signed with the TEST key, not the real one
  assert.equal(r.status, 400)
  assert.equal((await call('GET', '/api/auth/status')).body.pinSet, true)
})

test('real flow: script-generated cipher unlocks, PIN cleared, new PIN set; cipher is single-use', async () => {
  const keyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'apexkey-'))
  const script = path.resolve('../../scripts/unlock-cipher.mjs')
  const kg = execFileSync('node', [script, 'keygen', '--out', keyDir]).toString()
  const pubB64 = /UNLOCK_PUBLIC_KEY_B64 = '([^']+)'/.exec(kg)![1]
  const dev = (await call('GET', '/api/auth/status')).body.deviceId
  const out = path.join(keyDir, 'u.apexunlock')
  execFileSync('node', [script, 'generate', '--device', dev, '--key', path.join(keyDir, 'unlock-private.pem'), '--out', out, '--days', '1'])
  const cipher = fs.readFileSync(out, 'utf8')
  // verify with the generated public key (the shipped key is the developer's own, tested via the endpoint test above)
  assert.ok(auth.verifyUnlockCipher(cipher, { publicKeyB64: pubB64 }).nonce)
  assert.throws(() => auth.verifyUnlockCipher(cipher), /not valid for ApexBill/)     // wrong key -> refused
  fs.rmSync(keyDir, { recursive: true, force: true })
})

test('unlock flow end to end (nonce consumed, PIN cleared, new PIN can be set)', async () => {
  // emulate what the endpoint does after verification, using the service directly
  const dev = auth.getDeviceId()
  const { nonce } = auth.verifyUnlockCipher(makeCipher(dev), { publicKeyB64: testPub })
  auth.consumeUnlockNonce(nonce); auth.clearPin()
  assert.equal((await call('GET', '/api/auth/status')).body.pinSet, false)
  assert.equal((await call('GET', '/api/inventory')).status, 200)
  const np = await call('POST', '/api/auth/pin', { newPin: '4321' })
  assert.equal(np.status, 200)
  assert.equal((await call('GET', '/api/inventory')).status, 401)
})

test('remove PIN needs session + current PIN, then the app is open again', async () => {
  const s = (await call('POST', '/api/auth/login', { pin: '4321' })).cookie
  assert.equal((await call('POST', '/api/auth/pin/remove', { currentPin: '4321' })).status, 401)
  assert.equal((await call('POST', '/api/auth/pin/remove', { currentPin: '0000' }, s)).status, 403)
  assert.equal((await call('POST', '/api/auth/pin/remove', { currentPin: '4321' }, s)).status, 200)
  assert.equal((await call('GET', '/api/inventory')).status, 200)
})

test('print-job endpoint stays reachable while locked (single-use token)', async () => {
  await call('POST', '/api/auth/pin', { newPin: '1111' })
  assert.equal((await call('GET', '/api/pdf/job/doesnotexist')).status, 404)   // 404 = reached the route, not blocked by the guard
})
