import { useEffect, useState, useRef } from 'react'
import { Users } from 'lucide-react'
import { api } from '../../utils/api'
import { useDataStore } from '../../store/useDataStore'
import { useBillingStore } from '../../store/useBillingStore'
import { useDialogStore } from '../../store/useDialogStore'
import A4InvoiceTemplate from '../print/A4InvoiceTemplate'
import { checkFitsInA5, setPrintPageSize } from '../../utils/printHelper'
import { shareInvoiceViaWhatsApp } from '../../utils/whatsappHelper'
import CustomerPicker from './CustomerPicker'
import CustomerEmptyState from './CustomerEmptyState'
import CustomerProfileCard from './CustomerProfileCard'
import PurchasedItemsTable from './PurchasedItemsTable'
import CustomerDocsTable from './CustomerDocsTable'
import CustomerDocModal from './CustomerDocModal'

interface Props {
  initialPhone?: string | null
  onEdit: (doc: any) => void
}

export default function CustomerAnalyticsTab({ initialPhone, onEdit }: Props) {
  const [customers, setCustomers] = useState<any[]>(() => useDataStore.getState().customers || [])
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedPhone, setSelectedPhone] = useState<string | null>(initialPhone || null)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [dropdownRect, setDropdownRect] = useState<DOMRect | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  
  // Analytics state
  const [loading, setLoading] = useState(false)
  const [analyticsData, setAnalyticsData] = useState<any>(null)

  // Records / Documents state
  const [docs, setDocs] = useState<any[]>([])
  const [docsLoading, setDocsLoading] = useState(false)
  const [docSearch, setDocSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  // Modals & Refs
  const [profile, setProfile] = useState<any>(() => {
    const p = useDataStore.getState().defaultProfile
    return p?.profile ? { ...p.profile, upiAccounts: p.upiAccounts || [] } : null
  })
  const [viewDoc, setViewDoc] = useState<any>(null)
  const [sharingDoc, setSharingDoc] = useState<any>(null)
  const [highlightIndex, setHighlightIndex] = useState(0)
  const hiddenPdfRef = useRef<HTMLDivElement>(null)
  const viewModalPdfRef = useRef<HTMLDivElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const portalRef = useRef<HTMLDivElement>(null)

  const store = useBillingStore()

  // Load customer list and seller profile
  useEffect(() => {
    api.customers.list().then(list => {
      setCustomers(list || [])
      if (!selectedPhone && list && list.length > 0) {
        setSelectedPhone(list[0].phone)
      }
    }).catch(console.error)

    api.settings.getProfile().then(p => {
      setProfile(p?.profile ? { ...p.profile, upiAccounts: p.upiAccounts || [] } : null)
    }).catch(console.error)
  }, [])

  // When initialPhone prop changes from outside (e.g. shortcut clicked)
  useEffect(() => {
    if (initialPhone) {
      setSelectedPhone(initialPhone)
    }
  }, [initialPhone])

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(target) &&
        (!portalRef.current || !portalRef.current.contains(target))
      ) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Load Analytics Data when selectedPhone changes
  const loadAnalytics = async (phone: string) => {
    if (!phone) return
    setLoading(true)
    try {
      const data = await api.analytics.customer(phone)
      setAnalyticsData(data)
    } catch (e) {
      console.error('Failed to load customer analytics:', e)
    } finally {
      setLoading(false)
    }
  }

  // Load Customer Invoices & Quotations
  const loadCustomerDocs = async (phone: string) => {
    if (!phone) return
    setDocsLoading(true)
    try {
      const list = await api.documents.list({
        customer_phone: phone,
        type: typeFilter || undefined,
        status: statusFilter || undefined,
        search: docSearch.trim() || undefined,
      })
      setDocs(list || [])
    } catch (e) {
      console.error('Failed to load customer documents:', e)
    } finally {
      setDocsLoading(false)
    }
  }

  useEffect(() => {
    if (selectedPhone) {
      loadAnalytics(selectedPhone)
      loadCustomerDocs(selectedPhone)
    }
  }, [selectedPhone, typeFilter, statusFilter, docSearch])

  useEffect(() => {
    if (analyticsData?.customer) {
      setSearchTerm(`${analyticsData.customer.name} (${analyticsData.customer.phone})`)
    }
  }, [analyticsData?.customer])

  // Document actions matching RecordsHistoryTab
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
    if (selectedPhone) {
      loadAnalytics(selectedPhone)
      loadCustomerDocs(selectedPhone)
    }
  }

  const handleConvert = async (doc: any) => {
    const full = await api.documents.get(doc.id)
    store.convertQuotationToInvoice(full)
    if (viewDoc) setViewDoc(null)
    onEdit(full)
  }

  const handlePrint = async (doc: any) => {
    const full = (doc.items && doc.items.length) ? doc : await api.documents.get(doc.id)
    setPrintPageSize(checkFitsInA5(full) ? 'A5' : 'A4')
    setViewDoc(full)
    setTimeout(() => window.print(), 300)
  }

  const handleWhatsAppShare = (doc: any) => {
    if (viewDoc && viewDoc.id === doc.id && viewModalPdfRef.current) {
      shareInvoiceViaWhatsApp(viewModalPdfRef.current, viewDoc, profile)
    } else {
      shareInvoiceViaWhatsApp(
        null,
        doc,
        profile,
        async () => {
          const fullDoc = (doc.items && doc.items.length) ? doc : await api.documents.get(doc.id)
          setSharingDoc(fullDoc)
          await new Promise(r => setTimeout(r, 120))
          return hiddenPdfRef.current
        }
      )
    }
  }

  const customer = analyticsData?.customer
  const metrics = analyticsData?.metrics
  const purchasedItems: any[] = analyticsData?.purchasedItems || []
  const maxQty = purchasedItems.length > 0 ? Math.max(...purchasedItems.map(i => i.total_quantity || 0)) : 1

  const isExactSelected = !!(customer && searchTerm.trim() === `${customer.name} (${customer.phone})`)
  const filteredCustomers = (searchTerm.trim() && !isExactSelected)
    ? customers.filter(c =>
        (c.name && c.name.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (c.phone && c.phone.includes(searchTerm))
      )
    : customers

  const handleSelectCustomer = (c: any) => {
    setSelectedPhone(c.phone)
    setSearchTerm(`${c.name} (${c.phone})`)
    setDropdownOpen(false)
  }


  return (
    <>
      <div className="no-print p-6 space-y-6 max-w-7xl mx-auto">
      {/* ── Top Header & Customer Autocomplete Combobox ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-card p-4 rounded-2xl border border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-500/20 border border-brand-500/30 flex items-center justify-center text-brand-400">
            <Users size={20} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white tracking-wide">Customer Analytics</h2>
            <p className="text-xs text-gray-400">Sales, revenue, item purchase history and document records</p>
          </div>
        </div>


        {/* Autocomplete Customer Combobox */}
        <CustomerPicker
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          selectedPhone={selectedPhone}
          dropdownOpen={dropdownOpen}
          setDropdownOpen={setDropdownOpen}
          dropdownRect={dropdownRect}
          setDropdownRect={setDropdownRect}
          highlightIndex={highlightIndex}
          setHighlightIndex={setHighlightIndex}
          filteredCustomers={filteredCustomers}
          isExactSelected={isExactSelected}
          handleSelectCustomer={handleSelectCustomer}
          onClear={() => {
            setSelectedPhone(null)
            setAnalyticsData(null)
            setDocs([])
            setSearchTerm('')
            setDropdownOpen(true)
          }}
          inputRef={inputRef}
          dropdownRef={dropdownRef}
          portalRef={portalRef}
        />
      </div>

      {!customer && <CustomerEmptyState onSelect={() => setDropdownOpen(true)} />}

      {customer && <CustomerProfileCard customer={customer} metrics={metrics} />}

      <PurchasedItemsTable purchasedItems={purchasedItems} maxQty={maxQty} />

      <CustomerDocsTable
        docs={docs}
        docSearch={docSearch}
        setDocSearch={setDocSearch}
        typeFilter={typeFilter}
        setTypeFilter={setTypeFilter}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        handleView={handleView}
        handleWhatsAppShare={handleWhatsAppShare}
        handlePrint={handlePrint}
        handleConvert={handleConvert}
        handleEdit={handleEdit}
        handleCancel={handleCancel}
      />
    </div>

      {viewDoc && (
        <CustomerDocModal
          viewDoc={viewDoc}
          profile={profile}
          viewModalPdfRef={viewModalPdfRef}
          handleWhatsAppShare={handleWhatsAppShare}
          handleConvert={handleConvert}
          onClose={() => setViewDoc(null)}
        />
      )}

      {/* ── Hidden target for generating PDF when sharing directly from table row ── */}
      <div style={{ position: 'fixed', left: '-9999px', top: '-9999px', width: sharingDoc && checkFitsInA5(sharingDoc) ? '148mm' : '210mm', opacity: 0, pointerEvents: 'none' }}>
        <div ref={hiddenPdfRef}>
          {sharingDoc && <A4InvoiceTemplate doc={sharingDoc} profile={profile} />}
        </div>
      </div>
    </>
  )
}
