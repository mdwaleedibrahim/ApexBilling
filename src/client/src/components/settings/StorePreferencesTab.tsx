// components/settings/StorePreferencesTab.tsx — Store & POS billing preference toggles and terms
import React from 'react'
import { Save, QrCode, ShieldCheck, FileText, AlertTriangle, TrendingUp } from 'lucide-react'
import { api } from '../../utils/api'

interface StorePreferencesTabProps {
  storeSettings: any
  setStoreSettings: React.Dispatch<React.SetStateAction<any>>
  loading: boolean
  setLoading: (loading: boolean) => void
  notify: (text: string) => void
  reload: () => Promise<void>
}

export default function StorePreferencesTab({ storeSettings, setStoreSettings, loading, setLoading, notify, reload }: StorePreferencesTabProps) {
  const saveStorePreferences = async () => {
    if (!storeSettings) return
    setLoading(true)
    try {
      await api.settings.updateStorePreferences(storeSettings)
      notify('Store & POS settings saved!')
      await reload()
    } catch (err: any) {
      alert(err?.message || 'Failed to save store settings')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">
        Global Store & POS Billing Preferences
      </span>

      {/* Scan to Pay Toggle */}
      <div className="p-3.5 bg-white/5 border border-white/10 rounded-xl flex items-center justify-between">
        <div className="flex items-center gap-3">
          <QrCode size={18} className="text-brand-400" />
          <div>
            <p className="text-sm font-medium text-gray-200">Scan to Pay QR Code</p>
            <p className="text-xs text-gray-400">Prints dynamic UPI QR code on generated invoices</p>
          </div>
        </div>
        <label className="relative inline-flex items-center cursor-pointer">
          <input
            type="checkbox"
            checked={storeSettings.enable_scan_to_pay !== 0 && storeSettings.enable_scan_to_pay !== false}
            onChange={e => setStoreSettings((s: any) => ({ ...s, enable_scan_to_pay: e.target.checked ? 1 : 0 }))}
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-600"></div>
        </label>
      </div>

      {/* POS Purchase Price Toggle */}
      <div className="p-3.5 bg-white/5 border border-white/10 rounded-xl flex items-center justify-between">
        <div className="flex items-center gap-3">
          <FileText size={18} className="text-emerald-400" />
          <div>
            <p className="text-sm font-medium text-gray-200">Show Purchase Price in POS Billing</p>
            <p className="text-xs text-gray-400">Displays purchase price column in POS billing table (hidden on customer invoices)</p>
          </div>
        </div>
        <label className="relative inline-flex items-center cursor-pointer">
          <input
            type="checkbox"
            checked={!!storeSettings.show_purchase_price_in_pos}
            onChange={e => setStoreSettings((s: any) => ({ ...s, show_purchase_price_in_pos: e.target.checked ? 1 : 0 }))}
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-600"></div>
        </label>
      </div>

      {/* POS Profit / Loss Estimate Toggle */}
      <div className="p-3.5 bg-white/5 border border-white/10 rounded-xl flex items-center justify-between">
        <div className="flex items-center gap-3">
          <ShieldCheck size={18} className="text-amber-400" />
          <div>
            <p className="text-sm font-medium text-gray-200">Show Profit / Loss Estimate in POS Billing</p>
            <p className="text-xs text-gray-400">Shows bill profit margin in POS checkout summary (hidden on customer invoices)</p>
          </div>
        </div>
        <label className="relative inline-flex items-center cursor-pointer">
          <input
            type="checkbox"
            checked={storeSettings.show_profit_loss_in_pos !== 0 && storeSettings.show_profit_loss_in_pos !== false}
            onChange={e => setStoreSettings((s: any) => ({ ...s, show_profit_loss_in_pos: e.target.checked ? 1 : 0 }))}
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-600"></div>
        </label>
      </div>

      {/* Records History Profit Toggle */}
      <div className="p-3.5 bg-white/5 border border-white/10 rounded-xl flex items-center justify-between">
        <div className="flex items-center gap-3">
          <TrendingUp size={18} className="text-emerald-400" />
          <div>
            <p className="text-sm font-medium text-gray-200">Show Profit in Records History</p>
            <p className="text-xs text-gray-400">Display Profit column in Records list showing realized profit for invoices</p>
          </div>
        </div>
        <label className="relative inline-flex items-center cursor-pointer">
          <input
            type="checkbox"
            checked={storeSettings.show_profit_in_records !== 0 && storeSettings.show_profit_in_records !== false}
            onChange={e => setStoreSettings((s: any) => ({ ...s, show_profit_in_records: e.target.checked ? 1 : 0 }))}
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-600"></div>
        </label>
      </div>

      {/* Restrict sale quantity to stock quantity toggle */}
      <div className="p-3.5 bg-white/5 border border-white/10 rounded-xl flex items-center justify-between">
        <div className="flex items-center gap-3">
          <AlertTriangle size={18} className="text-red-400" />
          <div>
            <p className="text-sm font-medium text-gray-200">Restrict Sales to Available Stock</p>
            <p className="text-xs text-gray-400">Do not allow POS bill quantity to exceed the product's available stock inventory</p>
          </div>
        </div>
        <label className="relative inline-flex items-center cursor-pointer">
          <input
            type="checkbox"
            checked={storeSettings.restrict_sales_to_stock_qty !== 0 && storeSettings.restrict_sales_to_stock_qty !== false}
            onChange={e => setStoreSettings((s: any) => ({ ...s, restrict_sales_to_stock_qty: e.target.checked ? 1 : 0 }))}
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-600"></div>
        </label>
      </div>

      {/* Show HSN Column in Invoices & Quotations Toggle */}
      <div className="p-3.5 bg-white/5 border border-white/10 rounded-xl flex items-center justify-between">
        <div className="flex items-center gap-3">
          <FileText size={18} className="text-cyan-400" />
          <div>
            <p className="text-sm font-medium text-gray-200">Show HSN/SAC Column in Invoices & Quotations</p>
            <p className="text-xs text-gray-400">Display HSN/SAC code column in A4 print layout for billing invoices and quotations</p>
          </div>
        </div>
        <label className="relative inline-flex items-center cursor-pointer">
          <input
            type="checkbox"
            checked={storeSettings.show_hsn_column !== 0 && storeSettings.show_hsn_column !== false}
            onChange={e => setStoreSettings((s: any) => ({ ...s, show_hsn_column: e.target.checked ? 1 : 0 }))}
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-600"></div>
        </label>
      </div>

      {/* Terms & Conditions */}
      <div className="space-y-3 pt-2">
        <div>
          <label className="label">Default Invoice Terms & Conditions (One clause per line)</label>
          <textarea
            className="input h-20 resize-none font-sans text-xs leading-relaxed"
            value={(() => {
              try {
                const parsed = typeof storeSettings.invoice_terms === 'string' ? JSON.parse(storeSettings.invoice_terms) : storeSettings.invoice_terms
                return Array.isArray(parsed) ? parsed.join('\n') : (storeSettings.invoice_terms || '')
              } catch {
                return storeSettings.invoice_terms || ''
              }
            })()}
            onChange={e => {
              const lines = e.target.value.split('\n')
              setStoreSettings((s: any) => ({ ...s, invoice_terms: JSON.stringify(lines) }))
            }}
            placeholder={"Goods once sold can't be returned\nGoods can be exchanged with valid bill within 7 days of purchase\nAll disputes are subjected to Nalgonda jurisdiction only"}
          />
        </div>

        <div>
          <label className="label">Default Quotation Terms & Conditions (One clause per line)</label>
          <textarea
            className="input h-16 resize-none font-sans text-xs leading-relaxed"
            value={(() => {
              try {
                const parsed = typeof storeSettings.quotation_terms === 'string' ? JSON.parse(storeSettings.quotation_terms) : storeSettings.quotation_terms
                return Array.isArray(parsed) ? parsed.join('\n') : (storeSettings.quotation_terms || '')
              } catch {
                return storeSettings.quotation_terms || ''
              }
            })()}
            onChange={e => {
              const lines = e.target.value.split('\n')
              setStoreSettings((s: any) => ({ ...s, quotation_terms: JSON.stringify(lines) }))
            }}
            placeholder="Quotation valid for 3 days only"
          />
        </div>
      </div>

      <button
        onClick={saveStorePreferences}
        disabled={loading}
        className="btn-primary w-full justify-center py-2.5"
      >
        <Save size={16} /> {loading ? 'Saving…' : 'Save Store Preferences'}
      </button>
    </div>
  )
}
