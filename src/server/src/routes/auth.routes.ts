/**
 * auth.routes.ts - PIN status/login/logout, set/change/remove PIN, and unlock-by-cipher.
 * These routes are reachable while locked (see the guard hook in app.ts).
 */
import type { FastifyInstance } from 'fastify';
import { HttpError } from '../utils/validate.js';
import {
  assertPinFormat, clearPin, clearedCookie, consumeUnlockNonce, createSession, dropAllSessions, dropSession,
  getDeviceId, isPinSet, isSessionValid, sessionCookie, sessionFromCookie, setPin, verifyPin, verifyUnlockCipher,
} from '../services/auth.service.js';

export async function authRoutes(app: FastifyInstance) {
  const sessionOf = (req: any) => sessionFromCookie(req.headers.cookie);

  app.get('/api/auth/status', (req) => {
    const pinSet = isPinSet();
    return { pinSet, authenticated: !pinSet || isSessionValid(sessionOf(req)), deviceId: pinSet ? getDeviceId() : null };
  });

  app.post<{ Body: { pin?: string } }>('/api/auth/login', (req, reply) => {
    if (!isPinSet()) return reply.send({ ok: true });
    if (!verifyPin(req.body?.pin)) return reply.status(401).send({ error: 'Incorrect PIN.', code: 'BAD_PIN' });
    return reply.header('Set-Cookie', sessionCookie(createSession())).send({ ok: true });
  });

  app.post('/api/auth/logout', (req, reply) => {
    dropSession(sessionOf(req));
    return reply.header('Set-Cookie', clearedCookie()).send({ ok: true });
  });

  // Set the first PIN, or change it (current PIN required)
  app.post<{ Body: { newPin?: string; currentPin?: string } }>('/api/auth/pin', (req, reply) => {
    const newPin = assertPinFormat(req.body?.newPin);
    if (isPinSet()) {
      if (!isSessionValid(sessionOf(req))) return reply.status(401).send({ error: 'PIN required', code: 'LOCKED' });
      if (!verifyPin(req.body?.currentPin)) return reply.status(403).send({ error: 'The current PIN is incorrect.', code: 'BAD_PIN' });
    }
    setPin(newPin);
    dropAllSessions();                                   // everything else must log in with the new PIN
    return reply.header('Set-Cookie', sessionCookie(createSession())).send({ ok: true });
  });

  app.post<{ Body: { currentPin?: string } }>('/api/auth/pin/remove', (req, reply) => {
    if (!isPinSet()) return reply.send({ ok: true });
    if (!isSessionValid(sessionOf(req))) return reply.status(401).send({ error: 'PIN required', code: 'LOCKED' });
    if (!verifyPin(req.body?.currentPin)) return reply.status(403).send({ error: 'The current PIN is incorrect.', code: 'BAD_PIN' });
    clearPin();
    dropAllSessions();
    return reply.header('Set-Cookie', clearedCookie()).send({ ok: true });
  });

  // Forgot PIN: a developer-signed cipher for THIS installation removes the PIN; the client then asks for a new one
  app.post<{ Body: { cipher?: string } }>('/api/auth/unlock', (req, reply) => {
    if (!isPinSet()) throw new HttpError(400, 'No PIN is set.');
    const { nonce } = verifyUnlockCipher(req.body?.cipher);
    consumeUnlockNonce(nonce);
    clearPin();
    dropAllSessions();
    return reply.header('Set-Cookie', sessionCookie(createSession())).send({ ok: true });
  });
}
