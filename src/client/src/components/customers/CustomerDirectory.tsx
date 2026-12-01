import { useEffect, useState, useRef } from 'react'
import { Search, Plus, Edit, Trash2, Receipt, X, Save, Sparkles, BarChart3, RefreshCw, BellRing } from 'lucide-react'
import { api } from '../../utils/api'
import { formatINR, formatDate } from '../../utils/upiHelper'
import { INDIAN_STATES } from '../../utils/gstEngine'
import { normalizePhone } from '../../utils/phoneHelper'
import { useDialogStore } from '../../store/useDialogStore'
import { useDataStore } from '../../store/useDataStore'
import A4InvoiceTemplate from '../print/A4InvoiceTemplate'
import { measureFitsInA5 } from '../../utils/measureFit'
import { sendPaymentReminderViaWhatsApp } from '../../utils/whatsappHelper'

const EMPTY = { phone: '', name: '', email: '', gstin: '', billing_address: '', state_code: '36' }

function deriveStateCode(gstin: string, current: string): string {
  const clean = (gstin || '').trim().toUpperCase()
  if (clean.length >= 2) {
    const prefix = clean.slice(0, 2)
    if (INDIAN_STATES[prefix]) return prefix
  }
  return current
}

export default function CustomerDirectory({ onViewAnalytics }: { onViewAnalytics?: (phone: string) => void } = {}) {
  const [customers, setCustomers] = useState<any[]>(() => useDataStore.getState().customers || [])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editPhone, setEditPhone] = useState<string | null>(null)
  const [form, setForm] = useState<any>(EMPTY)
  const [selected, setSelected] = useState<any>(null)
  const [invoices, setInvoices] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [gstinLoading, setGstinLoading] = useState(false)
  const [gstinToast, setGstinToast] = useState<{ type: 'success' | 'warn' | 'error'; msg: string; link?: string } | null>(null)
  const [profile, setProfile] = useState<any>(null)
  const [reminderDoc, setReminderDoc] = useState<any>(null)
  const [reminderA5, setReminderA5] = useState(false)   // measured paper size of the hidden reminder render
  const hiddenPdfRef = useRef<HTMLDivElement>(null)

  const load = async () => {
    const q = search.trim()
    const data = q ? await api.customers.search(q) : await useDataStore.getState().refreshCustomers()
    setCustomers(data || [])
  }

  useEffect(() => { load() }, [search])

  const save = async () => {
    const cleanPhone = normalizePhone(form.phone)
    if (!cleanPhone && !form.name.trim()) return
    setLoading(true)
    try {
      const derivedState = deriveStateCode(form.gstin, form.state_code || '36')
      const payload = { ...form, phone: cleanPhone, state_code: derivedState }
      if (editPhone) await api.customers.update(editPhone, payload)
      else await api.customers.upsert(payload)
      setShowForm(false); setEditPhone(null); setForm(EMPTY); load()
    } finally { setLoading(false) }
  }

  const del = async (phone: string) => {
    const ok = await useDialogStore.getState().show('Delete this customer?', true, 'Confirm Deletion')
    if (!ok) return
    await api.customers.delete(phone); load(); if (selected?.phone === phone) setSelected(null)
  }

  const startEdit = (c: any) => {
    setForm({
      phone: c.phone?.startsWith('NO_PHONE_') ? '' : c.phone,
      name: c.name,
      email: c.email || '',
      gstin: c.gstin || '',
      billing_address: c.billing_address || '',
      state_code: c.state_code || deriveStateCode(c.gstin || '', '36')
    })
    setEditPhone(c.phone); setShowForm(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const viewInvoices = async (c: any) => {
    setSelected(c)
    const inv = await api.customers.invoices(c.phone)
    setInvoices(inv)
  }

  const handleSendReminder = (inv: any) => {
    try {
      const onReminderSent = (newCount: number) => {
        setInvoices(prev => prev.map(i => i.id === inv.id ? { ...i, reminder_count: newCount } : i))
      }
      sendPaymentReminderViaWhatsApp(
        null,
        inv,
        profile,
        async () => {
          const fullDoc = await api.documents.get(inv.id)
          let prof = profile
          if (!prof) {
            const p = await api.settings.getProfile()
            prof = p?.profile ? { ...p.profile, upiAccounts: p.upiAccounts || [] } : null
            setProfile(prof)
          }
          setReminderA5(await measureFitsInA5(fullDoc, prof))
          setReminderDoc(fullDoc)
          await new Promise(r => setTimeout(r, 120))
          return hiddenPdfRef.current
        },
        onReminderSent
      )
    } catch (e) {
      console.error('Failed to send reminder from customer directory:', e)
    }
  }

  const f = (k: string, v: any) => setForm((p: any) => ({ ...p, [k]: v }))

  const lookupGstin = async () => {
    const gstin = form.gstin?.trim().toUpperCase()
    if (!gstin || gstin.length < 2) {
      setGstinToast({ type: 'warn', msg: 'Enter at least the first 2 digits of the GSTIN.' })
      setTimeout(() => setGstinToast(null), 3500)
      return
    }

    // Immediately derive state from the GSTIN number itself
    const derived = deriveStateCode(gstin, form.state_code)
    const stateName = INDIAN_STATES[derived] || 'State'
    setForm((p: any) => ({ ...p, state_code: derived }))

    if (gstin.length < 15) {
      setGstinToast({
        type: 'success',
        msg: `State auto-detected from GSTIN: ${stateName} (${derived})`
      })
      setTimeout(() => setGstinToast(null), 4000)
      return
    }

    setGstinLoading(true)
    setGstinToast(null)
    try {
      const result = await api.customers.gstinLookup(gstin)
      const finalState = result.stateCode || derived
      const finalStateName = result.stateName || INDIAN_STATES[finalState] || stateName
      const update: any = { gstin: result.gstin || gstin, state_code: finalState }

      if (result.tradeName || result.legalName) {
        if (!form.name?.trim()) update.name = result.tradeName || result.legalName
        if (!form.billing_address?.trim() && result.address) update.billing_address = result.address
        setForm((p: any) => ({ ...p, ...update }))
        setGstinToast({
          type: 'success',
          msg: `Government Portal: ${result.tradeName || result.legalName} · State: ${finalStateName} (${finalState})`
        })
      } else {
        setForm((p: any) => ({ ...p, ...update }))
        setGstinToast({
          type: 'success',
          msg: `State auto-set to ${finalStateName} (${finalState}) from GSTIN.`,
          link: result.govUrl || 'https://services.gst.gov.in/services/searchtp'
        })
      }
    } catch {
      setForm((p: any) => ({ ...p, state_code: derived }))
      setGstinToast({
        type: 'success',
        msg: `State auto-set to ${stateName} (${derived}) from GSTIN.`,
        link: 'https://services.gst.gov.in/services/searchtp'
      })
    } finally {
      setGstinLoading(false)
      setTimeout(() => setGstinToast(null), 7000)
    }
  }

  // Check for existing customer when adding
  const normFormPhone = normalizePhone(form.phone)
  const existingPhoneMatch = !editPhone && normFormPhone && normFormPhone.length >= 7
    ? customers.find(c => normalizePhone(c.phone) === normFormPhone)
    : null

  const existingNameMatches = (!editPhone && !existingPhoneMatch && form.name?.trim().length >= 2)
    ? customers.filter(c =>
        c.name &&
        c.name.toLowerCase().includes(form.name.trim().toLowerCase()) &&
        !c.phone?.startsWith('NO_PHONE_')
      ).slice(0, 3)
    : []

  return (
    <div className="p-6 space-y-4">
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input className="input pl-8" placeholder="Search by name or phone…" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <button onClick={() => { setShowForm(true); setEditPhone(null); setForm(EMPTY) }} className="btn-primary">
          <Plus size={16} /> Add Customer
        </button>
      </div>

      {showForm && (
        <div className="glass-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="section-title">{editPhone ? 'Edit Customer' : 'New Customer'}</h3>
            <button onClick={() => { setShowForm(false); setEditPhone(null) }} className="btn-ghost p-1"><X size={16} /></button>
          </div>

          {/* Existing Customer Lookup Alerts */}
          {existingPhoneMatch && (
            <div className="flex items-center justify-between p-2.5 bg-brand-500/15 border border-brand-500/30 rounded-xl text-xs text-brand-200">
              <div className="flex items-center gap-2">
                <Sparkles size={14} className="text-brand-400 shrink-0" />
                <div>
                  <p className="font-semibold">{existingPhoneMatch.name} is already registered with phone {existingPhoneMatch.phone}.</p>
                  <p className="text-[10px] text-gray-400">Primary Key is phone number. Load their profile to edit instead.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => startEdit(existingPhoneMatch)}
                className="btn-secondary text-xs py-1 px-2.5 shrink-0"
              >
                Edit This Customer
              </button>
            </div>
          )}

          {existingNameMatches.length > 0 && !form.phone && (
            <div className="p-2.5 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs space-y-1.5">
              <p className="text-amber-300 font-medium flex items-center gap-1.5">
                <Search size={12} /> Existing customer(s) found with this name:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {existingNameMatches.map((m: any) => (
                  <button
                    key={m.phone}
                    type="button"
                    onClick={() => startEdit(m)}
                    className="px-2 py-1 bg-white/10 hover:bg-white/20 rounded-lg text-gray-200 transition-colors flex items-center gap-1.5"
                  >
                    <span className="font-semibold">{m.name}</span>
                    <span className="text-gray-400 font-mono text-[10px]">({m.phone})</span>
                    <span className="text-brand-300 text-[10px] underline">Edit</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <div>
              <label className="label">Phone {editPhone?.startsWith('NO_PHONE_') ? '(None)' : '* (Primary Key)'}</label>
              <input className="input font-mono" value={form.phone} onChange={e => f('phone', e.target.value)} disabled={!!editPhone} placeholder={editPhone?.startsWith('NO_PHONE_') ? 'No phone registered' : '9876543210'} />
            </div>
            <div><label className="label">Name *</label><input className="input" value={form.name} onChange={e => f('name', e.target.value)} placeholder="Customer Name" /></div>
            <div><label className="label">Email</label><input className="input" value={form.email} onChange={e => f('email', e.target.value)} placeholder="email@example.com" /></div>
            <div>
              <label className="label">GSTIN</label>
              <div className="flex gap-1.5">
                <input
                  className="input uppercase flex-1 font-mono tracking-wider"
                  value={form.gstin}
                  onChange={e => {
                    const raw = e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 15)
                    const derived = deriveStateCode(raw, form.state_code)
                    setForm((p: any) => ({ ...p, gstin: raw, state_code: derived }))
                  }}
                  placeholder="e.g. 36AMFPR5085F1ZS"
                  maxLength={15}
                />
                <button
                  type="button"
                  onClick={lookupGstin}
                  disabled={gstinLoading || !form.gstin?.trim()}
                  className="btn-secondary px-2.5 shrink-0"
                  title="Derive state and check details on official GST portal"
                >
                  <RefreshCw size={14} className={gstinLoading ? 'animate-spin' : ''} />
                </button>
              </div>
              {form.gstin?.length >= 2 && INDIAN_STATES[form.gstin.slice(0, 2)] && (
                <p className="text-[10px] text-emerald-400 mt-1 flex items-center gap-1 font-medium">
                  <span>✓ State auto-derived:</span>
                  <span className="underline">{INDIAN_STATES[form.gstin.slice(0, 2)]} ({form.gstin.slice(0, 2)})</span>
                </p>
              )}
              {gstinToast && (
                <div className={`text-[11px] mt-1.5 px-2 py-1.5 rounded-lg space-y-1 ${
                  gstinToast.type === 'success' ? 'text-emerald-300 bg-emerald-500/10 border border-emerald-500/20' :
                  gstinToast.type === 'warn' ? 'text-amber-300 bg-amber-500/10 border border-amber-500/20' :
                  'text-red-300 bg-red-500/10 border border-red-500/20'
                }`}>
                  <p>{gstinToast.msg}</p>
                  {gstinToast.link && (
                    <a
                      href={gstinToast.link}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-brand-300 hover:text-brand-200 underline flex items-center gap-1"
                    >
                      Verify taxpayer on official gst.gov.in portal ↗
                    </a>
                  )}
                </div>
              )}
            </div>
            <div><label className="label">State</label>
              <select className="input" value={form.state_code} onChange={e => f('state_code', e.target.value)}>
                {Object.entries(INDIAN_STATES).map(([code, name]) => <option key={code} value={code}>{code} — {name}</option>)}
              </select>
            </div>
            <div className="col-span-2 md:col-span-1"><label className="label">Billing Address</label><input className="input" value={form.billing_address} onChange={e => f('billing_address', e.target.value)} placeholder="Full address" /></div>
          </div>
          <div className="flex gap-2">
            <button onClick={save} disabled={loading || (!form.phone.trim() && !editPhone?.startsWith('NO_PHONE_')) || !form.name.trim()} className="btn-primary"><Save size={16} />{loading ? 'Saving…' : 'Save Customer'}</button>
            <button onClick={() => { setShowForm(false); setEditPhone(null) }} className="btn-secondary">Cancel</button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-4">
        {/* Customer Table */}
        <div className="glass-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr className="border-b border-white/10">
                <th className="th">Name</th><th className="th">Phone</th>
                <th className="th">GSTIN</th><th className="th">State</th>
                <th className="th text-right">Balance</th><th className="th">Actions</th>
              </tr></thead>
              <tbody>
                {customers.length === 0 && <tr><td colSpan={6} className="td text-center text-gray-500 py-8">No customers yet.</td></tr>}
                {customers.map(c => (
                  <tr key={c.phone} className={`tr cursor-pointer ${selected?.phone === c.phone ? 'bg-brand-600/10' : ''}`} onClick={() => viewInvoices(c)}>
                    <td className="td font-medium">{c.name}</td>
                    <td className="td text-gray-400">{c.phone?.startsWith('NO_PHONE_') ? '—' : c.phone}</td>
                    <td className="td text-xs text-gray-500">{c.gstin || '—'}</td>
                    <td className="td text-xs text-gray-500">{INDIAN_STATES[c.state_code] || c.state_code}</td>
                    <td className={`td text-right font-medium ${c.outstanding_balance > 0 ? 'text-red-400' : 'text-gray-400'}`}>
                      {formatINR(c.outstanding_balance || 0)}
                    </td>
                    <td className="td">
                      <div className="flex gap-1" onClick={e => e.stopPropagation()}>
                        <button onClick={() => onViewAnalytics?.(c.phone)} className="btn-ghost p-1.5 text-purple-400 hover:bg-purple-500/20" title="View Customer Analytics">
                          <BarChart3 size={14} />
                        </button>
                        <button onClick={() => startEdit(c)} className="btn-ghost p-1.5 text-brand-400" title="Edit Customer"><Edit size={14} /></button>
                        <button onClick={() => del(c.phone)} className="btn-ghost p-1.5 text-red-400" title="Delete Customer"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Invoice History Panel */}
        {selected && (
          <div className="glass-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold text-gray-200">{selected.name}</p>
                <p className="text-xs text-gray-400">{selected.phone?.startsWith('NO_PHONE_') ? 'No phone' : selected.phone}</p>
              </div>
              <button onClick={() => setSelected(null)} className="btn-ghost p-1"><X size={14} /></button>
            </div>
            {selected.phone && !selected.phone.startsWith('NO_PHONE_') && (
              <button
                onClick={() => onViewAnalytics?.(selected.phone)}
                className="btn-secondary text-xs w-full justify-center flex items-center gap-1.5 py-1.5 !bg-purple-500/15 !text-purple-300 border border-purple-500/30 hover:!bg-purple-500/25"
              >
                <BarChart3 size={14} /> View Customer Analytics
              </button>
            )}
            <div className="flex items-center gap-2">
              <Receipt size={14} className="text-brand-400" />
              <span className="text-xs font-medium text-gray-400">Invoice History</span>
            </div>
            <div className="space-y-1.5 max-h-96 overflow-y-auto">
              {invoices.length === 0 && <p className="text-sm text-gray-500">No invoices yet.</p>}
              {invoices.map(inv => {
                const pending = inv.payment_status !== 'CANCELLED' ? Math.max(0, Number(inv.grand_total || 0) - Number(inv.paid_amount || 0)) : 0
                return (
                  <div key={inv.id} className="flex items-center justify-between px-3 py-2 bg-white/5 rounded-xl text-sm">
                    <div>
                      <p className="font-mono text-xs text-brand-300">{inv.doc_number}</p>
                      <p className="text-xs text-gray-500">{formatDate(inv.doc_date)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="text-right">
                        <p className="font-medium text-emerald-400">{formatINR(inv.grand_total)}</p>
                        <span className={`text-xs ${inv.payment_status === 'PAID' ? 'text-emerald-400' : 'text-red-400'}`}>
                          {inv.payment_status}
                        </span>
                      </div>
                      {pending > 0 && (
                        <button
                          type="button"
                          onClick={() => handleSendReminder(inv)}
                          className="btn-ghost p-1.5 text-amber-400 hover:bg-amber-500/20 hover:text-amber-300 transition-colors relative"
                          title={`Send Payment Reminder - ${(Number(inv.reminder_count) || 0) + 1} via WhatsApp (${formatINR(pending)} Due)${inv.reminder_count ? ` • Sent ${inv.reminder_count} time(s)` : ''}`}
                        >
                          <BellRing size={14} className="text-amber-400" />
                          {Boolean(inv.reminder_count && inv.reminder_count > 0) && (
                            <span className="absolute -top-1 -right-1 text-[9px] font-bold bg-amber-500 text-gray-950 rounded-full w-3.5 h-3.5 flex items-center justify-center leading-none">
                              {inv.reminder_count}
                            </span>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Hidden target for generating PDF when sending reminder from customer directory */}
      {reminderDoc && (
        <div style={{ position: 'fixed', left: '-9999px', top: 0, width: reminderA5 ? '148mm' : '210mm', opacity: 0, pointerEvents: 'none' }}>
          <div ref={hiddenPdfRef}>
            <A4InvoiceTemplate doc={reminderDoc} profile={profile} qrMode="balance" pageSize={reminderA5 ? 'A5' : 'A4'} />
          </div>
        </div>
      )}
    </div>
  )
}
