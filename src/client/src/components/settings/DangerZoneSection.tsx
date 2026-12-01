// components/settings/DangerZoneSection.tsx — Destructive data cleanup with multi-step confirmation
import { useState } from 'react'
import { AlertTriangle, AlertOctagon } from 'lucide-react'
import { useDialogStore } from '../../store/useDialogStore'

export default function DangerZoneSection({ reload }: { reload: () => Promise<void> }) {
  const [cleanupMsg, setCleanupMsg] = useState({ type: '', text: '' })
  const [cleanupLoading, setCleanupLoading] = useState(false)

  const handleCleanup = async (scope: 'billing' | 'inventory' | 'customers' | 'all') => {
    const scopeLabel = scope === 'billing' ? 'all Billing & Invoice records'
      : scope === 'inventory' ? 'all Inventory & Products'
      : scope === 'customers' ? 'all Customers/Clients'
      : 'ALL data (billing, inventory, customers)'

    const first = await useDialogStore.getState().show(`⚠️ Warning: This will permanently delete ${scopeLabel}.\n\nThis action CANNOT be undone. Are you sure?`, true, 'Danger Zone Warning')
    if (!first) return

    const second = await useDialogStore.getState().show(`🚨 Final confirmation: Permanently delete ${scopeLabel}?\n\nClick OK to proceed to text confirmation.`, true, 'Final Confirmation')
    if (!second) return

    const typed = await useDialogStore.getState().prompt(`Type DELETE (all caps) to confirm permanent deletion of ${scopeLabel}:`, 'DELETE', 'Confirm Action')
    if (typed?.trim() !== 'DELETE') {
      setCleanupMsg({ type: 'error', text: 'Cleanup cancelled — confirmation text did not match.' })
      return
    }

    setCleanupLoading(true)
    setCleanupMsg({ type: '', text: '' })
    try {
      const res = await fetch('/api/admin/cleanup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scope, confirm: true }) })
      if (!res.ok) {
        const errorData = await res.json().catch(() => null)
        throw new Error(errorData?.error || `Server returned code ${res.status}`)
      }
      setCleanupMsg({ type: 'success', text: `✓ Successfully deleted ${scopeLabel}. Reloading app...` })
      await reload()
      setTimeout(() => {
        window.location.reload()
      }, 1500)
    } catch (err: any) {
      setCleanupMsg({ type: 'error', text: err?.message || 'Cleanup failed.' })
    } finally {
      setCleanupLoading(false)
    }
  }

  return (
      <div className="p-4 bg-red-900/20 border border-red-500/40 rounded-xl space-y-4">
        <div className="flex items-center gap-2">
          <AlertOctagon size={18} className="text-red-400" />
          <div>
            <p className="text-sm font-bold text-red-300">Danger Zone — Delete Data</p>
            <p className="text-xs text-red-400/70">Permanently removes records. Seller profiles & settings are always preserved.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            onClick={() => handleCleanup('billing')}
            disabled={cleanupLoading}
            className="flex flex-col items-start gap-1 p-3 rounded-xl border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 transition-colors text-left"
          >
            <span className="text-xs font-bold text-red-300">Clear Billing Data</span>
            <span className="text-[11px] text-red-400/70">Delete all invoices, quotations & memory slots</span>
          </button>

          <button
            onClick={() => handleCleanup('inventory')}
            disabled={cleanupLoading}
            className="flex flex-col items-start gap-1 p-3 rounded-xl border border-orange-500/30 bg-orange-500/10 hover:bg-orange-500/20 transition-colors text-left"
          >
            <span className="text-xs font-bold text-orange-300">Clear Inventory</span>
            <span className="text-[11px] text-orange-400/70">Delete all products from inventory</span>
          </button>

          <button
            onClick={() => handleCleanup('customers')}
            disabled={cleanupLoading}
            className="flex flex-col items-start gap-1 p-3 rounded-xl border border-yellow-500/30 bg-yellow-500/10 hover:bg-yellow-500/20 transition-colors text-left"
          >
            <span className="text-xs font-bold text-yellow-300">Clear Customers</span>
            <span className="text-[11px] text-yellow-400/70">Delete all registered customer/client profiles</span>
          </button>

          <button
            onClick={() => handleCleanup('all')}
            disabled={cleanupLoading}
            className="flex flex-col items-start gap-1 p-3 rounded-xl border border-red-600/50 bg-red-600/15 hover:bg-red-600/25 transition-colors text-left"
          >
            <span className="text-xs font-bold text-red-200">⚠ Wipe All Data</span>
            <span className="text-[11px] text-red-400/70">Delete billing, inventory & customers</span>
          </button>
        </div>

        {cleanupMsg.text && (
          <div className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
            cleanupMsg.type === 'error' ? 'bg-red-500/20 text-red-300 border border-red-500/30' :
            'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
          }`}>
            {cleanupMsg.type === 'error' && <AlertTriangle size={14} />}
            <span>{cleanupMsg.text}</span>
          </div>
        )}
      </div>
  )
}
