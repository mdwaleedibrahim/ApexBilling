import { Banknote, QrCode, Clock, CheckCircle2 } from 'lucide-react'
import { useBillingStore } from '../../../store/useBillingStore'
import { formatINR } from '../../../utils/upiHelper'

const MODE_ICONS: Record<string, any> = {
  CASH: Banknote, UPI: QrCode, CREDIT: Clock
}

/** Payment mode buttons / "fully settled" notice (Requirement 3) */
export function PaymentModeSelector({ isOriginallyPaid, isTotalIncreased, isRegisteredCustomer, deltaAmount, setError }: {
  isOriginallyPaid: boolean
  isTotalIncreased: boolean
  isRegisteredCustomer: boolean
  deltaAmount: number
  setError: (msg: string) => void
}) {
  const store = useBillingStore()
  const { totals, paymentMode, setPaymentMode } = store
  return (
    <>
          {/* Requirement 3: If invoice was fully paid and total is unchanged, disable payment modes */}
          {isOriginallyPaid && !isTotalIncreased ? (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl space-y-1">
              <div className="flex items-center gap-2 text-emerald-400 font-semibold text-xs">
                <CheckCircle2 size={16} /> Invoice Fully Settled ({formatINR(store.originalGrandTotal || totals.grandTotal)})
              </div>
              <p className="text-[11px] text-gray-400">
                All payments are complete. Payment modes are disabled because the invoice total has not increased.
              </p>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="label !mb-0 font-medium">
                  {isOriginallyPaid && isTotalIncreased
                    ? `Payment Mode for Extra Amount (${formatINR(deltaAmount)})`
                    : 'Payment Mode'}
                </label>
                {isOriginallyPaid && isTotalIncreased && (
                  <span className="text-[11px] font-semibold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                    + {formatINR(deltaAmount)} New Due
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['CASH', 'UPI', 'CREDIT'] as const).map(m => {
                  const Icon = MODE_ICONS[m] || Banknote
                  const isCreditDisabled = m === 'CREDIT' && !isRegisteredCustomer
                  return (
                    <button key={m}
                      onClick={() => {
                        if (isCreditDisabled) {
                          setError('Credit is only allowed for registered customers with a phone number.')
                          return
                        }
                        setError('')
                        setPaymentMode(m)
                      }}
                      title={isCreditDisabled ? 'Credit is only allowed for registered customers' : m}
                      className={`flex flex-col items-center gap-1 py-2.5 rounded-xl text-xs transition-all font-medium
                        ${paymentMode === m ? 'bg-brand-600 text-white shadow-lg shadow-brand-600/30' : isCreditDisabled ? 'bg-white/5 text-gray-600 opacity-60 cursor-not-allowed' : 'bg-white/5 text-gray-400 hover:bg-white/10'}`}>
                      <Icon size={16} />
                      <span className="text-[11px]">{m}</span>
                    </button>
                  )
                })}
              </div>
              {paymentMode === 'CREDIT' && !isRegisteredCustomer && (
                <div className="mt-2 p-2.5 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-400">
                  ⚠️ Credit is only allowed for registered customers. Please select or add a customer with a valid phone number.
                </div>
              )}
            </div>
          )}
    </>
  )
}

/** UPI account selector (or the single configured UPI) shown in UPI payment mode */
export function UpiAccountSelector({ upiAccounts, sellerProfile }: { upiAccounts: any[]; sellerProfile: any }) {
  const store = useBillingStore()
  return (
            upiAccounts.length >= 2 ? (
              <div>
                <label className="label">Select Scan to Pay UPI Account</label>
                <select
                  className="input text-xs font-mono !bg-[#111827] !border-gray-700 text-gray-100"
                  style={{ backgroundColor: '#111827', opacity: 1 }}
                  value={store.selectedUpiId || upiAccounts.find((a: any) => a.is_default)?.upi_id || upiAccounts[0]?.upi_id}
                  onChange={e => store.setSelectedUpiId(e.target.value)}
                >
                  {upiAccounts.map((a: any) => (
                    <option key={a.id} value={a.upi_id} style={{ backgroundColor: '#111827', color: '#f3f4f6' }}>
                      {a.label} — {a.upi_id} ({a.payee_name}) {a.is_default ? '★ Default' : ''}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="text-xs text-brand-300 bg-[#111827] border border-gray-700 rounded-xl p-2.5 flex items-center justify-between" style={{ backgroundColor: '#111827' }}>
                <span>Scan to Pay UPI:</span>
                <span className="font-mono font-semibold text-emerald-400">
                  {sellerProfile?.active_upi_id || upiAccounts.find((a: any) => a.is_default)?.upi_id || upiAccounts[0]?.upi_id || (sellerProfile?.phone ? `${sellerProfile.phone}@upi` : 'Configured in Settings')}
                </span>
              </div>
            )
  )
}

/** Requirement 1: Toggle for QR code (delta or full) for updated invoice with cash or UPI when total changes */
export function QrAmountToggle({ deltaAmount }: { deltaAmount: number }) {
  const { totals, qrAmountType, setQrAmountType } = useBillingStore()
  return (
    <div className="p-3 bg-brand-500/10 border border-brand-500/20 rounded-xl space-y-2">
      <div className="flex items-center justify-between">
        <label className="label !mb-0 text-brand-300 font-semibold flex items-center gap-1.5">
          <QrCode size={14} /> Generate QR Code For:
        </label>
        <span className="text-[11px] text-gray-400">
          {(qrAmountType || 'DELTA') === 'DELTA' ? `Delta: ${formatINR(deltaAmount)}` : `Full: ${formatINR(totals.grandTotal)}`}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setQrAmountType('DELTA')}
          className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${(qrAmountType || 'DELTA') === 'DELTA'
              ? 'bg-brand-600 text-white shadow-md shadow-brand-600/30 ring-1 ring-brand-400'
              : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
            }`}
        >
          Extra only ({formatINR(deltaAmount)})
        </button>
        <button
          type="button"
          onClick={() => setQrAmountType('FULL')}
          className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${qrAmountType === 'FULL'
              ? 'bg-brand-600 text-white shadow-md shadow-brand-600/30 ring-1 ring-brand-400'
              : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
            }`}
        >
          Full amount ({formatINR(totals.grandTotal)})
        </button>
      </div>
    </div>
  )
}
