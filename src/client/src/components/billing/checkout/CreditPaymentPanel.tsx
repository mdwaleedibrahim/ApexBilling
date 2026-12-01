import { Banknote, QrCode } from 'lucide-react'
import { useBillingStore } from '../../../store/useBillingStore'
import { formatINR } from '../../../utils/upiHelper'

/** Payment status & partial/full payment mode controls for Credit invoices */
export default function CreditPaymentPanel({ upiAccounts, sellerProfile, isOriginallyPaid, isTotalIncreased }: {
  upiAccounts: any[]
  sellerProfile: any
  isOriginallyPaid: boolean
  isTotalIncreased: boolean
}) {
  const store = useBillingStore()
  const { totals, paymentMode, paymentStatus, setPaymentStatus, editingDocId,
    paidAmount, setPaidAmount, partialPaymentMode, setPartialPaymentMode } = store
  return (
    <div className="space-y-3 p-3 bg-amber-500/5 border border-amber-500/20 rounded-xl">
      <div>
        <label className="label text-amber-300 font-medium">Payment Status</label>
        <select
          className="input !bg-[#111827] !border-gray-700 text-gray-100"
          style={{ backgroundColor: '#111827', opacity: 1 }}
          value={paymentStatus}
          onChange={e => setPaymentStatus(e.target.value)}
        >
          {/* Requirement 2: Once partial payment is done, hide Unpaid (Full credit) */}
          {(!editingDocId || (store.previouslyPaidAmount || 0) === 0) && (
            <option value="UNPAID" style={{ backgroundColor: '#111827', color: '#f3f4f6' }}>Unpaid (Full Credit)</option>
          )}
          <option value="PARTIAL" style={{ backgroundColor: '#111827', color: '#f3f4f6' }}>Partial Payment</option>
          <option value="PAID" style={{ backgroundColor: '#111827', color: '#f3f4f6' }}>Paid in Full</option>
        </select>
      </div>

      {/* Requirement 6: Partial Payment Details (Amount + Cash/UPI Options + Aggregate Paid) */}
      {paymentStatus === 'PARTIAL' && (
        <div className="space-y-3 pt-2 border-t border-amber-500/20">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="label !mb-0 text-gray-300 font-semibold">
                {editingDocId ? 'Additional Partial Payment' : 'Partial Amount Paid'}
              </label>
              <span className="text-xs text-gray-400">Total: {formatINR(totals.grandTotal)}</span>
            </div>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-medium">₹</span>
              <input
                type="number"
                min={0}
                max={Math.max(0, totals.grandTotal - (store.previouslyPaidAmount || 0))}
                step={1}
                className="input pl-7 font-semibold text-emerald-400"
                placeholder="Enter amount paid"
                value={paidAmount || ''}
                onChange={e => {
                  const val = parseFloat(e.target.value) || 0
                  const maxPayable = Math.max(0, totals.grandTotal - (store.previouslyPaidAmount || 0))
                  setPaidAmount(Math.min(maxPayable, Math.max(0, val)))
                }}
              />
            </div>

            {/* Requirement 6: Total Partial amount paid (aggregate of all partial amounts) shown above Remaining balance in green */}
            {editingDocId && store.previouslyPaidAmount > 0 && (
              <div className="flex items-center justify-between text-xs mt-2 px-2 py-1 bg-emerald-500/15 border border-emerald-500/30 rounded-lg text-emerald-300 font-medium">
                <span>Total Partial Amount Paid:</span>
                <span className="font-bold">{formatINR(store.previouslyPaidAmount)}</span>
              </div>
            )}

            <div className="flex items-center justify-between text-xs mt-1.5 px-1">
              <span className="text-gray-400">Remaining Balance:</span>
              <span className="font-bold text-amber-400">
                {formatINR(Math.max(0, totals.grandTotal - ((store.previouslyPaidAmount || 0) + (paidAmount || 0))))}
              </span>
            </div>
          </div>

          <div>
            <label className="label text-gray-300 font-semibold">Partial Payment Mode</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPartialPaymentMode('CASH')}
                className={`flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold transition-all ${partialPaymentMode === 'CASH'
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30 ring-1 ring-emerald-400'
                    : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                  }`}
              >
                <Banknote size={15} /> Cash
              </button>
              <button
                type="button"
                onClick={() => setPartialPaymentMode('UPI')}
                className={`flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold transition-all ${partialPaymentMode === 'UPI'
                    ? 'bg-brand-600 text-white shadow-md shadow-brand-600/30 ring-1 ring-brand-400'
                    : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                  }`}
              >
                <QrCode size={15} /> UPI / QR
              </button>
            </div>
          </div>

          {partialPaymentMode === 'UPI' && (
            upiAccounts.length >= 2 ? (
              <div>
                <label className="label text-xs">UPI Account for Partial Payment</label>
                <select
                  className="input text-xs font-mono !bg-[#111827] !border-gray-700 text-gray-100"
                  style={{ backgroundColor: '#111827', opacity: 1 }}
                  value={store.selectedUpiId || upiAccounts.find((a: any) => a.is_default)?.upi_id || upiAccounts[0]?.upi_id}
                  onChange={e => store.setSelectedUpiId(e.target.value)}
                >
                  {upiAccounts.map((a: any) => (
                    <option key={a.id} value={a.upi_id} style={{ backgroundColor: '#111827', color: '#f3f4f6' }}>
                      {a.label} — {a.upi_id} ({a.payee_name})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="text-xs text-brand-300 bg-[#111827] border border-gray-700 rounded-xl p-2 flex items-center justify-between" style={{ backgroundColor: '#111827' }}>
                <span>UPI Payee:</span>
                <span className="font-mono font-semibold text-emerald-400">
                  {sellerProfile?.active_upi_id || upiAccounts[0]?.upi_id || (sellerProfile?.phone ? `${sellerProfile.phone}@upi` : 'Default')}
                </span>
              </div>
            )
          )}
        </div>
      )}

      {/* Requirement 7: Paid in full should display Cash & UPI payment modes same as partial payment mode */}
      {paymentStatus === 'PAID' && (
        <div className="space-y-3 pt-2 border-t border-amber-500/20">
          {editingDocId && store.previouslyPaidAmount > 0 && (
            <div className="flex items-center justify-between text-xs px-2 py-1 bg-emerald-500/15 border border-emerald-500/30 rounded-lg text-emerald-300 font-medium">
              <span>Total Partial Amount Paid:</span>
              <span className="font-bold">{formatINR(store.previouslyPaidAmount)}</span>
            </div>
          )}
          <div className="flex items-center justify-between text-xs px-1">
            <span className="text-gray-400">Final Payment Amount:</span>
            <span className="font-bold text-emerald-400">
              {formatINR(Math.max(0, totals.grandTotal - (store.previouslyPaidAmount || 0)))}
            </span>
          </div>

          <div>
            <label className="label text-gray-300 font-semibold">Payment Mode</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPartialPaymentMode('CASH')}
                className={`flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold transition-all ${partialPaymentMode === 'CASH'
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30 ring-1 ring-emerald-400'
                    : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                  }`}
              >
                <Banknote size={15} /> Cash
              </button>
              <button
                type="button"
                onClick={() => setPartialPaymentMode('UPI')}
                className={`flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold transition-all ${partialPaymentMode === 'UPI'
                    ? 'bg-brand-600 text-white shadow-md shadow-brand-600/30 ring-1 ring-brand-400'
                    : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                  }`}
              >
                <QrCode size={15} /> UPI / QR
              </button>
            </div>
          </div>

          {partialPaymentMode === 'UPI' && (
            upiAccounts.length >= 2 ? (
              <div>
                <label className="label text-xs">UPI Account for Full Payment</label>
                <select
                  className="input text-xs font-mono !bg-[#111827] !border-gray-700 text-gray-100"
                  style={{ backgroundColor: '#111827', opacity: 1 }}
                  value={store.selectedUpiId || upiAccounts.find((a: any) => a.is_default)?.upi_id || upiAccounts[0]?.upi_id}
                  onChange={e => store.setSelectedUpiId(e.target.value)}
                >
                  {upiAccounts.map((a: any) => (
                    <option key={a.id} value={a.upi_id} style={{ backgroundColor: '#111827', color: '#f3f4f6' }}>
                      {a.label} — {a.upi_id} ({a.payee_name})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="text-xs text-brand-300 bg-[#111827] border border-gray-700 rounded-xl p-2 flex items-center justify-between" style={{ backgroundColor: '#111827' }}>
                <span>UPI Payee:</span>
                <span className="font-mono font-semibold text-emerald-400">
                  {sellerProfile?.active_upi_id || upiAccounts[0]?.upi_id || (sellerProfile?.phone ? `${sellerProfile.phone}@upi` : 'Default')}
                </span>
              </div>
            )
          )}
        </div>
      )}
    </div>
  )
}
