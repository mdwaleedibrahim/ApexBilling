import { Search, Users } from 'lucide-react'

export default function CustomerEmptyState({ onSelect }: { onSelect: () => void }) {
  return (
    <div className="glass-card p-12 text-center rounded-2xl border border-white/10 space-y-3">
      <div className="w-14 h-14 rounded-2xl bg-brand-500/10 border border-brand-500/20 text-brand-400 flex items-center justify-center mx-auto">
        <Users size={28} />
      </div>
      <h3 className="text-lg font-bold text-white">No Customer Selected</h3>
      <p className="text-sm text-gray-400 max-w-md mx-auto">
        Select a customer from the dropdown above or click the analytics shortcut beside any customer in the Customers tab to inspect their sales analytics, purchased items, and invoices.
      </p>
      <button
        onClick={() => onSelect()}
        className="btn-primary inline-flex items-center gap-2 mt-2"
      >
        <Search size={14} /> Select Customer
      </button>
    </div>
  )
}
