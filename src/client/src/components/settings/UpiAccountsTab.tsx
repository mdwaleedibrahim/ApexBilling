// components/settings/UpiAccountsTab.tsx — UPI account list and add form
import React, { useState } from 'react'
import { Plus, Trash2, Star } from 'lucide-react'
import { api } from '../../utils/api'

interface UpiAccountsTabProps {
  upiAccounts: any[]
  setUpiAccounts: React.Dispatch<React.SetStateAction<any[]>>
  notify: (text: string) => void
  reload: () => Promise<void>
}

export default function UpiAccountsTab({ upiAccounts, setUpiAccounts, notify, reload }: UpiAccountsTabProps) {
  const [upiForm, setUpiForm] = useState({ upi_id: '', payee_name: '', label: '', is_default: false })

  const addUpi = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!upiForm.upi_id || !upiForm.payee_name || !upiForm.label) return
    try {
      await api.settings.addUpi(upiForm)
      setUpiForm({ upi_id: '', payee_name: '', label: '', is_default: false })
      notify('UPI account added!')
      await reload()
    } catch (err) {
      console.error('Error adding UPI account:', err)
    }
  }

  const deleteUpi = async (id: string, e?: React.MouseEvent) => {
    if (e) { e.preventDefault(); e.stopPropagation() }
    setUpiAccounts(prev => prev.filter(a => a.id !== id && a.upi_id !== id))
    try {
      await api.settings.deleteUpi(id)
      notify('UPI account removed')
      await reload()
    } catch (err) {
      console.error('Error deleting UPI account:', err)
      await reload()
    }
  }

  const setDefaultUpi = async (acc: any, e?: React.MouseEvent) => {
    if (e) { e.preventDefault(); e.stopPropagation() }
    try {
      await api.settings.updateUpi(acc.id, { ...acc, is_default: true })
      notify('Default UPI updated')
      await reload()
    } catch (err) {
      console.error('Error setting default UPI account:', err)
    }
  }

  return (
    <div className="space-y-4">
      <span className="text-xs font-semibold  text-gray-400">
        Configured UPI Accounts ({upiAccounts.length})
      </span>

      {upiAccounts.length === 0 && (
        <p className="text-sm text-gray-500">No UPI accounts added yet.</p>
      )}

      <div className="space-y-2">
        {upiAccounts.map(acc => (
          <div
            key={acc.id}
            className={`flex items-center justify-between px-4 py-3 rounded-xl border ${
              acc.is_default
                ? 'border-brand-500/50 bg-brand-600/10'
                : 'border-white/10 bg-white/5'
            }`}
          >
            <div>
              <p className="font-medium text-gray-200">
                {acc.label} {acc.is_default && <span className="text-xs text-brand-400 ml-1">★ Default</span>}
              </p>
              <p className="text-sm text-brand-300 font-mono">{acc.upi_id}</p>
              <p className="text-xs text-gray-500">{acc.payee_name}</p>
            </div>
            <div className="flex gap-1">
              {!acc.is_default && (
                <button
                  type="button"
                  onClick={(e) => setDefaultUpi(acc, e)}
                  className="btn-ghost p-1.5 text-amber-400"
                  title="Set Default for Scan to Pay"
                >
                  <Star size={14} /> Set Default
                </button>
              )}
              <button
                type="button"
                onClick={(e) => deleteUpi(acc.id, e)}
                className="btn-ghost p-1.5 text-red-400 hover:bg-red-500/20"
                title="Delete UPI Account"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="glass-card p-4 space-y-3">
        <p className="text-sm font-semibold text-gray-300">Add New UPI Account</p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">UPI ID *</label>
            <input
              className="input"
              value={upiForm.upi_id}
              onChange={e => setUpiForm(u => ({ ...u, upi_id: e.target.value }))}
              placeholder="merchant@upi"
            />
          </div>
          <div>
            <label className="label">Payee Name *</label>
            <input
              className="input"
              value={upiForm.payee_name}
              onChange={e => setUpiForm(u => ({ ...u, payee_name: e.target.value }))}
              placeholder="Business Name"
            />
          </div>
          <div>
            <label className="label">Label *</label>
            <input
              className="input"
              value={upiForm.label}
              onChange={e => setUpiForm(u => ({ ...u, label: e.target.value }))}
              placeholder="GPay / PhonePe"
            />
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2 cursor-pointer pb-2">
              <input
                type="checkbox"
                checked={upiForm.is_default}
                onChange={e => setUpiForm(u => ({ ...u, is_default: e.target.checked }))}
                className="w-4 h-4 rounded accent-brand-500"
              />
              <span className="text-sm text-gray-300">Set as Default Scan to Pay</span>
            </label>
          </div>
        </div>
        <button onClick={addUpi} className="btn-primary text-xs py-2">
          <Plus size={15} /> Add UPI Account
        </button>
      </div>
    </div>
  )
}
