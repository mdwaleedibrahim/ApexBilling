/**
 * auth.service.ts - optional 4-digit PIN, login sessions, brute-force limiter and the
 * developer-signed "unlock cipher" used when the PIN is forgotten.
 */
import crypto from 'node:crypto';
import { getDb } from '../db/database.js';
import { HttpError } from '../utils/validate.js';
import { UNLOCK_PUBLIC_KEY_B64 } from './unlockPublicKey.js';

// ── small key/value store (table app_meta; not part of the JSON backup/restore) ──
const getMeta = (key: string): string | null =>
  ((getDb().prepare('SELECT value FROM app_meta WHERE key = ?').get(key) as any)?.value ?? null);
const setMeta = (key: string, value: string) =>
  getDb().prepare('INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
const delMeta = (key: string) => getDb().prepare('DELETE FROM app_meta WHERE key = ?').run(key);

// ── Device ID (identifies this installation; shown on the Forgot-PIN screen) ──
const normaliseDeviceId = (s: string) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export function getDeviceId(): string {
  let id = getMeta('device_id');
  if (!id) { id = crypto.randomBytes(8).toString('hex').toUpperCase(); setMeta('device_id', id); }
  return id.match(/.{4}/g)!.join('-');
}

// ── PIN ──
export const PIN_PATTERN = /^\d{4}$/;
export function assertPinFormat(pin: unknown): string {
  if (typeof pin !== 'string' || !PIN_PATTERN.test(pin)) throw new HttpError(400, 'The PIN must be exactly 4 digits.');
  return pin;
}
export const isPinSet = (): boolean => getMeta('pin_hash') !== null;

function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16);
  return `scrypt$${salt.toString('hex')}$${crypto.scryptSync(pin, salt, 32).toString('hex')}`;
}
function pinMatches(pin: string): boolean {
  const stored = getMeta('pin_hash');
  if (!stored) return false;
  const [, saltHex, hashHex] = stored.split('$');
  const actual = crypto.scryptSync(pin, Buffer.from(saltHex, 'hex'), 32);
  const expected = Buffer.from(hashHex, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}
export const setPin = (pin: string) => { setMeta('pin_hash', hashPin(assertPinFormat(pin))); };
export const clearPin = () => { delMeta('pin_hash'); };

// ── Brute-force limiter: 5 wrong tries, then 30 s, doubling per further 5 tries (max 5 min) ──
function createLimiter() {
  let fails = 0, lockedUntil = 0;
  return {
    check() {
      const wait = Math.ceil((lockedUntil - Date.now()) / 1000);
      if (wait > 0) throw new HttpError(429, `Too many wrong attempts. Try again in ${wait} second${wait === 1 ? '' : 's'}.`);
    },
    fail() {
      fails++;
      if (fails % 5 === 0) lockedUntil = Date.now() + Math.min(30_000 * 2 ** (fails / 5 - 1), 300_000);
    },
    reset() { fails = 0; lockedUntil = 0; },
  };
}
const pinLimiter = createLimiter();
const cipherLimiter = createLimiter();
export const __resetAuthStateForTests = () => { pinLimiter.reset(); cipherLimiter.reset(); sessions.clear(); };

/** Checks a PIN with the limiter applied. Returns true/false; throws 429 while locked out. */
export function verifyPin(pin: unknown): boolean {
  pinLimiter.check();
  const ok = typeof pin === 'string' && PIN_PATTERN.test(pin) && pinMatches(pin);
  if (ok) pinLimiter.reset(); else pinLimiter.fail();
  return ok;
}

// ── Sessions (in memory: restarting the app locks it again) ──
const SESSION_IDLE_MS = 12 * 60 * 60 * 1000;
const sessions = new Map<string, number>();
export const COOKIE_NAME = 'apexbill_session';
export function createSession(): string {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, Date.now() + SESSION_IDLE_MS);
  return token;
}
export const dropAllSessions = () => sessions.clear();
export const dropSession = (t: string | null) => { if (t) sessions.delete(t); };
export function isSessionValid(token: string | null): boolean {
  if (!token) return false;
  const exp = sessions.get(token);
  if (!exp) return false;
  if (exp < Date.now()) { sessions.delete(token); return false; }
  sessions.set(token, Date.now() + SESSION_IDLE_MS);   // sliding idle timeout
  return true;
}
export function sessionFromCookie(header: string | undefined): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === COOKIE_NAME) return part.slice(i + 1).trim();
  }
  return null;
}
export const sessionCookie = (token: string) => `${COOKIE_NAME}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_IDLE_MS / 1000}`;
export const clearedCookie = () => `${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`;

// ── Unlock cipher: "APEX1.<base64url payload>.<base64url Ed25519 signature>" ──
export function verifyUnlockCipher(cipher: unknown, opts: { publicKeyB64?: string; now?: number } = {}): { nonce: string } {
  cipherLimiter.check();
  const bad = (msg: string): never => { cipherLimiter.fail(); throw new HttpError(400, msg); };
  if (typeof cipher !== 'string' || cipher.length > 4096) return bad('This is not a valid unlock file.');
  const parts = cipher.trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'APEX1') return bad('This is not a valid unlock file.');
  const [prefix, payloadB64, sigB64] = parts;

  let signatureOk = false;
  try {
    const key = crypto.createPublicKey({ key: Buffer.from(opts.publicKeyB64 ?? UNLOCK_PUBLIC_KEY_B64, 'base64'), format: 'der', type: 'spki' });
    signatureOk = crypto.verify(null, Buffer.from(`${prefix}.${payloadB64}`, 'utf8'), key, Buffer.from(sigB64, 'base64url'));
  } catch { signatureOk = false; }
  if (!signatureOk) return bad('This unlock file is not valid for ApexBill.');

  let p: any;
  try { p = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')); } catch { return bad('This is not a valid unlock file.'); }
  if (p?.v !== 1 || typeof p.dev !== 'string' || typeof p.n !== 'string' || !Number.isFinite(p.exp)) return bad('This is not a valid unlock file.');
  if (normaliseDeviceId(p.dev) !== normaliseDeviceId(getDeviceId())) return bad('This unlock file was issued for a different computer.');
  if ((opts.now ?? Date.now()) > p.exp) return bad('This unlock file has expired. Ask for a new one.');

  let used: string[] = [];
  try { used = JSON.parse(getMeta('unlock_used') || '[]'); } catch {}
  if (used.includes(p.n)) return bad('This unlock file has already been used. Ask for a new one.');
  cipherLimiter.reset();
  return { nonce: p.n };
}
export function consumeUnlockNonce(nonce: string) {
  let used: string[] = [];
  try { used = JSON.parse(getMeta('unlock_used') || '[]'); } catch {}
  used.push(nonce);
  setMeta('unlock_used', JSON.stringify(used.slice(-200)));
}
