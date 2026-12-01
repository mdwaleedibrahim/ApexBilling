// components/settings/BankAccountsTab.tsx — Saved bank account list and create/edit form
import React, { useState } from 'react'
import { Save, Plus, Trash2, Star, Landmark, Edit3, ArrowLeft } from 'lucide-react'
import { api } from '../../utils/api'
import { useDialogStore } from '../../store/useDialogStore'
import { INITIAL_BANK_FORM } from './settingsForms'

interface BankAccountsTabProps {
  bankAccounts: any[]
  loading: boolean
  setLoading: (loading: boolean) => void
  notify: (text: string) => void
  reload: () => Promise<void>
}

export default function BankAccountsTab({ bankAccounts, loading, setLoading, notify, reload }: BankAccountsTabProps) {
  const [bankMode, setBankMode] = useState<'list' | 'create' | 'edit'>('list')
  const [bankForm, setBankForm] = useState(INITIAL_BANK_FORM)

  const startCreateBank = () => {
    setBankForm({
      ...INITIAL_BANK_FORM,
      is_default: bankAccounts.length === 0
    })
    setBankMode('create')
  }

  const startEditBank = (b: any) => {
    setBankForm({
      id: b.id,
      bank_name: b.bank_name || '',
      account_number: b.account_number || '',
      ifsc_code: b.ifsc_code || '',
      branch_name: b.branch_name || '',
      account_holder: b.account_holder || '',
      is_default: !!b.is_default
    })
    setBankMode('edit')
  }

  const saveBank = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!bankForm.bank_name?.trim() || !bankForm.account_number?.trim() || !bankForm.ifsc_code?.trim()) {
      alert('Bank Name, Account Number, and IFSC Code are required')
      return
    }

    setLoading(true)
    try {
      if (bankMode === 'create') {
        await api.settings.createBankAccount(bankForm)
        notify('Bank Account added!')
      } else {
        await api.settings.updateBankAccount(bankForm.id, bankForm)
        notify('Bank Account updated!')
      }
      setBankMode('list')
      await reload()
    } catch (err: any) {
      alert(err?.message || 'Failed to save bank account')
    } finally {
      setLoading(false)
    }
  }

  const setDefaultBank = async (b: any) => {
    try {
      await api.settings.updateBankAccount(b.id, { is_default: true })
      notify(`Default bank set to ${b.bank_name}`)
      await reload()
    } catch (err: any) {
      alert(err?.message || 'Failed to set default bank')
    }
  }

  const deleteBank = async (b: any) => {
    const ok = await useDialogStore.getState().show(
      `Delete bank account "${b.bank_name} (${b.account_number})"?`,
      true,
      'Delete Bank Account'
    )
    if (!ok) return

    try {
      await api.settings.deleteBankAccount(b.id)
      notify('Bank account removed')
      await reload()
    } catch (err: any) {
      alert(err?.message || 'Failed to delete bank account')
    }
  }

  return (
    <div className="space-y-4">
      {bankMode === 'list' && (
        <>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold  text-gray-400">
              Saved Bank Accounts ({bankAccounts.length})
            </span>
            <button onClick={startCreateBank} className="btn-primary text-xs py-1.5 px-3">
              <Plus size={14} /> Add Bank Account
            </button>
          </div>

          {bankAccounts.length === 0 ? (
            <div className="p-8 text-center bg-white/5 border border-white/10 rounded-xl space-y-2">
              <Landmark size={28} className="mx-auto text-gray-500" />
              <p className="text-sm text-gray-300 font-medium">No Bank Accounts Saved</p>
              <p className="text-xs text-gray-500">Add bank accounts to easily link them to your Seller GST profiles.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {bankAccounts.map(b => (
                <div
                  key={b.id}
                  className={`p-4 rounded-xl border transition-all ${
                    b.is_default
                      ? 'border-emerald-500/50 bg-emerald-600/10'
                      : 'border-white/10 bg-white/5 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-white">{b.bank_name}</h3>
                        {b.is_default ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                            ★ Default
                          </span>
                        ) : (
                          <button
                            onClick={() => setDefaultBank(b)}
                            className="text-[11px] text-amber-400 hover:text-amber-300 flex items-center gap-1"
                          >
                            <Star size={12} /> Set as Default
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-4 text-xs text-gray-400 flex-wrap">
                        <span>A/C No: <strong className="font-mono text-white">{b.account_number}</strong></span>
                        <span>IFSC: <strong className="font-mono text-brand-300">{b.ifsc_code}</strong></span>
                        {b.branch_name && <span>Branch: {b.branch_name}</span>}
                      </div>
                      {b.account_holder && (
                        <p className="text-xs text-gray-400">A/C Holder: {b.account_holder}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button
                        onClick={() => startEditBank(b)}
                        className="btn-ghost p-1.5 text-brand-300 hover:text-white"
                        title="Edit Bank"
                      >
                        <Edit3 size={15} />
                      </button>
                      <button
                        onClick={() => deleteBank(b)}
                        className="btn-ghost p-1.5 text-red-400 hover:bg-red-500/20"
                        title="Delete Bank"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {(bankMode === 'create' || bankMode === 'edit') && (
        <form onSubmit={saveBank} className="space-y-4 animate-fadeIn">
          <div className="flex items-center justify-between pb-2 border-b border-white/10">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setBankMode('list')}
                className="btn-ghost p-1 text-gray-400"
              >
                <ArrowLeft size={16} />
              </button>
              <h3 className="text-sm font-bold text-white">
                {bankMode === 'create' ? 'Add Saved Bank Account' : 'Edit Bank Account'}
              </h3>
            </div>
            <label className="flex items-center gap-2 cursor-pointer text-xs text-brand-300">
              <input
                type="checkbox"
                checked={bankForm.is_default}
                onChange={e => setBankForm(f => ({ ...f, is_default: e.target.checked }))}
                className="accent-brand-500 rounded"
              />
              Set as Default Bank
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 sm:col-span-1">
              <label className="label">Bank Name *</label>
              <input
                className="input"
                placeholder="e.g. HDFC Bank"
                value={bankForm.bank_name}
                onChange={e => setBankForm(f => ({ ...f, bank_name: e.target.value }))}
                required
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="label">Account Number *</label>
              <input
                className="input font-mono"
                placeholder="50100012345678"
                value={bankForm.account_number}
                onChange={e => setBankForm(f => ({ ...f, account_number: e.target.value }))}
                required
              />
            </div>

            <div>
              <label className="label">IFSC Code *</label>
              <input
                className="input  font-mono"
                placeholder="HDFC0001234"
                value={bankForm.ifsc_code}
                onChange={e => setBankForm(f => ({ ...f, ifsc_code: e.target.value.toUpperCase() }))}
                required
              />
            </div>
            <div>
              <label className="label">Branch Name</label>
              <input
                className="input"
                placeholder="Main Branch"
                value={bankForm.branch_name}
                onChange={e => setBankForm(f => ({ ...f, branch_name: e.target.value }))}
              />
            </div>

            <div className="col-span-2">
              <label className="label">Account Holder Name</label>
              <input
                className="input"
                placeholder="As per bank passbook"
                value={bankForm.account_holder}
                onChange={e => setBankForm(f => ({ ...f, account_holder: e.target.value }))}
              />
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={loading}
              className="btn-primary flex-1 justify-center py-2.5"
            >
              <Save size={16} /> {loading ? 'Saving…' : bankMode === 'create' ? 'Add Bank Account' : 'Save Changes'}
            </button>
            <button
              type="button"
              onClick={() => setBankMode('list')}
              className="btn-ghost py-2.5 px-4"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
