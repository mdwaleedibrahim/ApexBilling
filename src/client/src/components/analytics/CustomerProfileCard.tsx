import { ShoppingBag, DollarSign, Package, Calendar, Clock } from 'lucide-react'
import { formatINR } from '../../utils/upiHelper'

export default function CustomerProfileCard({ customer, metrics }: { customer: any; metrics: any }) {
  return (
    <div className="glass-card p-5 rounded-2xl border border-white/10 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-white/10">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-xl font-bold text-white">{customer.name}</h3>
            <span className="font-mono text-xs px-2.5 py-0.5 rounded-full bg-brand-500/20 text-brand-300 border border-brand-500/30">
              {customer.phone}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-400 mt-1">
            {customer.email && <span>✉️ {customer.email}</span>}
            {customer.gstin && <span>🏛️ GSTIN: {customer.gstin}</span>}
            {customer.billing_address && <span>📍 {customer.billing_address}</span>}
          </div>
        </div>

        {/* Quick Balance Status */}
        <div className="flex items-center gap-3">
          <div className="text-right px-3 py-1.5 rounded-xl bg-white/5 border border-white/10">
            <span className="text-[10px] text-gray-400 uppercase tracking-wider block">Outstanding due</span>
            <span className={`text-sm font-bold font-mono ${metrics?.allTime?.totalOutstanding > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
              {formatINR(metrics?.allTime?.totalOutstanding || customer.outstanding_balance || 0)}
            </span>
          </div>
          <div className="text-right px-3 py-1.5 rounded-xl bg-white/5 border border-white/10">
            <span className="text-[10px] text-gray-400 uppercase tracking-wider block">Lifetime spend</span>
            <span className="text-sm font-bold font-mono text-emerald-400">
              {formatINR(metrics?.allTime?.revenue || 0)}
            </span>
          </div>
        </div>
      </div>

      {/* ── Metric Cards: Day, Week, Month, Year ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Day */}
        <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2">
          <div className="flex items-center justify-between text-blue-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Today</span>
            <Clock size={16} />
          </div>
          <div>
            <div className="text-2xl font-bold font-mono text-white">
              {formatINR(metrics?.today?.revenue || 0)}
            </div>
            <div className="text-xs text-gray-500 mt-0.5 flex items-center gap-1.5">
              <ShoppingBag size={12} />
              <span>{metrics?.today?.salesCount || 0} {metrics?.today?.salesCount === 1 ? 'sale' : 'sales'} today</span>
            </div>
          </div>
        </div>

        {/* Week */}
        <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2">
          <div className="flex items-center justify-between text-purple-400">
            <span className="text-xs font-semibold uppercase tracking-wider">This Week</span>
            <Calendar size={16} />
          </div>
          <div>
            <div className="text-2xl font-bold font-mono text-white">
              {formatINR(metrics?.thisWeek?.revenue || 0)}
            </div>
            <div className="text-xs text-gray-500 mt-0.5 flex items-center gap-1.5">
              <ShoppingBag size={12} />
              <span>{metrics?.thisWeek?.salesCount || 0} {metrics?.thisWeek?.salesCount === 1 ? 'sale' : 'sales'} this week</span>
            </div>
          </div>
        </div>

        {/* Month */}
        <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2">
          <div className="flex items-center justify-between text-emerald-400">
            <span className="text-xs font-semibold uppercase tracking-wider">This Month</span>
            <DollarSign size={16} />
          </div>
          <div>
            <div className="text-2xl font-bold font-mono text-white">
              {formatINR(metrics?.thisMonth?.revenue || 0)}
            </div>
            <div className="text-xs text-gray-500 mt-0.5 flex items-center gap-1.5">
              <ShoppingBag size={12} />
              <span>{metrics?.thisMonth?.salesCount || 0} {metrics?.thisMonth?.salesCount === 1 ? 'sale' : 'sales'} this month</span>
            </div>
          </div>
        </div>

        {/* Year */}
        <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2">
          <div className="flex items-center justify-between text-amber-400">
            <span className="text-xs font-semibold uppercase tracking-wider">This Year</span>
            <Package size={16} />
          </div>
          <div>
            <div className="text-2xl font-bold font-mono text-white">
              {formatINR(metrics?.thisYear?.revenue || 0)}
            </div>
            <div className="text-xs text-gray-500 mt-0.5 flex items-center gap-1.5">
              <ShoppingBag size={12} />
              <span>{metrics?.thisYear?.salesCount || 0} {metrics?.thisYear?.salesCount === 1 ? 'sale' : 'sales'} this year</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
