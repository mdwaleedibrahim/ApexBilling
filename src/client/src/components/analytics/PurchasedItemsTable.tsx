import { ArrowDownWideNarrow } from 'lucide-react'
import { formatINR, formatDate } from '../../utils/upiHelper'

export default function PurchasedItemsTable({ purchasedItems, maxQty }: { purchasedItems: any[]; maxQty: number }) {
  return (
  <div className="glass-card p-5 rounded-2xl border border-white/10 space-y-4">
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2">
        <ArrowDownWideNarrow size={18} className="text-brand-400" />
        <h3 className="text-base font-bold text-white">All Items Purchased</h3>
        <span className="text-xs px-2 py-0.5 rounded-full bg-brand-500/15 text-brand-300 border border-brand-500/30">
          Aggregated by Quantity (Descending)
        </span>
      </div>
      <span className="text-xs text-gray-400 font-mono">{purchasedItems.length} unique items</span>
    </div>

    <div className="overflow-x-auto rounded-xl border border-white/10">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-white/10 bg-white/5 text-gray-400 text-xs">
            <th className="th w-10 text-center">#</th>
            <th className="th">Item Name</th>
            <th className="th w-24">HSN/SAC</th>
            <th className="th w-20">Unit</th>
            <th className="th w-44 text-right">Total Qty Purchased</th>
            <th className="th w-28 text-right">Avg Rate</th>
            <th className="th w-32 text-right">Total Spend</th>
            <th className="th w-24 text-center">Orders</th>
            <th className="th w-28 text-right">Last Ordered</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {purchasedItems.length === 0 ? (
            <tr>
              <td colSpan={9} className="td text-center text-gray-500 py-8">
                No items purchased yet by this customer.
              </td>
            </tr>
          ) : (
            purchasedItems.map((item, idx) => {
              const pct = Math.min(100, Math.round((item.total_quantity / maxQty) * 100))
              return (
                <tr key={idx} className="tr hover:bg-white/5">
                  <td className="td text-center font-mono text-xs text-gray-500">{idx + 1}</td>
                  <td className="td font-semibold text-white">
                    {item.product_name}
                  </td>
                  <td className="td font-mono text-xs text-gray-400">{item.hsn_sac || '—'}</td>
                  <td className="td text-xs text-gray-400">{item.unit || 'PCS'}</td>
                  <td className="td text-right">
                    <div className="flex flex-col items-end">
                      <span className="font-bold font-mono text-emerald-400 text-sm">
                        {item.total_quantity} {item.unit || 'PCS'}
                      </span>
                      <div className="w-24 h-1.5 bg-gray-800 rounded-full overflow-hidden mt-1">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="td text-right font-mono text-xs text-gray-300">
                    {formatINR(item.avg_price)}
                  </td>
                  <td className="td text-right font-mono font-medium text-emerald-400 text-sm">
                    {formatINR(item.total_amount)}
                  </td>
                  <td className="td text-center font-mono text-xs text-gray-400">
                    {item.order_count}
                  </td>
                  <td className="td text-right font-mono text-xs text-gray-400">
                    {item.last_purchased_date ? formatDate(item.last_purchased_date) : '—'}
                  </td>
                </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  </div>
  )
}
