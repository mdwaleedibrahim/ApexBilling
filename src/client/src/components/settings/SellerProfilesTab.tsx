// components/settings/SellerProfilesTab.tsx — Seller GST profile list and create/edit form
import React, { useState } from 'react'
import { Save, Plus, Trash2, Star, Edit3, ArrowLeft } from 'lucide-react'
import { api } from '../../utils/api'
import { INDIAN_STATES } from '../../utils/gstEngine'
import { useDialogStore } from '../../store/useDialogStore'
import { INITIAL_PROFILE_FORM } from './settingsForms'

interface SellerProfilesTabProps {
  profiles: any[]
  bankAccounts: any[]
  upiAccounts: any[]
  loading: boolean
  setLoading: (loading: boolean) => void
  notify: (text: string) => void
  reload: () => Promise<void>
}

export default function SellerProfilesTab({ profiles, bankAccounts, upiAccounts, loading, setLoading, notify, reload }: SellerProfilesTabProps) {
  const [profileMode, setProfileMode] = useState<'list' | 'create' | 'edit'>('list')
  const [profileForm, setProfileForm] = useState(INITIAL_PROFILE_FORM)

  const startCreateProfile = () => {
    setProfileForm({
      ...INITIAL_PROFILE_FORM,
      is_default: profiles.length === 0,
      bank_account_id: bankAccounts[0]?.id || '',
      active_upi_id: upiAccounts[0]?.upi_id || ''
    })
    setProfileMode('create')
  }

  const startEditProfile = (p: any) => {
    setProfileForm({
      id: p.id,
      business_name: p.business_name || '',
      trade_name: p.trade_name || '',
      gstin: p.gstin || '',
      pan: p.pan || '',
      phone: p.phone || '',
      email: p.email || '',
      address_line1: p.address_line1 || '',
      address_line2: p.address_line2 || '',
      city: p.city || '',
      state_code: p.state_code || '36',
      pincode: p.pincode || '',
      bank_account_id: p.bank_account_id || '',
      active_upi_id: p.active_upi_id || '',
      is_default: !!p.is_default
    })
    setProfileMode('edit')
  }

  const handleGstinChange = (val: string) => {
    const g = val.toUpperCase().slice(0, 15)
    let stateCode = profileForm.state_code
    let pan = profileForm.pan

    if (g.length >= 2) {
      const prefix = g.slice(0, 2)
      if (INDIAN_STATES[prefix]) {
        stateCode = prefix
      }
    }
    if (g.length >= 12 && !pan) {
      pan = g.slice(2, 12)
    }
    setProfileForm(prev => ({ ...prev, gstin: g, state_code: stateCode, pan }))
  }

  const saveProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!profileForm.business_name?.trim() || !profileForm.gstin?.trim() || !profileForm.phone?.trim() || !profileForm.address_line1?.trim() || !profileForm.city?.trim() || !profileForm.pincode?.trim()) {
      alert('Please fill all required fields (Business Name, GSTIN, Phone, Address, City, Pincode)')
      return
    }

    setLoading(true)
    try {
      if (profileMode === 'create') {
        await api.settings.createProfile(profileForm)
        notify('Seller Profile created successfully!')
      } else {
        await api.settings.updateProfile(profileForm.id, profileForm)
        notify('Seller Profile updated successfully!')
      }
      setProfileMode('list')
      await reload()
    } catch (err: any) {
      alert(err?.message || 'Failed to save profile')
    } finally {
      setLoading(false)
    }
  }

  const setDefaultProfile = async (p: any) => {
    try {
      await api.settings.updateProfile(p.id, { is_default: true })
      notify(`"${p.business_name}" is now the default Seller Profile`)
      await reload()
    } catch (err: any) {
      alert(err?.message || 'Failed to set default profile')
    }
  }

  const deleteProfile = async (p: any) => {
    if (profiles.length <= 1) {
      await useDialogStore.getState().show('At least one Seller Profile must be maintained. Cannot delete.', false, 'Delete Restricted')
      return
    }
    const ok = await useDialogStore.getState().show(
      `Delete Seller Profile "${p.business_name}" (${p.gstin})?\n\nPast invoices will still retain their frozen seller snapshot.`,
      true,
      'Delete Seller Profile'
    )
    if (!ok) return

    try {
      await api.settings.deleteProfile(p.id)
      notify('Seller profile removed')
      await reload()
    } catch (err: any) {
      alert(err?.message || 'Failed to delete profile')
    }
  }

  return (
    <div className="space-y-4">
      {profileMode === 'list' && (
        <>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold  text-gray-400">
              Configured Seller GST Profiles ({profiles.length})
            </span>
            <button onClick={startCreateProfile} className="btn-primary text-xs py-1.5 px-3">
              <Plus size={14} /> Add Seller Profile
            </button>
          </div>

          <div className="space-y-3">
            {profiles.map(p => (
              <div
                key={p.id}
                className={`p-4 rounded-xl border transition-all ${
                  p.is_default
                    ? 'border-brand-500/60 bg-brand-600/10 shadow-sm'
                    : 'border-white/10 bg-white/5 hover:border-white/20'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-bold text-white">{p.business_name}</h3>
                      {p.trade_name && (
                        <span className="text-xs text-gray-400">({p.trade_name})</span>
                      )}
                      {p.is_default ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand-500/20 text-brand-300 border border-brand-500/40">
                          ★ Default Seller
                        </span>
                      ) : (
                        <button
                          onClick={() => setDefaultProfile(p)}
                          className="text-[11px] text-amber-400 hover:text-amber-300 flex items-center gap-1"
                        >
                          <Star size={12} /> Set as Default
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-4 text-xs text-gray-400 flex-wrap">
                      <span className="font-mono text-brand-300">GSTIN: {p.gstin}</span>
                      {p.pan && <span>PAN: <span className="font-mono text-gray-300">{p.pan}</span></span>}
                      <span>📞 {p.phone}</span>
                      {p.email && <span>✉️ {p.email}</span>}
                    </div>

                    <p className="text-xs text-gray-400">
                      📍 {p.address_line1}, {p.address_line2 ? `${p.address_line2}, ` : ''}{p.city} - {p.pincode} (State {p.state_code})
                    </p>

                    <div className="flex items-center gap-4 text-[11px] text-gray-400 pt-1 flex-wrap">
                      {p.bank_name ? (
                        <span className="text-emerald-400">
                          🏦 {p.bank_name} ({p.bank_account_no})
                        </span>
                      ) : (
                        <span className="text-gray-500">🏦 No Bank Linked</span>
                      )}
                      {p.active_upi_id ? (
                        <span className="text-sky-400">
                          📱 UPI: {p.active_upi_id}
                        </span>
                      ) : (
                        <span className="text-gray-500">📱 No UPI Linked</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      onClick={() => startEditProfile(p)}
                      className="btn-ghost p-1.5 text-brand-300 hover:text-white"
                      title="Edit Profile"
                    >
                      <Edit3 size={15} />
                    </button>
                    {profiles.length > 1 && (
                      <button
                        onClick={() => deleteProfile(p)}
                        className="btn-ghost p-1.5 text-red-400 hover:bg-red-500/20"
                        title="Delete Profile"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {(profileMode === 'create' || profileMode === 'edit') && (
        <form onSubmit={saveProfile} className="space-y-4 animate-fadeIn">
          <div className="flex items-center justify-between pb-2 border-b border-white/10">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setProfileMode('list')}
                className="btn-ghost p-1 text-gray-400"
              >
                <ArrowLeft size={16} />
              </button>
              <h3 className="text-sm font-bold text-white">
                {profileMode === 'create' ? 'Add New Seller GST Profile' : 'Edit Seller GST Profile'}
              </h3>
            </div>
            <label className="flex items-center gap-2 cursor-pointer text-xs text-brand-300">
              <input
                type="checkbox"
                checked={profileForm.is_default}
                onChange={e => setProfileForm(f => ({ ...f, is_default: e.target.checked }))}
                className="accent-brand-500 rounded"
              />
              Default Profile for Billing
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 sm:col-span-1">
              <label className="label">Business Name *</label>
              <input
                className="input"
                placeholder="e.g. Acme Enterprise Pvt Ltd"
                value={profileForm.business_name}
                onChange={e => setProfileForm(f => ({ ...f, business_name: e.target.value }))}
                required
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="label">Trade Name / Brand (Optional)</label>
              <input
                className="input"
                placeholder="e.g. Acme Retail"
                value={profileForm.trade_name}
                onChange={e => setProfileForm(f => ({ ...f, trade_name: e.target.value }))}
              />
            </div>

            <div>
              <label className="label">GSTIN * (15 Characters)</label>
              <input
                className="input  font-mono"
                placeholder="36AAAAA0000A1Z5"
                maxLength={15}
                value={profileForm.gstin}
                onChange={e => handleGstinChange(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="label">PAN Number</label>
              <input
                className="input  font-mono"
                placeholder="AAAAA0000A"
                maxLength={10}
                value={profileForm.pan}
                onChange={e => setProfileForm(f => ({ ...f, pan: e.target.value.toUpperCase() }))}
              />
            </div>

            <div>
              <label className="label">Phone Number *</label>
              <input
                className="input"
                placeholder="9876543210"
                value={profileForm.phone}
                onChange={e => setProfileForm(f => ({ ...f, phone: e.target.value }))}
                required
              />
            </div>
            <div>
              <label className="label">Email Address</label>
              <input
                className="input"
                type="email"
                placeholder="contact@acme.com"
                value={profileForm.email}
                onChange={e => setProfileForm(f => ({ ...f, email: e.target.value }))}
              />
            </div>

            <div className="col-span-2">
              <label className="label">Address Line 1 *</label>
              <input
                className="input"
                placeholder="Shop No, Building Name, Street"
                value={profileForm.address_line1}
                onChange={e => setProfileForm(f => ({ ...f, address_line1: e.target.value }))}
                required
              />
            </div>
            <div>
              <label className="label">Address Line 2</label>
              <input
                className="input"
                placeholder="Area, Landmark"
                value={profileForm.address_line2}
                onChange={e => setProfileForm(f => ({ ...f, address_line2: e.target.value }))}
              />
            </div>
            <div>
              <label className="label">City *</label>
              <input
                className="input"
                placeholder="Hyderabad"
                value={profileForm.city}
                onChange={e => setProfileForm(f => ({ ...f, city: e.target.value }))}
                required
              />
            </div>

            <div>
              <label className="label">State *</label>
              <select
                className="input"
                value={profileForm.state_code}
                onChange={e => setProfileForm(f => ({ ...f, state_code: e.target.value }))}
              >
                {Object.entries(INDIAN_STATES).map(([code, name]) => (
                  <option key={code} value={code}>{code} — {name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Pincode *</label>
              <input
                className="input font-mono"
                placeholder="500001"
                maxLength={6}
                value={profileForm.pincode}
                onChange={e => setProfileForm(f => ({ ...f, pincode: e.target.value }))}
                required
              />
            </div>

            {/* Profile Bank & UPI Linkage */}
            <div>
              <label className="label">Linked Bank Account</label>
              <select
                className="input"
                value={profileForm.bank_account_id}
                onChange={e => setProfileForm(f => ({ ...f, bank_account_id: e.target.value }))}
              >
                <option value="">None (No bank details printed)</option>
                {bankAccounts.map(b => (
                  <option key={b.id} value={b.id}>
                    {b.bank_name} - {b.account_number} {b.is_default ? '(Default Bank)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label">Default UPI for Scan to Pay</label>
              <select
                className="input"
                value={profileForm.active_upi_id}
                onChange={e => setProfileForm(f => ({ ...f, active_upi_id: e.target.value }))}
              >
                <option value="">None (Use store default)</option>
                {upiAccounts.map(u => (
                  <option key={u.id} value={u.upi_id}>
                    {u.label} ({u.upi_id})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={loading}
              className="btn-primary flex-1 justify-center py-2.5"
            >
              <Save size={16} /> {loading ? 'Saving…' : profileMode === 'create' ? 'Create Profile' : 'Save Changes'}
            </button>
            <button
              type="button"
              onClick={() => setProfileMode('list')}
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
