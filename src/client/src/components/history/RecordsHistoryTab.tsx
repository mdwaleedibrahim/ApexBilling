import { useEffect, useState, useRef } from 'react'
import { Search, Eye, Edit, XCircle, Printer, X, FileCheck, BellRing } from 'lucide-react'
import { api } from '../../utils/api'
import { formatINR, formatDate } from '../../utils/upiHelper'
import { useBillingStore } from '../../store/useBillingStore'
import { useDialogStore } from '../../store/useDialogStore'
import { useDataStore } from '../../store/useDataStore'
import A4InvoiceTemplate from '../print/A4InvoiceTemplate'
import InvoicePreviewModal from '../print/InvoicePreviewModal'
import { setPrintPageSize } from '../../utils/printHelper'
import { measureFitsInA5 } from '../../utils/measureFit'
import { WhatsAppIcon, shareInvoiceViaWhatsApp, sendPaymentReminderViaWhatsApp } from '../../utils/whatsappHelper'

interface Props { onEdit: (doc: any) => void }

const STATUS_BADGE: Record<string, string> = {
  PAID: 'badge-paid', UNPAID: 'badge-unpaid', PARTIAL: 'badge-partial',
  CANCELLED: 'badge-cancelled',
}

export default function RecordsHistoryTab({ onEdit }: Props) {
  const [docs, setDocs] = useState<any[]>(() => useDataStore.getState().documents || [])
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [sellerFilter, setSellerFilter] = useState('')
  const [sellerProfiles, setSellerProfiles] = useState<any[]>(() => useDataStore.getState().profiles || [])
  const [loading, setLoading] = useState(false)
  const [viewDoc, setViewDoc] = useState<any>(null)
  const [sharingDoc, setSharingDoc] = useState<any>(null)
  const [sharingA5, setSharingA5] = useState(false)   // measured paper size of the hidden share render
  const [profile, setProfile] = useState<any>(() => {
    const p = useDataStore.getState().defaultProfile
    return p?.profile ? { ...p.profile, upiAccounts: p.upiAccounts || [] } : null
  })
  const [sharingQrMode, setSharingQrMode] = useState<'default' | 'balance'>('default')
  const hiddenPdfRef = useRef<HTMLDivElement>(null)
  const viewModalPdfRef = useRef<HTMLDivElement>(null)
  const store = useBillingStore()

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 250)
    return () => clearTimeout(timer)
  }, [search])

  const load = async () => {
    setLoading(true)
    try {
      const [d, p, profData] = await Promise.all([
        api.documents.list({
          type: typeFilter || undefined,
          status: statusFilter || undefined,
          search: debouncedSearch || undefined,
          seller_profile_id: sellerFilter || undefined
        }),
        api.settings.getProfile(),
        api.settings.getProfiles().catch(() => null)
      ])
      setDocs(d || [])
      setProfile(p?.profile ? { ...p.profile, upiAccounts: p.upiAccounts || [] } : null)
      if (profData?.profiles) {
        setSellerProfiles(profData.profiles)
      }

      const urlParams = new URLSearchParams(window.location.search)
      const viewParam = urlParams.get('view')
      if (viewParam && d && d.length > 0) {
        const target = viewParam === 'first' ? d[0] : d.find((item: any) => item.id === viewParam || item.doc_number === viewParam) || d[0]
        if (target) {
          api.documents.get(target.id).then(full => setViewDoc(full)).catch(() => {})
        }
      }
    } catch (e) {
      console.error('Error loading documents:', e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [debouncedSearch, typeFilter, statusFilter, sellerFilter])

  const handleView = async (doc: any) => {
    const full = await api.documents.get(doc.id)
    setViewDoc(full)
  }

  const handleEdit = async (doc: any) => {
    const full = await api.documents.get(doc.id)
    store.loadFromDoc(full)
    onEdit(full)
  }

  const handleCancel = async (doc: any) => {
    const ok = await useDialogStore.getState().show(`Cancel ${doc.doc_number}? Stock will be restored.`, true, 'Cancel Invoice')
    if (!ok) return
    await api.documents.cancel(doc.id)
    load()
  }

  const handleConvert = async (doc: any) => {
    const full = await api.documents.get(doc.id)
    store.convertQuotationToInvoice(full)
    if (viewDoc) setViewDoc(null)
    onEdit(full)
  }

  const handlePrint = async (doc: any) => {
    const full = (doc.items && doc.items.length) ? doc : await api.documents.get(doc.id)
    setPrintPageSize((await measureFitsInA5(full, profile)) ? 'A5' : 'A4')
    setViewDoc(full)
    setTimeout(() => window.print(), 300)
  }

  const handleWhatsAppShare = (doc: any) => {
    setSharingQrMode('default')
    if (viewDoc && viewDoc.id === doc.id && viewModalPdfRef.current) {
      shareInvoiceViaWhatsApp(viewModalPdfRef.current, viewDoc, profile)
    } else {
      shareInvoiceViaWhatsApp(
        null,
        doc,
        profile,
        async () => {
          const fullDoc = (doc.items && doc.items.length) ? doc : await api.documents.get(doc.id)
          setSharingA5(await measureFitsInA5(fullDoc, profile))
          setSharingDoc(fullDoc)
          await new Promise(r => setTimeout(r, 120))
          return hiddenPdfRef.current
        }
      )
    }
  }

  const handleSendReminder = (doc: any) => {
    setSharingQrMode('balance')
    const onReminderSent = (newCount: number) => {
      setDocs(prev => prev.map(d => d.id === doc.id ? { ...d, reminder_count: newCount } : d))
      if (viewDoc && viewDoc.id === doc.id) {
        setViewDoc((prev: any) => prev ? { ...prev, reminder_count: newCount } : prev)
      }
    }

    if (viewDoc && viewDoc.id === doc.id && viewModalPdfRef.current) {
      sendPaymentReminderViaWhatsApp(viewModalPdfRef.current, viewDoc, profile, undefined, onReminderSent)
    } else {
      sendPaymentReminderViaWhatsApp(
        null,
        doc,
        profile,
        async () => {
          const fullDoc = (doc.items && doc.items.length) ? doc : await api.documents.get(doc.id)
          setSharingA5(await measureFitsInA5(fullDoc, profile))
          setSharingDoc(fullDoc)
          await new Promise(r => setTimeout(r, 120))
          return hiddenPdfRef.current
        },
        onReminderSent
      )
    }
  }

  const showProfit = profile?.show_profit_in_records !== 0 && profile?.show_profit_in_records !== false

  return (
    <>
      <div className="no-print p-6 space-y-4">
      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input className="input pl-8" placeholder="Search by number or customer…"
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <select className="input !w-36" value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
          <option value="">All Types</option>
          <option value="INVOICE">Invoice</option>
          <option value="QUOTATION">Quotation</option>
        </select>
        <select className="input !w-36" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="">All Status</option>
          <option value="PAID">Paid</option>
          <option value="UNPAID">Unpaid</option>
          <option value="PARTIAL">Partial</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
        {sellerProfiles.length > 0 && (
          <select className="input !w-48 text-xs" value={sellerFilter} onChange={e => setSellerFilter(e.target.value)}>
            <option value="">All Seller Profiles</option>
            {sellerProfiles.map(sp => (
              <option key={sp.id} value={sp.id}>
                {sp.business_name} {sp.gstin ? `(${sp.gstin.slice(0, 8)}…)` : ''}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Table */}
      <div className="glass-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr className="border-b border-white/10">
              <th className="th">Number</th>
              <th className="th">Type</th>
              <th className="th">Date</th>
              <th className="th">Customer</th>
              <th className="th text-right">Amount</th>
              <th className="th text-right">Pending</th>
              {showProfit && <th className="th text-right">Profit</th>}
              <th className="th">Status</th>
              <th className="th">Rev</th>
              <th className="th">Actions</th>
            </tr></thead>
            <tbody>
              {loading && <tr><td colSpan={showProfit ? 10 : 9} className="td text-center text-gray-500 py-8">Loading…</td></tr>}
              {!loading && docs.length === 0 && (
                <tr><td colSpan={showProfit ? 10 : 9} className="td text-center text-gray-500 py-8">No records found.</td></tr>
              )}
              {docs.map(doc => {
                const snap = (() => { try { return JSON.parse(doc.customer_snapshot) } catch { return {} } })()
                const sellerSnap = (() => { try { return JSON.parse(doc.seller_snapshot) } catch { return null } })()
                const phoneDisplay = (doc.customer_phone && !doc.customer_phone.startsWith('NO_PHONE_'))
                  ? doc.customer_phone
                  : (snap.phone && !snap.phone.startsWith('NO_PHONE_') ? snap.phone : '')
                const customerName = snap.name || (phoneDisplay ? `Customer (${phoneDisplay})` : '—')
                const pendingAmount = doc.doc_type === 'INVOICE' && doc.payment_status !== 'CANCELLED'
                  ? Math.max(0, doc.grand_total - (doc.paid_amount || 0))
                  : 0
                const totalCost = Number(doc.total_purchase_cost) || 0
                const isInvoice = doc.doc_type === 'INVOICE'
                const isCancelled = doc.payment_status === 'CANCELLED'
                const profit = isCancelled ? 0 : (Number(doc.grand_total) - totalCost)
                const marginPct = totalCost > 0 ? (profit / totalCost) * 100 : (Number(doc.grand_total) > 0 ? 100 : 0)

                return (
                  <tr key={doc.id} className="tr">
                    <td className="td font-mono text-xs text-brand-300">
                      <div>{doc.doc_number}</div>
                      {sellerSnap?.business_name && (
                        <div className="text-[10px] text-gray-400 font-sans truncate max-w-[120px]" title={`${sellerSnap.business_name} (${sellerSnap.gstin || ''})`}>
                          🏢 {sellerSnap.business_name}
                        </div>
                      )}
                    </td>
                    <td className="td">
                      <span className={doc.doc_type === 'INVOICE' ? 'badge-paid' : 'badge-draft'}>{doc.doc_type}</span>
                    </td>
                    <td className="td text-gray-400">{formatDate(doc.doc_date)}</td>
                    <td className="td">
                      <span className="font-medium text-gray-200">{customerName}</span>
                      {phoneDisplay && <><br/><span className="text-xs text-gray-400 font-mono">{phoneDisplay}</span></>}
                    </td>
                    <td className="td text-right">
                      <span className="font-medium text-emerald-400 block">{formatINR(doc.grand_total)}</span>
                      {doc.payment_status === 'PARTIAL' && (
                        <span className="text-[11px] text-amber-400 block">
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
                        <span className="text-gray-500 text-xs">—</span>
                      )}
                    </td>
                    {showProfit && (
                      <td className="td text-right">
                        {isCancelled ? (
                          <span className="text-gray-500 text-xs">—</span>
                        ) : isInvoice ? (
                          profit >= 0 ? (
                            <div>
                              <span className="font-semibold text-emerald-400 font-mono text-xs block">
                                +{formatINR(profit)}
                              </span>
                              <span className="text-[10px] text-emerald-400/80 block">
                                ({marginPct.toFixed(1)}%)
                              </span>
                            </div>
                          ) : (
                            <div>
                              <span className="font-semibold text-red-400 font-mono text-xs block">
                                {formatINR(profit)}
                              </span>
                              <span className="text-[10px] text-red-400/80 block">
                                ({marginPct.toFixed(1)}%)
                              </span>
                            </div>
                          )
                        ) : (
                          <div>
                            <span className="font-semibold text-amber-300 font-mono text-xs block" title="Potential Profit">
                              ~{formatINR(profit)}
                            </span>
                            <span className="text-[10px] text-amber-400/80 block" title="Potential Margin">
                              Est. ({marginPct.toFixed(1)}%)
                            </span>
                          </div>
                        )}
                      </td>
                    )}
                    <td className="td"><span className={STATUS_BADGE[doc.payment_status] || 'badge-draft'}>{doc.payment_status}</span></td>
                    <td className="td text-center text-gray-500 text-xs">v{doc.revision_number}</td>
                    <td className="td">
                      <div className="flex items-center gap-1">
                        <button onClick={() => handleView(doc)} className="btn-ghost p-1.5 text-blue-400" title="View Document"><Eye size={14} /></button>
                        <button onClick={() => handleWhatsAppShare(doc)} className="btn-ghost p-1.5 text-emerald-400 hover:bg-emerald-500/20" title="Share via WhatsApp"><WhatsAppIcon size={15} className="text-emerald-400" /></button>
                        {pendingAmount > 0 && (
                          <button
                            onClick={() => handleSendReminder(doc)}
                            className="btn-ghost p-1.5 text-amber-400 hover:bg-amber-500/20 hover:text-amber-300 transition-colors relative"
                            title={`Send Payment Reminder - ${(Number(doc.reminder_count) || 0) + 1} via WhatsApp (${formatINR(pendingAmount)} Due)${doc.reminder_count ? ` • Sent ${doc.reminder_count} time(s)` : ''}`}
                          >
                            <BellRing size={14} className="text-amber-400" />
                            {Boolean(doc.reminder_count && doc.reminder_count > 0) && (
                              <span className="absolute -top-1 -right-1 text-[9px] font-bold bg-amber-500 text-gray-950 rounded-full w-3.5 h-3.5 flex items-center justify-center leading-none">
                                {doc.reminder_count}
                              </span>
                            )}
                          </button>
                        )}
                        <button onClick={() => handlePrint(doc)} className="btn-ghost p-1.5 text-gray-300" title="Print"><Printer size={14} /></button>
                        {doc.doc_type === 'QUOTATION' && doc.payment_status !== 'CANCELLED' && (
                          <button onClick={() => handleConvert(doc)} className="btn-ghost p-1.5 text-emerald-400 hover:bg-emerald-500/20" title="Convert to Tax Invoice">
                            <FileCheck size={14} />
                          </button>
                        )}
                        {doc.payment_status !== 'CANCELLED' && (
                          <button onClick={() => handleEdit(doc)} className="btn-ghost p-1.5 text-brand-400" title="Edit"><Edit size={14} /></button>
                        )}
                        {doc.payment_status !== 'CANCELLED' && (
                          <button onClick={() => handleCancel(doc)} className="btn-ghost p-1.5 text-red-400" title="Cancel"><XCircle size={14} /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>

      {/* View Document Modal */}
      {viewDoc && (
        <InvoicePreviewModal
          doc={viewDoc}
          profile={profile}
          title={viewDoc.doc_number}
          titleBadge={
            <span className="text-[10px] text-gray-500">({viewDoc.doc_type})</span>
          }
          qrMode={sharingQrMode}
          actions={
            <>
              <button
                onClick={() => handleWhatsAppShare(viewDoc)}
                className="btn-primary text-xs py-1.5 bg-emerald-600 hover:bg-emerald-500 border-0 flex items-center gap-1.5 shadow-sm shadow-emerald-900/40"
                title="Share via WhatsApp"
              >
                <WhatsAppIcon size={13} className="text-white" /> WhatsApp
              </button>
              {viewDoc.doc_type === 'INVOICE' && Math.max(0, viewDoc.grand_total - (viewDoc.paid_amount || 0)) > 0 && viewDoc.payment_status !== 'CANCELLED' && (
                <button
                  onClick={() => handleSendReminder(viewDoc)}
                  className="btn-primary text-xs py-1.5 bg-amber-600 hover:bg-amber-500 border-0 flex items-center gap-1.5 text-white"
                  title={`Send Payment Reminder (#${(Number(viewDoc.reminder_count) || 0) + 1}) via WhatsApp`}
                >
                  <BellRing size={13} />
                  {viewDoc.reminder_count ? `Remind #${(Number(viewDoc.reminder_count) || 0) + 1}` : 'Remind'}
                </button>
              )}
              {viewDoc.doc_type === 'QUOTATION' && viewDoc.payment_status !== 'CANCELLED' && (
                <button
                  onClick={() => handleConvert(viewDoc)}
                  className="btn-primary text-xs py-1.5 bg-emerald-600 hover:bg-emerald-500 border-0 flex items-center gap-1.5"
                >
                  <FileCheck size={13} /> Convert
                </button>
              )}
              <button
                onClick={() => window.print()}
                className="btn-primary text-xs py-1.5 flex items-center gap-1.5"
              >
                <Printer size={13} /> Print
              </button>
            </>
          }
          onClose={() => setViewDoc(null)}
          templateRef={viewModalPdfRef}
        />
      )}

      {/* Hidden target for generating PDF when sharing directly from table row */}
      {sharingDoc && (
        <div style={{ position: 'fixed', left: '-9999px', top: 0, width: sharingA5 ? '148mm' : '210mm', opacity: 0, pointerEvents: 'none' }}>
          <div ref={hiddenPdfRef}>
            <A4InvoiceTemplate doc={sharingDoc} profile={profile} qrMode={sharingQrMode} pageSize={sharingA5 ? 'A5' : 'A4'} />
          </div>
        </div>
      )}

    </>
  )
}
