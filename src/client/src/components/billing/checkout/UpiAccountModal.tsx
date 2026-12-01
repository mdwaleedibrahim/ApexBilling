import { X, QrCode } from 'lucide-react'

/** Multi-UPI Account Chooser Modal (when >= 2 accounts exist) */
export default function UpiAccountModal({ upiAccounts, onClose, onSelect }: {
  upiAccounts: any[]
  onClose: () => void
  onSelect: (account: any) => void
}) {
  return (
    <div className="modal-backdrop" onClick={() => onClose()}>
      <div className="bg-[#111827] border border-gray-700 rounded-2xl shadow-2xl p-5 max-w-md w-full space-y-4" style={{ backgroundColor: '#111827', opacity: 1 }} onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="section-title text-base flex items-center gap-2 mb-0 text-white">
            <QrCode size={18} className="text-brand-400" /> Select UPI Account
          </h3>
          <button onClick={() => onClose()} className="btn-ghost p-1"><X size={16} /></button>
        </div>
        <p className="text-xs text-gray-400">Select which UPI account to generate the payment QR code for:</p>
        <div className="space-y-2 max-h-60 overflow-y-auto">
          {upiAccounts.map((a: any) => (
            <div
              key={a.id}
              onClick={() => {
                onSelect(a)
              }}
              className="p-3 rounded-xl border border-gray-700 bg-gray-800 hover:bg-brand-900/40 hover:border-brand-500 cursor-pointer transition-all flex items-center justify-between"
            >
              <div>
                <p className="font-medium text-sm text-white">{a.label} {a.is_default ? <span className="text-xs text-brand-400 ml-1">★ Default</span> : ''}</p>
                <p className="text-xs font-mono text-brand-300">{a.upi_id}</p>
                <p className="text-[11px] text-gray-400">{a.payee_name}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
