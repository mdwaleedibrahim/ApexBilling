import { useBillingStore } from '../../../store/useBillingStore'

/** Pricing visibility toggle + Doc type toggle */
export default function CheckoutHeaderControls({ effectiveShowPricing, onTogglePricing }: {
  effectiveShowPricing: boolean
  onTogglePricing?: (effectiveShow: boolean) => void
}) {
  const { docType, setDocType } = useBillingStore()
  return (
    <>
      {/* ₹ Pricing visibility toggle + Doc type toggle */}
      <div className="flex items-center gap-2">
        {/* Rupee toggle: show/hide purchase price & profit */}
        <button
          type="button"
          onClick={() => onTogglePricing?.(effectiveShowPricing)}
          title={effectiveShowPricing ? 'Hide purchase price & profit (pricing visible)' : 'Show purchase price & profit (pricing hidden)'}
          className={`flex items-center justify-center w-8 h-8 rounded-lg text-base font-bold transition-all flex-shrink-0 border ${effectiveShowPricing
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30 shadow-sm shadow-emerald-500/20'
              : 'bg-white/5 text-gray-500 border-white/10 hover:bg-white/10'
            }`}
          aria-label={effectiveShowPricing ? 'Hide pricing details' : 'Show pricing details'}
        >
          ₹
        </button>

        {/* Doc type toggle */}
        <div className="flex flex-1 rounded-xl overflow-hidden border border-white/10" role="group" aria-label="Document type">
          {(['INVOICE', 'QUOTATION'] as const).map(t => (
            <button key={t} onClick={() => setDocType(t)}
              className={`flex-1 py-2 text-xs font-semibold transition-colors
                ${docType === t ? 'bg-brand-600 text-white' : 'text-gray-400 hover:text-gray-200'}`}>
              {t}
            </button>
          ))}
        </div>
      </div>
    </>
  )
}
