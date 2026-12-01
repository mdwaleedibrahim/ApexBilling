import { useEffect, useRef, useState } from 'react'
import { Lock, Delete, Copy, Upload, KeyRound } from 'lucide-react'
import { api } from '../../utils/api'
import PinField from './PinField'

type View = 'pin' | 'forgot' | 'newpin'

export default function LockScreen({ deviceId, onUnlocked }: { deviceId: string | null; onUnlocked: () => void }) {
  const [view, setView] = useState<View>('pin')
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')

  const submit = async (value: string) => {
    if (busy) return
    setBusy(true); setError('')
    try {
      await api.auth.login(value)
      onUnlocked()
    } catch (e: any) {
      setError(e?.message || 'Could not unlock.')
      setPin('')
    } finally { setBusy(false) }
  }

  const press = (d: string) => {
    if (busy || view !== 'pin') return
    setError('')
    const next = (pin + d).slice(0, 4)
    setPin(next)
    if (next.length === 4) submit(next)
  }

  useEffect(() => {
    if (view !== 'pin') return
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') setPin(p => p.slice(0, -1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const uploadCipher = async (file: File | undefined) => {
    if (!file) return
    setBusy(true); setError('')
    try {
      if (file.size > 8192) throw new Error('This is not a valid unlock file.')
      await api.auth.unlock(await file.text())
      setView('newpin')
    } catch (e: any) {
      setError(e?.message || 'Could not use this unlock file.')
    } finally { setBusy(false); if (fileRef.current) fileRef.current.value = '' }
  }

  const saveNewPin = async () => {
    if (!/^\d{4}$/.test(newPin)) return setError('The PIN must be exactly 4 digits.')
    if (newPin !== confirmPin) return setError('The two PINs do not match.')
    setBusy(true); setError('')
    try { await api.auth.setPin(newPin); onUnlocked() }
    catch (e: any) { setError(e?.message || 'Could not save the PIN.') }
    finally { setBusy(false) }
  }

  return (
    <div className="h-screen flex items-center justify-center bg-gray-950 p-4">
      <div className="bg-gray-900 border border-white/10 rounded-2xl shadow-2xl w-full max-w-sm p-7">
        <div className="flex flex-col items-center text-center mb-5">
          <div className="w-12 h-12 rounded-full bg-brand-500/15 text-brand-400 flex items-center justify-center mb-3">
            {view === 'pin' ? <Lock size={22} /> : <KeyRound size={22} />}
          </div>
          <h1 className="text-xl font-bold text-white">
            {view === 'pin' ? 'ApexBill is locked' : view === 'forgot' ? 'Forgot PIN' : 'Set a new PIN'}
          </h1>
          <p className="text-sm text-gray-400 mt-1">
            {view === 'pin' && 'Enter your 4-digit PIN'}
            {view === 'forgot' && 'Send your Device ID to your ApexBill contact, then upload the unlock file they send back.'}
            {view === 'newpin' && 'Unlocked. Choose a new 4-digit PIN, or continue without one.'}
          </p>
        </div>

        {view === 'pin' && (
          <>
            <div className="flex justify-center gap-3 mb-4" aria-label="PIN entry">
              {[0, 1, 2, 3].map(i => (
                <span key={i} className={`w-3.5 h-3.5 rounded-full border ${i < pin.length ? 'bg-brand-500 border-brand-500' : 'border-gray-500'}`} />
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => (
                <button key={d} type="button" onClick={() => press(d)} disabled={busy} className="btn-secondary !py-3 text-lg font-medium justify-center text-center">{d}</button>
              ))}
              <span />
              <button type="button" onClick={() => press('0')} disabled={busy} className="btn-secondary !py-3 text-lg font-medium justify-center text-center">0</button>
              <button type="button" onClick={() => { setError(''); setPin(p => p.slice(0, -1)) }} disabled={busy} className="btn-secondary !py-3 flex items-center justify-center text-center" aria-label="Delete last digit"><Delete size={18} /></button>
            </div>
            <div className="min-h-[1.5rem] mt-3 text-center text-sm text-red-400" role="alert">{error}</div>
            <button type="button" onClick={() => { setError(''); setView('forgot') }} className="block mx-auto mt-1 text-sm text-brand-500 hover:underline">Forgot PIN?</button>
          </>
        )}

        {view === 'forgot' && (
          <div className="space-y-4">
            <div>
              <span className="label">Device ID</span>
              <div className="flex items-center gap-2">
                <code className="flex-1 input font-mono text-base text-center tracking-wider select-all">{deviceId || '—'}</code>
                <button type="button" className="btn-secondary !px-3" title="Copy" disabled={!deviceId}
                  onClick={() => { navigator.clipboard?.writeText(deviceId || '').then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) }).catch(() => {}) }}>
                  <Copy size={16} />
                </button>
              </div>
              {copied && <p className="text-xs text-emerald-400 mt-1">Copied</p>}
            </div>
            <input ref={fileRef} type="file" accept=".apexunlock,.txt,text/plain" className="hidden" onChange={e => uploadCipher(e.target.files?.[0])} />
            <button type="button" className="btn-primary w-full flex items-center justify-center gap-2" disabled={busy} onClick={() => fileRef.current?.click()}>
              <Upload size={16} /> {busy ? 'Checking…' : 'Upload unlock file'}
            </button>
            <div className="min-h-[1.25rem] text-center text-sm text-red-400" role="alert">{error}</div>
            <button type="button" onClick={() => { setError(''); setView('pin') }} className="block mx-auto text-sm text-gray-400 hover:underline">Back to PIN</button>
          </div>
        )}

        {view === 'newpin' && (
          <div className="space-y-3">
            <PinField label="New PIN" value={newPin} onChange={setNewPin} autoFocus />
            <PinField label="Confirm new PIN" value={confirmPin} onChange={setConfirmPin} onEnter={saveNewPin} />
            <div className="min-h-[1.25rem] text-center text-sm text-red-400" role="alert">{error}</div>
            <button type="button" className="btn-primary w-full" disabled={busy} onClick={saveNewPin}>Save PIN</button>
            <button type="button" className="block mx-auto text-sm text-gray-400 hover:underline" onClick={onUnlocked}>Continue without a PIN</button>
          </div>
        )}
      </div>
    </div>
  )
}
