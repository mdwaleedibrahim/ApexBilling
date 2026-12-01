import { useEffect, useState } from 'react'
import { Lock } from 'lucide-react'
import { api } from '../../utils/api'
import PinField from '../auth/PinField'

type Mode = 'idle' | 'set' | 'change' | 'remove'

export default function PinSection() {
  const [pinSet, setPinSet] = useState<boolean | null>(null)
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('idle')
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const refresh = () => {
    setLoadErr(null)
    api.auth.status()
      .then(s => setPinSet(!!s.pinSet))
      .catch((e: any) => setLoadErr(e?.message || 'Restart ApexBill server to enable App PIN.'))
  }
  useEffect(() => { refresh() }, [])

  const reset = () => { setMode('idle'); setCurrent(''); setNext(''); setConfirm('') }

  const save = async () => {
    setMsg(null)
    if (mode !== 'set' && !/^\d{4}$/.test(current)) return setMsg({ ok: false, text: 'Enter your current 4-digit PIN.' })
    if (mode !== 'remove') {
      if (!/^\d{4}$/.test(next)) return setMsg({ ok: false, text: 'The new PIN must be exactly 4 digits.' })
      if (next !== confirm) return setMsg({ ok: false, text: 'The two new PINs do not match.' })
    }
    setBusy(true)
    try {
      if (mode === 'remove') await api.auth.removePin(current)
      else await api.auth.setPin(next, mode === 'change' ? current : undefined)
      setMsg({ ok: true, text: mode === 'remove' ? 'PIN removed. ApexBill will open without a PIN.' : mode === 'set' ? 'PIN set. ApexBill will ask for it each time it starts.' : 'PIN changed.' })
      reset(); await refresh()
      window.dispatchEvent(new Event('apexbill-pin-changed'))
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message || 'Could not save the PIN.' })
    } finally { setBusy(false) }
  }

  return (
    <div className="glass-card p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Lock size={18} className="text-brand-400" />
          <div>
            <p className="text-sm font-bold text-gray-100">App PIN</p>
            <p className="text-xs text-gray-400">
              {loadErr
                ? `Unavailable (${loadErr})`
                : pinSet === null
                  ? 'Checking PIN status…'
                  : pinSet
                    ? 'A 4-digit PIN is required to open ApexBill.'
                    : 'No PIN set. Anyone using this computer can open ApexBill.'}
            </p>
          </div>
        </div>
        {pinSet !== null && !loadErr && mode === 'idle' && (
          <div className="flex gap-2 flex-shrink-0">
            {!pinSet && <button type="button" className="btn-primary" onClick={() => { setMsg(null); setMode('set') }}>Set PIN</button>}
            {pinSet && <>
              <button type="button" className="btn-secondary" onClick={() => { setMsg(null); setMode('change') }}>Change</button>
              <button type="button" className="btn-secondary" onClick={() => { setMsg(null); setMode('remove') }}>Remove</button>
            </>}
          </div>
        )}
      </div>

      {mode !== 'idle' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          {mode !== 'set' && <PinField label="Current PIN" value={current} onChange={setCurrent} autoFocus />}
          {mode !== 'remove' && <PinField label="New PIN" value={next} onChange={setNext} autoFocus={mode === 'set'} />}
          {mode !== 'remove' && <PinField label="Confirm new PIN" value={confirm} onChange={setConfirm} onEnter={save} />}
          <div className="flex gap-2 sm:col-span-3 justify-end">
            <button type="button" className="btn-secondary" onClick={() => { reset(); setMsg(null) }}>Cancel</button>
            <button type="button" className="btn-primary" disabled={busy} onClick={save}>{mode === 'remove' ? 'Remove PIN' : 'Save PIN'}</button>
          </div>
        </div>
      )}

      {msg && <p className={`text-xs ${msg.ok ? 'text-emerald-400' : 'text-red-400'}`} role="status">{msg.text}</p>}
      {pinSet && <p className="text-[11px] text-gray-500">Forgot the PIN? On the lock screen choose “Forgot PIN?” and upload an unlock file from your ApexBill contact.</p>}
    </div>
  )
}
