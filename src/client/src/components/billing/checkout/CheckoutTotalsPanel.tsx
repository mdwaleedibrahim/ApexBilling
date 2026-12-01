import { useBillingStore } from '../../../store/useBillingStore'
import { formatINR } from '../../../utils/upiHelper'

/** Loss guardrail banner, totals breakdown and (POS-internal) profit/loss indicator */
export default function CheckoutTotalsPanel({ isLoss, totalPurchaseCost, showProfitLoss }: {
  isLoss: boolean
  totalPurchaseCost: number
  showProfitLoss: boolean
}) {
  const store = useBillingStore()
  const { totals, discountPct, items } = store

  const row = (label: string, value: string, cls = '') => (
    <div className={`flex items-center justify-between text-sm ${cls}`}>
      <span className="text-gray-400">{label}</span>
      <span className="font-medium text-gray-200">{value}</span>
    </div>
  )

  const netRevenue = totals.rawGrandTotal
  const profitAmount = netRevenue - totalPurchaseCost
  const profitPct = totalPurchaseCost > 0 ? (profitAmount / totalPurchaseCost) * 100 : (netRevenue > 0 ? 100 : 0)

  return (
    <>
      {/* Loss Guardrail Banner */}
      {isLoss && (
        <div className="p-3 bg-red-500/15 border border-red-500/40 rounded-xl text-xs text-red-300 space-y-1">
          <div className="font-bold flex items-center gap-1 text-red-400">
            ⚠️ Revenue Loss Guardrail Active
          </div>
          <p>Discounts cannot cause bill to sell at a loss! Grand total ({formatINR(totals.grandTotal)}) cannot drop below total purchase cost ({formatINR(totalPurchaseCost)}).</p>
        </div>
      )}

      {/* Totals */}
      <div className="space-y-2 py-3 border-y border-white/10">
        <label className="flex items-center gap-2 cursor-pointer text-xs text-gray-300 pb-1 border-b border-white/5">
          <input type="checkbox" checked={store.hideTaxOnInvoice} onChange={e => store.setHideTaxOnInvoice(e.target.checked)} className="w-3.5 h-3.5 rounded accent-brand-500" />
          <span>Hide Tax breakdown</span>
        </label>
        {store.hideTaxOnInvoice && (
          <label className="flex items-center gap-2 cursor-pointer text-xs text-gray-300 pb-1 border-b border-white/5">
            <input
              type="checkbox"
              checked={store.hidePriceOnInvoice}
              onChange={e => store.setHidePriceOnInvoice(e.target.checked)}
              className="w-3.5 h-3.5 rounded accent-brand-500"
            />
            <span>Hide price</span>
          </label>
        )}
        <label className="flex items-center gap-2 cursor-pointer text-xs text-gray-300 pb-1 border-b border-white/5">
          <input
            type="checkbox"
            checked={store.hideDiscount}
            onChange={e => store.setHideDiscount(e.target.checked)}
            className="w-3.5 h-3.5 rounded accent-brand-500"
          />
          <span>Hide Discount</span>
        </label>
        {row('Subtotal', formatINR(totals.grossSubtotal))}
        {discountPct > 0 && row(`Discount (${discountPct}%)`, `− ${formatINR(totals.discountAmount)}`, 'text-amber-400')}
        {totals.additionalDiscount > 0 && row('Additional discount', `− ${formatINR(totals.additionalDiscount)}`, 'text-amber-400')}
        {!store.hideTaxOnInvoice && (
          <>
            {row('Taxable Amount', formatINR(totals.taxableAmount))}
            {row(`CGST`, formatINR(totals.cgstTotal))}
            {row(`SGST`, formatINR(totals.sgstTotal))}
          </>
        )}
        {totals.roundOff !== 0 && row('Round Off', (totals.roundOff >= 0 ? '+' : '') + formatINR(Math.abs(totals.roundOff)))}
        <div className="flex items-center justify-between pt-2 border-t border-white/10">
          <span className="text-base font-bold text-white">Total</span>
          <span className={`text-xl font-bold ${isLoss ? 'text-red-400' : 'text-emerald-400'}`}>{formatINR(totals.grandTotal)}</span>
        </div>
      </div>

      {/* Bill Profit / Loss Indicator (POS internal only) */}
      {showProfitLoss && items.length > 0 && (
        <div className={`p-3 rounded-xl text-xs flex items-center justify-between border ${profitAmount >= 0 ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}>
          <span>{profitAmount >= 0 ? '📈 Est. Bill Profit' : '📉 Est. Bill Loss'}</span>
          <span className="font-bold text-sm">
            {profitAmount >= 0 ? '+' : ''}{formatINR(profitAmount)} ({profitPct.toFixed(1)}%)
          </span>
        </div>
      )}
    </>
  )
}
