import { useState } from 'react'
import { useBillingStore } from '../../../store/useBillingStore'
import { formatINR } from '../../../utils/upiHelper'

/** Clubbed Discount Controls (% Discount and Discount ₹) */
export default function DiscountControls() {
  const { totals, discountPct, setDiscountPct, additionalDiscount, setAdditionalDiscount } = useBillingStore()
  const [discountMode, setDiscountMode] = useState<'PCT' | 'RUPEE'>('PCT')
  return (
    <>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="label !mb-0 font-medium">Discount</span>
          <div className="flex bg-gray-900 border border-white/10 rounded-lg p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setDiscountMode('PCT')}
              className={`px-2.5 py-1 rounded font-semibold transition-colors ${discountMode === 'PCT' ? 'bg-brand-600 text-white shadow-sm' : 'text-gray-400 hover:text-white'
                }`}
            >
              % Discount
            </button>
            <button
              type="button"
              onClick={() => setDiscountMode('RUPEE')}
              className={`px-2.5 py-1 rounded font-semibold transition-colors ${discountMode === 'RUPEE' ? 'bg-brand-600 text-white shadow-sm' : 'text-gray-400 hover:text-white'
                }`}
            >
              Discount ₹
            </button>
          </div>
        </div>

        {discountMode === 'PCT' ? (
          <div className="relative">
            <input
              type="number"
              min={0}
              max={100}
              step={0.5}
              className="input pr-8"
              placeholder="0.0"
              value={discountPct || ''}
              onChange={e => setDiscountPct(parseFloat(e.target.value) || 0)}
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-xs pointer-events-none">%</span>
          </div>
        ) : (
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-xs pointer-events-none">₹</span>
            <input
              type="number"
              min={0}
              step={1}
              className="input pl-7 font-medium"
              placeholder="0.00"
              value={additionalDiscount || ''}
              onChange={e => setAdditionalDiscount(parseFloat(e.target.value) || 0)}
            />
          </div>
        )}

        {(discountPct > 0 || additionalDiscount > 0) && (
          <div className="flex items-center justify-between text-[11px] text-amber-400/90 pt-0.5 px-0.5">
            <span>
              Applied: {discountPct > 0 ? `${discountPct}%` : ''}
              {discountPct > 0 && additionalDiscount > 0 ? ' + ' : ''}
              {additionalDiscount > 0 ? formatINR(additionalDiscount) : ''}
              {' '}(Total −{formatINR((totals.discountAmount || 0) + (totals.additionalDiscount || 0))})
            </span>
            <button
              type="button"
              onClick={() => { setDiscountPct(0); setAdditionalDiscount(0); }}
              className="text-gray-400 hover:text-red-400 transition-colors underline text-[10px]"
            >
              Clear
            </button>
          </div>
        )}
      </div>
    </>
  )
}
