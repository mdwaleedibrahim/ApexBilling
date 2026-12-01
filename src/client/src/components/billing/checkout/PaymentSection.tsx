import { useBillingStore } from '../../../store/useBillingStore'
import { PaymentModeSelector, UpiAccountSelector, QrAmountToggle } from './PaymentModeSection'
import CreditPaymentPanel from './CreditPaymentPanel'

/** Payment Mode (Invoices only) */
export default function PaymentSection({ upiAccounts, sellerProfile, isOriginallyPaid, isTotalIncreased, isTotalChanged, isEditing, isRegisteredCustomer, deltaAmount, setError }: {
  upiAccounts: any[]
  sellerProfile: any
  isOriginallyPaid: boolean
  isTotalIncreased: boolean
  isTotalChanged: boolean
  isEditing: boolean
  isRegisteredCustomer: boolean
  deltaAmount: number
  setError: (msg: string) => void
}) {
  const { paymentMode } = useBillingStore()
  return (
    <>
      <PaymentModeSelector
        isOriginallyPaid={isOriginallyPaid}
        isTotalIncreased={isTotalIncreased}
        isRegisteredCustomer={isRegisteredCustomer}
        deltaAmount={deltaAmount}
        setError={setError}
      />

      {/* UPI Account Selector if 2 or more accounts exist */}
      {paymentMode === 'UPI' && (
        <UpiAccountSelector upiAccounts={upiAccounts} sellerProfile={sellerProfile} />
      )}

      {isEditing && (paymentMode === 'CASH' || paymentMode === 'UPI') && isTotalChanged && deltaAmount > 0 && (
        <QrAmountToggle deltaAmount={deltaAmount} />
      )}

      {/* Payment Status & Partial Mode Controls for Credit Invoices */}
      {paymentMode === 'CREDIT' && (!isOriginallyPaid || isTotalIncreased) && (
        <CreditPaymentPanel
          upiAccounts={upiAccounts}
          sellerProfile={sellerProfile}
          isOriginallyPaid={isOriginallyPaid}
          isTotalIncreased={isTotalIncreased}
        />
      )}
    </>
  )
}
