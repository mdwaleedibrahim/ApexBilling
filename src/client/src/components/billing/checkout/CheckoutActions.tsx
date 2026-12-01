import { Banknote, QrCode, Clock } from 'lucide-react'
import { useBillingStore } from '../../../store/useBillingStore'
import { formatINR } from '../../../utils/upiHelper'

/** Action Buttons: checkout / update / save depending on doc type, edit state and payment mode */
export default function CheckoutActions({ loading, isOriginallyPaid, isTotalIncreased, deltaAmount, handleSubmit, handleUpiCheckout }: {
  loading: boolean
  isOriginallyPaid: boolean
  isTotalIncreased: boolean
  deltaAmount: number
  handleSubmit: (mode?: string, status?: string) => void | Promise<void>
  handleUpiCheckout: () => void
}) {
  const store = useBillingStore()
  const { totals, paymentMode, paymentStatus, docType, setDocType, editingDocId,
    paidAmount, partialPaymentMode, qrAmountType } = store
  return (
  <div className="space-y-2">
    {docType === 'INVOICE' ? (
      /* Case 1: Fresh bill and cart total is zero */
      (!editingDocId && totals.grandTotal <= 0) ? (
        <button disabled className="btn-primary w-full justify-center py-3 text-sm font-semibold opacity-50 cursor-not-allowed bg-gray-800 text-gray-400 border-gray-700">
          Add items to bill to checkout
        </button>
      ) : /* Case 2: Editing settled invoice and total is unchanged */
        (isOriginallyPaid && !isTotalIncreased) ? (
          <button
            onClick={() => handleSubmit(store.originalPaymentMode || 'CASH', 'PAID')}
            disabled={loading}
            className="btn-primary w-full justify-center py-3 text-base font-semibold"
          >
            {loading ? 'Saving…' : 'Update Invoice'}
          </button>
        ) : /* Case 3: Editing settled invoice with increased total */
          (isOriginallyPaid && isTotalIncreased) ? (
            paymentMode === 'CREDIT' ? (
              <button
                onClick={() => handleSubmit('CREDIT', paymentStatus)}
                disabled={loading}
                className="btn-primary w-full justify-center py-3 text-base font-semibold bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 border-0 shadow-lg shadow-amber-600/30"
              >
                <Clock size={18} />{' '}
                {loading
                  ? 'Saving…'
                  : paymentStatus === 'PARTIAL'
                    ? `Update Invoice (Paid ${formatINR(paidAmount || 0)} via ${partialPaymentMode})`
                    : paymentStatus === 'PAID'
                      ? `Update & Settle ${formatINR(deltaAmount)} via ${partialPaymentMode}`
                      : `Update Invoice (Extra ${formatINR(deltaAmount)} on Credit)`}
              </button>
            ) : (() => {
              const isFullSelected = qrAmountType === 'FULL'
              const effectiveCollectAmount = isFullSelected ? totals.grandTotal : deltaAmount
              return (
                <>
                  <button
                    onClick={() => handleSubmit(paymentMode === 'UPI' ? 'UPI' : 'CASH', 'PAID')}
                    disabled={loading}
                    className="btn-primary w-full justify-center py-3 text-base font-semibold"
                  >
                    {paymentMode === 'UPI' ? <QrCode size={18} /> : <Banknote size={18} />}
                    {' '}{loading ? 'Saving…' : `Update & Collect ${formatINR(effectiveCollectAmount)} via ${paymentMode} (${paymentMode === 'UPI' ? 'F8' : 'F7'})`}
                  </button>
                  {paymentMode === 'CASH' && (
                    <button onClick={handleUpiCheckout} disabled={loading} className="btn-secondary w-full justify-center py-2.5">
                      <QrCode size={16} /> UPI / QR Checkout ({formatINR(effectiveCollectAmount)}) (F8)
                    </button>
                  )}
                  {paymentMode === 'UPI' && (
                    <button onClick={() => handleSubmit('CASH', 'PAID')} disabled={loading} className="btn-secondary w-full justify-center py-2.5">
                      <Banknote size={16} /> Pay {isFullSelected ? 'Full' : 'Extra'} via Cash ({formatINR(effectiveCollectAmount)}) (F7)
                    </button>
                  )}
                </>
              )
            })()
          ) : /* Case 4: Standard invoice (New with total > 0, or editing un-settled invoice) */
            paymentMode === 'CREDIT' ? (
              <>
                {/* Credit Invoice Save Action (Requirement 3: Quick cash & UPI F7/F8 hidden on Credit mode) */}
                <button
                  onClick={() => handleSubmit('CREDIT', paymentStatus)}
                  disabled={loading}
                  className="btn-primary w-full justify-center py-3 text-base font-semibold bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 border-0 shadow-lg shadow-amber-600/30"
                >
                  <Clock size={18} />{' '}
                  {loading
                    ? 'Saving…'
                    : editingDocId
                      ? (paymentStatus === 'PARTIAL'
                        ? `Update Invoice (Paid ${formatINR(paidAmount || 0)} via ${partialPaymentMode})`
                        : paymentStatus === 'PAID'
                          ? `Update Credit Invoice (Paid via ${partialPaymentMode})`
                          : 'Update Credit Invoice (Unpaid)')
                      : paymentStatus === 'PARTIAL'
                        ? `Save Invoice (Paid ${formatINR(paidAmount || 0)} via ${partialPaymentMode})`
                        : paymentStatus === 'PAID'
                          ? `Save Credit Invoice (Paid via ${partialPaymentMode})`
                          : 'Save Credit Invoice (Unpaid)'}
                </button>
              </>
            ) : (
              <>
                {/* F7: Cash Checkout */}
                <button onClick={() => handleSubmit('CASH', 'PAID')} disabled={loading}
                  className="btn-primary w-full justify-center py-3 text-base font-semibold">
                  <Banknote size={18} /> {loading ? 'Saving…' : (editingDocId ? 'Update Invoice' : 'Cash checkout (F7)')}
                </button>
                {/* F8: UPI Checkout */}
                {!editingDocId && (
                  <button onClick={handleUpiCheckout} disabled={loading}
                    className="btn-secondary w-full justify-center py-2.5">
                    <QrCode size={16} /> UPI / QR checkout (F8)
                  </button>
                )}
                {/* F4: Switch to Quotation */}
                {!editingDocId && (
                  <button onClick={() => setDocType('QUOTATION')} disabled={loading}
                    className="btn-ghost w-full justify-center py-2 text-xs">
                    Switch to quotation (F4)
                  </button>
                )}
              </>
            )
    ) : (
      <>
        {/* Quotation Action: Save Quotation */}
        <button onClick={() => handleSubmit('CASH', 'UNPAID')} disabled={loading}
          className="btn-primary w-full justify-center py-3 text-base font-semibold">
          {loading ? 'Saving…' : (editingDocId ? 'Update quotation' : 'Save quotation (F4)')}
        </button>
      </>
    )}
  </div>
  )
}
