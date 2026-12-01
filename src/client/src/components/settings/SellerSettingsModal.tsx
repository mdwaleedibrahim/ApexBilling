// components/settings/SellerSettingsModal.tsx — Multi-Seller Profiles, Bank Accounts & Admin
import { useEffect, useState } from 'react'
import { X, Building2, Check } from 'lucide-react'
import { api } from '../../utils/api'
import { useDataStore } from '../../store/useDataStore'
import type { TabType } from './settingsForms'
import SellerProfilesTab from './SellerProfilesTab'
import BankAccountsTab from './BankAccountsTab'
import UpiAccountsTab from './UpiAccountsTab'
import StorePreferencesTab from './StorePreferencesTab'
import AdminTab from './AdminTab'

export default function SellerSettingsModal({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<TabType>('profiles')
  // Bumped on every tab click so each tab remounts with its list/form state reset
  const [resetKey, setResetKey] = useState(0)
  const [profiles, setProfiles] = useState<any[]>(() => useDataStore.getState().profiles)
  const [bankAccounts, setBankAccounts] = useState<any[]>(() => useDataStore.getState().bankAccounts)
  const [upiAccounts, setUpiAccounts] = useState<any[]>(() => useDataStore.getState().upiAccounts)
  const [storeSettings, setStoreSettings] = useState<any>(() => useDataStore.getState().storeSettings)
  const [loading, setLoading] = useState(false)
  const [msg, setMsg] = useState('')

  const load = async () => {
    try {
      const res = await api.settings.getProfiles()
      if (res) {
        setProfiles(res.profiles || [])
        setBankAccounts(res.bankAccounts || [])
        setUpiAccounts(res.upiAccounts || [])
        setStoreSettings(res.storeSettings || {})
        useDataStore.getState().setProfilesData(res)
      }
    } catch (err) {
      console.error('Error loading settings data:', err)
    }
  }

  useEffect(() => { load() }, [])

  const notify = (text: string) => {
    setMsg(text)
    setTimeout(() => setMsg(''), 2500)
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box w-full max-w-3xl max-h-[92vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
          <div>
            <h2 className="section-title text-xl flex items-center gap-2">
              <Building2 size={20} className="text-brand-400" /> Settings & Administration
            </h2>
            <p className="text-xs text-gray-400">Manage multi-seller GST profiles, bank accounts, POS preferences and data backups</p>
          </div>
          <button onClick={onClose} className="btn-ghost p-1.5"><X size={18} /></button>
        </div>

        {/* Global Toast Notification */}
        {msg && (
          <div className="mb-4 px-3.5 py-2 bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 rounded-xl text-xs font-semibold flex items-center gap-2 animate-fadeIn">
            <Check size={14} /> {msg}
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex gap-1 mb-5 bg-white/5 p-1 rounded-xl">
          {[
            { id: 'profiles', label: '🏢 Seller Profiles' },
            { id: 'bank', label: '🏦 Bank Accounts' },
            { id: 'upi', label: '📱 UPI Accounts' },
            { id: 'store', label: '⚙️ Store & POS' },
            { id: 'admin', label: '🛡️ Admin' }
          ].map(t => (
            <button
              key={t.id}
              onClick={() => {
                setTab(t.id as TabType)
                setResetKey(k => k + 1)
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all ${
                tab === t.id
                  ? 'bg-brand-600 text-white shadow-md'
                  : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>


        <div className={tab === 'profiles' ? '' : 'hidden'}>
          <SellerProfilesTab
            key={resetKey}
            profiles={profiles}
            bankAccounts={bankAccounts}
            upiAccounts={upiAccounts}
            loading={loading}
            setLoading={setLoading}
            notify={notify}
            reload={load}
          />
        </div>
        <div className={tab === 'bank' ? '' : 'hidden'}>
          <BankAccountsTab
            key={resetKey}
            bankAccounts={bankAccounts}
            loading={loading}
            setLoading={setLoading}
            notify={notify}
            reload={load}
          />
        </div>
        <div className={tab === 'upi' ? '' : 'hidden'}>
          <UpiAccountsTab
            upiAccounts={upiAccounts}
            setUpiAccounts={setUpiAccounts}
            notify={notify}
            reload={load}
          />
        </div>
        <div className={tab === 'store' ? '' : 'hidden'}>
          {storeSettings && (
          <StorePreferencesTab
            storeSettings={storeSettings}
            setStoreSettings={setStoreSettings}
            loading={loading}
            setLoading={setLoading}
            notify={notify}
            reload={load}
          />
          )}
        </div>
        <div className={tab === 'admin' ? '' : 'hidden'}><AdminTab /></div>
      </div>
    </div>
  )
}
