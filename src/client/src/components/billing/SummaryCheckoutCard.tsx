// components/billing/SummaryCheckoutCard.tsx — Totals + Checkout panel
import { useState, useRef } from 'react'
import { useBillingStore } from '../../store/useBillingStore'
import { formatINR } from '../../utils/upiHelper'
import { api } from '../../utils/api'
import { useDialogStore } from '../../store/useDialogStore'
import { useBackdatedDocNumber } from './checkout/useBackdatedDocNumber'
import { useCheckoutShortcuts } from './checkout/useCheckoutShortcuts'
import { resolveFinalTerms, computeFinalPayment, buildDocCreatedAt } from './checkout/checkoutHelpers'
import EditingBanner from './checkout/EditingBanner'
import CheckoutHeaderControls from './checkout/CheckoutHeaderControls'
import DateTimeSection from './checkout/DateTimeSection'
import DocNumberOverride from './checkout/DocNumberOverride'
import DiscountControls from './checkout/DiscountControls'
import CheckoutTotalsPanel from './checkout/CheckoutTotalsPanel'
import PaymentSection from './checkout/PaymentSection'
import PreviewButton from './checkout/PreviewButton'
import CheckoutActions from './checkout/CheckoutActions'
import UpiAccountModal from './checkout/UpiAccountModal'

interface Props {
  onSuccess: (doc: any) => void
  sellerProfile: any
  showPricingOverride?: boolean | null   // null = follow Settings
  onTogglePricing?: (effectiveShow: boolean) => void
  onPreview?: () => void
}

export default function SummaryCheckoutCard({ onSuccess, sellerProfile, showPricingOverride = null, onTogglePricing, onPreview }: Props) {
  const store = useBillingStore()
  const { totals, discountPct, additionalDiscount,
    editingDocNumber,
    paymentMode, paymentStatus, docType, setDocType,
    notes, setNotes, items, customer, docDate, setDocDate, docTime, setDocTime,
    customDocNumber, setCustomDocNumber,
    editingDocId,
    paidAmount, partialPaymentMode,
    convertingFromQuotationId, qrAmountType } = store
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [showUpiModal, setShowUpiModal] = useState(false)
  const submittingRef = useRef(false)

  // Back-date invoice number state (INVOICE only)
  const {
    todayStr, isBackDated, canCustomizeDocNumber,
    suggestedDocNumber, setSuggestedDocNumber,
    docNumberCheckLoading, docNumberExists,
  } = useBackdatedDocNumber({ docDate, docType, editingDocId, customDocNumber, setCustomDocNumber })

  const upiAccounts = sellerProfile?.upiAccounts || []

  const totalPurchaseCost = items.reduce((sum, i) => sum + (i.quantity * (i.purchasePrice || 0)), 0)
  const isLoss = totalPurchaseCost > 0 && totals.grandTotal < (totalPurchaseCost - 0.01)
  const isRegisteredCustomer = !!(customer?.phone && !customer.phone.startsWith('NO_PHONE_') && customer.phone.trim().length >= 7)

  // Tracking edit mode and previous payment status
  const isEditing = !!editingDocId
  const isOriginallyPaid = isEditing && docType === 'INVOICE' && (
    store.originalPaymentStatus === 'PAID' ||
    (store.originalPaymentMode !== 'CREDIT' && (store.originalPaidAmount || 0) >= (store.originalGrandTotal || 0) - 0.01)
  )
  const isTotalChanged = isEditing && Math.abs(totals.grandTotal - (store.originalGrandTotal || 0)) > 0.01
  const isTotalIncreased = isEditing && totals.grandTotal > (store.originalGrandTotal || 0) + 0.01
  const deltaAmount = isEditing ? Math.max(0, totals.grandTotal - (store.originalGrandTotal || 0)) : totals.grandTotal

  const handleSubmit = async (mode?: string, status?: string) => {
    if (submittingRef.current) return
    if (!items.length) { setError('Add at least one item'); return }

    // Block submission if the custom invoice number is already taken
    if (isBackDated && docNumberExists) {
      await useDialogStore.getState().show(
        `An invoice/quotation with number "${(customDocNumber || '').trim()}" already exists. Please change the invoice number before saving.`,
        false
      )
      return
    }

    const pm = mode || paymentMode
    const ps = status || paymentStatus

    // Requirement 2: Credit should only be given to a registered user. No walk-in
    if (pm === 'CREDIT' && !isRegisteredCustomer) {
      await useDialogStore.getState().show(
        'Credit can only be extended to a registered customer. Please select or add a customer with a valid phone number before selecting Credit mode.',
        false
      )
      return
    }

    // Enforce loss prevention rule: discount should never cause bill to be sold at a loss
    if (isLoss) {
      await useDialogStore.getState().show(
        `Discounts cannot cause net loss: Grand total (${formatINR(totals.grandTotal)}) is lower than total purchase cost (${formatINR(totalPurchaseCost)}). Please reduce discount.`,
        false
      )
      return
    }

    const belowCostItem = items.find(item => item.purchasePrice && (item.unitPrice * (1 - discountPct / 100)) < item.purchasePrice)
    if (belowCostItem) {
      await useDialogStore.getState().show(
        `Order price of "${belowCostItem.productName}" is lesser than purchase price. Increase price.`,
        false
      )
      return
    }

    if (canCustomizeDocNumber && docNumberExists) {
      await useDialogStore.getState().show(
        `An invoice with number "${(customDocNumber || suggestedDocNumber || '').trim()}" already exists. Please choose a different number.`,
        false
      )
      return
    }

    submittingRef.current = true
    setLoading(true); setError('')
    try {
      const pm = mode || paymentMode
      const ps = status || paymentStatus
      const defaultUpi = sellerProfile?.active_upi_id || upiAccounts.find((a: any) => a.is_default)?.upi_id || upiAccounts[0]?.upi_id
      const selectedUpi = store.selectedUpiId || defaultUpi

      const finalTerms = resolveFinalTerms({ selectedTerms: store.selectedTerms, editingDocId, docType, sellerProfile })

      const { finalPaidAmount, finalPartialMode, finalPaymentStatus } = computeFinalPayment({
        pm, ps, isOriginallyPaid, isTotalIncreased, totals, deltaAmount, paidAmount, partialPaymentMode, store,
      })

      const docCreatedAt = docDate ? buildDocCreatedAt(docDate, docTime) : undefined

      const body = {
        doc_type: docType,
        doc_date: docDate,
        doc_time: docTime,
        created_at: docCreatedAt,
        custom_doc_number: canCustomizeDocNumber && customDocNumber ? customDocNumber.trim() : undefined,
        seller_profile_id: store.sellerProfileId || sellerProfile?.id || null,
        customer_phone: customer?.phone || null,
        customer_snapshot: JSON.stringify(customer || {}),
        items: items.map(i => ({
          productId: i.productId, sku: i.sku || '', productName: i.productName, hsnSac: i.hsnSac, unit: i.unit,
          purchasePrice: i.purchasePrice, quantity: i.quantity, unitPrice: i.unitPrice, mrp: i.mrp, gstRate: i.gstRate,
        })),
        discount_pct: discountPct,
        additional_discount: totals.additionalDiscount || additionalDiscount || 0,
        payment_mode: pm,
        payment_status: finalPaymentStatus,
        paid_amount: finalPaidAmount,
        partial_payment_mode: finalPartialMode,
        converting_quotation_id: convertingFromQuotationId || undefined,
        notes,
        terms_and_conditions: finalTerms,
        selected_upi_id: selectedUpi,
        hide_tax_on_invoice: store.hideTaxOnInvoice ? 1 : 0,
        hide_price_on_invoice: (store.hideTaxOnInvoice && store.hidePriceOnInvoice) ? 1 : 0,
        hide_discount: store.hideDiscount ? 1 : 0,
        qr_amount_type: (isEditing && isTotalChanged && deltaAmount > 0) ? (qrAmountType || 'DELTA') : 'FULL',
      }
      const doc = editingDocId
        ? await api.documents.update(editingDocId, body)
        : await api.documents.create(body)
      store.clearCart()
      onSuccess(doc)
    } catch (e: any) {
      setError(e.message)
    } finally {
      submittingRef.current = false
      setLoading(false)
    }
  }

  const handleUpiCheckout = () => {
    // If payment mode is already UPI, checkout directly with current selection.
    // Only prompt to select UPI account if clicking from Cash payment.
    if (paymentMode === 'CASH' && upiAccounts.length >= 2) {
      setShowUpiModal(true)
    } else {
      handleSubmit('UPI', 'PAID')
    }
  }

  useCheckoutShortcuts({
    submittingRef, handleSubmit, handleUpiCheckout, paymentMode, isEditing, editingDocId,
    isOriginallyPaid, isTotalIncreased, grandTotal: totals.grandTotal, qrAmountType, docType, setDocType,
  })

  // Effective pricing visibility: override wins over Settings
  const settingsShowProfit = sellerProfile?.show_profit_loss_in_pos !== 0 && sellerProfile?.show_profit_loss_in_pos !== false
  const effectiveShowPricing = showPricingOverride !== null ? showPricingOverride : settingsShowProfit

  return (
    <div className="glass-card p-5 space-y-4 sticky top-4 border-t-[3px] border-t-brand-600">
      {/* Requirement 5: Cancel button beside editing Invoice */}
      {editingDocNumber && <EditingBanner />}

      {/* ₹ Pricing visibility toggle + Doc type toggle */}
      <CheckoutHeaderControls effectiveShowPricing={effectiveShowPricing} onTogglePricing={onTogglePricing} />

      {/* Date & Time */}
      <DateTimeSection
        docDate={docDate}
        docTime={docTime}
        todayStr={todayStr}
        isBackDated={isBackDated}
        canCustomizeDocNumber={canCustomizeDocNumber}
        onDateChange={value => {
          setDocDate(value)
          // Reset custom doc number when date changes
          setCustomDocNumber(null)
          setSuggestedDocNumber(null)
        }}
        onTimeChange={setDocTime}
      />

      {/* Back-dated invoice number override (INVOICE only) */}
      {canCustomizeDocNumber && (
        <DocNumberOverride
          suggestedDocNumber={suggestedDocNumber}
          docNumberCheckLoading={docNumberCheckLoading}
          docNumberExists={docNumberExists}
          customDocNumber={customDocNumber}
          setCustomDocNumber={setCustomDocNumber}
        />
      )}

      {/* Clubbed Discount Controls (% Discount and Discount ₹) */}
      <DiscountControls />

      {/* Loss guardrail, totals and profit indicator */}
      <CheckoutTotalsPanel isLoss={isLoss} totalPurchaseCost={totalPurchaseCost} showProfitLoss={effectiveShowPricing} />

      {/* Payment Mode (Invoices only) */}
      {docType === 'INVOICE' && (
        <PaymentSection
          upiAccounts={upiAccounts}
          sellerProfile={sellerProfile}
          isOriginallyPaid={isOriginallyPaid}
          isTotalIncreased={isTotalIncreased}
          isTotalChanged={isTotalChanged}
          isEditing={isEditing}
          isRegisteredCustomer={isRegisteredCustomer}
          deltaAmount={deltaAmount}
          setError={setError}
        />
      )}

      {/* Notes */}
      <div>
        <label className="label">Notes</label>
        <textarea className="input resize-none h-16" placeholder="Payment terms, remarks…"
          value={notes} onChange={e => setNotes(e.target.value)} />
      </div>

      {error && <p className="text-xs text-red-400 bg-red-500/10 rounded-xl px-3 py-2">{error}</p>}

      <PreviewButton itemCount={items.length} docType={docType} onPreview={onPreview} />

      {/* Action Buttons */}
      <CheckoutActions
        loading={loading}
        isOriginallyPaid={isOriginallyPaid}
        isTotalIncreased={isTotalIncreased}
        deltaAmount={deltaAmount}
        handleSubmit={handleSubmit}
        handleUpiCheckout={handleUpiCheckout}
      />

      {/* Multi-UPI Account Chooser Modal (when >= 2 accounts exist) */}
      {showUpiModal && (
        <UpiAccountModal
          upiAccounts={upiAccounts}
          onClose={() => setShowUpiModal(false)}
          onSelect={a => {
            store.setSelectedUpiId(a.upi_id)
            setShowUpiModal(false)
            handleSubmit('UPI', 'PAID')
          }}
        />
      )}
    </div>
  )
}
