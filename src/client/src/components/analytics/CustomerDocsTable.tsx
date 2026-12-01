import { Search, ShoppingBag, Eye, Edit, XCircle, Printer, FileCheck } from 'lucide-react'
import { formatINR, formatDate } from '../../utils/upiHelper'
import { WhatsAppIcon } from '../../utils/whatsappHelper'

const STATUS_BADGE: Record<string, string> = {
  PAID: 'badge-paid',
  UNPAID: 'badge-unpaid',
  PARTIAL: 'badge-partial',
  CANCELLED: 'badge-cancelled',
}

interface CustomerDocsTableProps {
  docs: any[]
  docSearch: string
  setDocSearch: (v: string) => void
  typeFilter: string
  setTypeFilter: (v: string) => void
  statusFilter: string
  setStatusFilter: (v: string) => void
  handleView: (doc: any) => void
  handleWhatsAppShare: (doc: any) => void
  handlePrint: (doc: any) => void
  handleConvert: (doc: any) => void
  handleEdit: (doc: any) => void
  handleCancel: (doc: any) => void
}

export default function CustomerDocsTable({
  docs, docSearch, setDocSearch, typeFilter, setTypeFilter, statusFilter, setStatusFilter,
  handleView, handleWhatsAppShare, handlePrint, handleConvert, handleEdit, handleCancel,
}: CustomerDocsTableProps) {
  return (
  <div className="glass-card p-5 rounded-2xl border border-white/10 space-y-4">
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <ShoppingBag size={18} className="text-brand-400" />
        <h3 className="text-base font-bold text-white">Invoices & Quotations</h3>
        <span className="text-xs text-gray-400">Filtered for this customer</span>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-36">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            className="input !py-1 !pl-7 text-xs"
            placeholder="Search number…"
            value={docSearch}
            onChange={e => setDocSearch(e.target.value)}
          />
        </div>
        <select
          className="input !py-1 !w-32 text-xs"
          value={typeFilter}
          onChange={e => setTypeFilter(e.target.value)}
        >
          <option value="">All Types</option>
          <option value="INVOICE">Invoice</option>
          <option value="QUOTATION">Quotation</option>
        </select>
        <select
          className="input !py-1 !w-32 text-xs"
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
        >
          <option value="">All Status</option>
          <option value="PAID">Paid</option>
          <option value="UNPAID">Unpaid</option>
          <option value="PARTIAL">Partial</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>
    </div>

    {/* Table */}
    <div className="overflow-x-auto rounded-xl border border-white/10">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-white/10 bg-white/5 text-gray-400 text-xs">
            <th className="th">Number</th>
            <th className="th">Date</th>
            <th className="th">Type</th>
            <th className="th text-center">Items</th>
            <th className="th text-right">Total</th>
            <th className="th text-right">Pending</th>
            <th className="th">Payment Status</th>
            <th className="th text-center">Rev</th>
            <th className="th text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {docs.length === 0 ? (
            <tr>
              <td colSpan={9} className="td text-center text-gray-500 py-8">
                No documents found matching the filters for this customer.
              </td>
            </tr>
          ) : (
            docs.map(doc => {
              const pendingAmount = doc.doc_type === 'INVOICE' && doc.payment_status !== 'CANCELLED'
                ? Math.max(0, doc.grand_total - (doc.paid_amount || 0))
                : 0

              return (
                <tr key={doc.id} className="tr hover:bg-white/5">
                  <td className="td font-mono font-medium text-brand-300">
                    {doc.doc_number}
                  </td>
                  <td className="td text-xs text-gray-400 font-mono">
                    {formatDate(doc.doc_date)}
                  </td>
                  <td className="td">
                    <span className={doc.doc_type === 'INVOICE' ? 'badge-invoice' : 'badge-quotation'}>
                      {doc.doc_type}
                    </span>
                  </td>
                  <td className="td text-center font-mono text-xs text-gray-400">
                    {doc.item_count || '—'}
                  </td>
                  <td className="td text-right">
                    <span className="font-medium text-emerald-400 block font-mono">
                      {formatINR(doc.grand_total)}
                    </span>
                    {doc.payment_status === 'PARTIAL' && (
                      <span className="text-[11px] text-amber-400 block font-mono">
                        Paid: {formatINR(doc.paid_amount || 0)}
                      </span>
                    )}
                  </td>
                  <td className="td text-right">
                    {pendingAmount > 0 ? (
                      <span className="font-semibold text-red-400 font-mono text-xs block">
                        {formatINR(pendingAmount)}
                      </span>
                    ) : (
                      <span className="text-gray-500 text-xs font-mono">—</span>
                    )}
                  </td>
                  <td className="td">
                    <span className={STATUS_BADGE[doc.payment_status] || 'badge-draft'}>
                      {doc.payment_status}
                    </span>
                  </td>
                  <td className="td text-center text-gray-500 text-xs font-mono">
                    v{doc.revision_number}
                  </td>
                <td className="td text-right">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      onClick={() => handleView(doc)}
                      className="btn-ghost p-1.5 text-blue-400"
                      title="View Document"
                    >
                      <Eye size={14} />
                    </button>
                    <button
                      onClick={() => handleWhatsAppShare(doc)}
                      className="btn-ghost p-1.5 text-emerald-400 hover:bg-emerald-500/20"
                      title="Share via WhatsApp"
                    >
                      <WhatsAppIcon size={15} className="text-emerald-400" />
                    </button>
                    <button
                      onClick={() => handlePrint(doc)}
                      className="btn-ghost p-1.5 text-gray-300"
                      title="Print"
                    >
                      <Printer size={14} />
                    </button>
                    {doc.doc_type === 'QUOTATION' && doc.payment_status !== 'CANCELLED' && (
                      <button
                        onClick={() => handleConvert(doc)}
                        className="btn-ghost p-1.5 text-emerald-400 hover:bg-emerald-500/20"
                        title="Convert to Tax Invoice"
                      >
                        <FileCheck size={14} />
                      </button>
                    )}
                    {doc.payment_status !== 'CANCELLED' && (
                      <button
                        onClick={() => handleEdit(doc)}
                        className="btn-ghost p-1.5 text-brand-400"
                        title="Edit"
                      >
                        <Edit size={14} />
                      </button>
                    )}
                    {doc.payment_status !== 'CANCELLED' && (
                      <button
                        onClick={() => handleCancel(doc)}
                        className="btn-ghost p-1.5 text-red-400"
                        title="Cancel"
                      >
                        <XCircle size={14} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            )})
          )}
        </tbody>
      </table>
    </div>
  </div>
  )
}
