// components/inventory/InventoryTable.tsx — Product CRUD + CSV export & bulk import
import { useEffect, useState, useRef } from 'react'
import { Plus, Trash2, Edit, Upload, Download, Search, Save, X, FileText, CheckCircle2, AlertCircle } from 'lucide-react'
import { api } from '../../utils/api'
import { formatINR } from '../../utils/upiHelper'
import { GST_RATES } from '../../utils/gstEngine'
import { useDialogStore } from '../../store/useDialogStore'
import { useDataStore } from '../../store/useDataStore'

const EMPTY = { sku: '', name: '', hsn_sac: '', unit: 'PCS', purchase_price: 0, selling_price: 0, mrp: 0, tax_rate: 18, stock_qty: 0 }

export default function InventoryTable() {
  const [products, setProducts] = useState<any[]>(() => useDataStore.getState().products || [])
  const [search, setSearch] = useState('')
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState<any>(EMPTY)
  const [showForm, setShowForm] = useState(false)
  const [pendingCsv, setPendingCsv] = useState<{ name: string; text: string; rowCount: number } | null>(null)
  const [stockMode, setStockMode] = useState<'replace' | 'add'>('replace')
  const [importing, setImporting] = useState(false)
  const [csvResult, setCsvResult] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = async () => {
    const q = search.trim()
    const data = q ? await api.inventory.search(q) : await useDataStore.getState().refreshProducts()
    setProducts(data || [])
  }

  useEffect(() => { load() }, [search])

  const save = async () => {
    setLoading(true)
    try {
      if (editId) { await api.inventory.update(editId, form) }
      else { await api.inventory.create(form) }
      setShowForm(false); setEditId(null); setForm(EMPTY); load()
    } finally { setLoading(false) }
  }

  const del = async (id: string) => {
    const ok = await useDialogStore.getState().show('Delete this product?', true, 'Confirm Deletion')
    if (!ok) return
    await api.inventory.delete(id); load()
  }

  const startEdit = (p: any) => {
    setForm({
      sku: p.sku,
      name: p.name,
      hsn_sac: p.hsn_sac || '',
      unit: p.unit,
      purchase_price: p.purchase_price,
      selling_price: p.selling_price,
      mrp: p.mrp || 0,
      tax_rate: p.tax_rate,
      stock_qty: p.stock_qty,
    })
    setEditId(p.id); setShowForm(true)
  }

  const handleExportCsv = () => {
    const link = document.createElement('a')
    link.href = api.inventory.exportCsvUrl()
    link.setAttribute('download', `inventory-export-${new Date().toLocaleDateString('en-CA')}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const handleCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const lineCount = text.split('\n').filter(l => l.trim().length > 0).length - 1
      setPendingCsv({
        name: file.name,
        text,
        rowCount: Math.max(0, lineCount)
      })
      setStockMode('replace')
    } finally {
      e.target.value = ''
    }
  }

  const confirmImport = async () => {
    if (!pendingCsv) return
    setImporting(true)
    try {
      const result = await api.inventory.importCsv(pendingCsv.text, stockMode)
      setCsvResult(result)
      setPendingCsv(null)
      load()
    } catch (err: any) {
      setCsvResult({
        inserted: 0,
        updated: 0,
        errors: [{ row: 0, message: err.message || 'Import failed' }]
      })
    } finally {
      setImporting(false)
    }
  }

  const f = (k: string, v: any) => setForm((p: any) => ({ ...p, [k]: v }))

  return (
    <div className="p-6 space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-48">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input className="input pl-8" placeholder="Search SKU or name…" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <button onClick={() => { setShowForm(true); setEditId(null); setForm(EMPTY) }} className="btn-primary">
          <Plus size={16} /> Add Product
        </button>
        <button onClick={handleExportCsv} className="btn-secondary" title="Export all inventory as CSV for bulk editing">
          <Download size={16} /> Export CSV
        </button>
        <button onClick={() => fileRef.current?.click()} className="btn-secondary" title="Import or bulk update products from CSV">
          <Upload size={16} /> Import CSV
        </button>
        <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleCsvFile} />
      </div>

      {/* CSV Import Confirmation Modal */}
      {pendingCsv && (
        <div className="modal-backdrop">
          <div className="glass-card max-w-lg w-full p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="text-brand-400" size={20} />
                <h3 className="text-base font-bold text-gray-100">Bulk Import Inventory</h3>
              </div>
              <button onClick={() => setPendingCsv(null)} className="btn-ghost p-1">
                <X size={16} />
              </button>
            </div>

            <div className="bg-white/5 rounded-xl p-3 border border-white/10 flex items-center justify-between text-sm">
              <div>
                <p className="font-semibold text-gray-200">{pendingCsv.name}</p>
                <p className="text-xs text-gray-400 mt-0.5">{pendingCsv.rowCount} data row{pendingCsv.rowCount === 1 ? '' : 's'} detected</p>
              </div>
              <span className="text-xs font-mono px-2 py-1 bg-brand-500/20 text-brand-300 rounded-md border border-brand-500/30">
                Ready to import
              </span>
            </div>

            <div className="space-y-3">
              <label className="text-xs font-semibold text-gray-300 uppercase tracking-wider block">
                How should stock quantities be updated?
              </label>

              <div
                onClick={() => setStockMode('replace')}
                className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                  stockMode === 'replace'
                    ? 'bg-brand-600/15 border-brand-500/40 text-gray-100 shadow-sm'
                    : 'bg-white/5 border-white/10 text-gray-400 hover:bg-white/10'
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="stockMode"
                    checked={stockMode === 'replace'}
                    onChange={() => setStockMode('replace')}
                    className="mt-1"
                  />
                  <div>
                    <p className="text-sm font-semibold text-gray-100">Update Stock to CSV Values (Bulk Edit)</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      Sets product stock directly to the CSV value. Recommended when re-uploading an edited inventory file or performing a stock audit.
                    </p>
                  </div>
                </div>
              </div>

              <div
                onClick={() => setStockMode('add')}
                className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                  stockMode === 'add'
                    ? 'bg-brand-600/15 border-brand-500/40 text-gray-100 shadow-sm'
                    : 'bg-white/5 border-white/10 text-gray-400 hover:bg-white/10'
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="stockMode"
                    checked={stockMode === 'add'}
                    onChange={() => setStockMode('add')}
                    className="mt-1"
                  />
                  <div>
                    <p className="text-sm font-semibold text-gray-100">Add CSV Quantities to Current Stock</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      Increments existing stock counts by the quantity in the CSV. Recommended for incoming shipment receipts.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t border-white/10">
              <button onClick={() => setPendingCsv(null)} disabled={importing} className="btn-secondary">
                Cancel
              </button>
              <button onClick={confirmImport} disabled={importing} className="btn-primary flex items-center gap-2">
                <Upload size={16} />
                {importing ? 'Importing…' : 'Confirm & Import'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CSV Result Banner */}
      {csvResult && (
        <div className="glass-card p-4 text-sm border-emerald-500/30">
          <div className="flex items-center justify-between mb-2">
            <p className="font-semibold text-gray-200 flex items-center gap-2">
              <CheckCircle2 size={16} className="text-emerald-400" />
              Import Completed
            </p>
            <button onClick={() => setCsvResult(null)} className="btn-ghost p-1"><X size={14} /></button>
          </div>
          <p className="text-emerald-400">✓ Inserted new: {csvResult.inserted} &nbsp;·&nbsp; Updated: {csvResult.updated}</p>
          {csvResult.errors && csvResult.errors.length > 0 && (
            <div className="mt-2 pt-2 border-t border-white/10 space-y-1">
              <p className="text-red-400 font-semibold flex items-center gap-1">
                <AlertCircle size={14} /> {csvResult.errors.length} issue(s) encountered:
              </p>
              <div className="max-h-32 overflow-y-auto text-xs text-red-300/90 font-mono space-y-0.5">
                {csvResult.errors.map((err: any, idx: number) => (
                  <p key={idx}>{err.message || JSON.stringify(err)}</p>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Add/Edit Form */}
      {showForm && (
        <div className="glass-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="section-title">{editId ? 'Edit Product' : 'New Product'}</h3>
            <button onClick={() => { setShowForm(false); setEditId(null) }} className="btn-ghost p-1"><X size={16} /></button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div><label className="label">SKU *</label><input className="input" value={form.sku} onChange={e => f('sku', e.target.value)} placeholder="PROD-001" /></div>
            <div className="col-span-2"><label className="label">Name *</label><input className="input" value={form.name} onChange={e => f('name', e.target.value)} placeholder="Product Name" /></div>
            <div><label className="label">Unit</label>
              <select className="input" value={form.unit} onChange={e => f('unit', e.target.value)}>
                {['PCS','KG','LTR','MTR','BOX','PKT','NOS'].map(u => <option key={u}>{u}</option>)}
              </select>
            </div>
            <div><label className="label">HSN/SAC</label><input className="input" value={form.hsn_sac} onChange={e => f('hsn_sac', e.target.value)} placeholder="HSN Code" /></div>
            <div><label className="label">Purchase Price</label><input type="number" step="0.01" className="input" value={form.purchase_price} onChange={e => f('purchase_price', parseFloat(e.target.value) || 0)} /></div>
            <div><label className="label">Price (Selling) *</label><input type="number" step="0.01" className="input" value={form.selling_price} onChange={e => f('selling_price', parseFloat(e.target.value) || 0)} /></div>
            <div><label className="label">MRP (Printed)</label><input type="number" step="0.01" className="input" value={form.mrp} onChange={e => f('mrp', parseFloat(e.target.value) || 0)} placeholder="0.00" /></div>
            <div><label className="label">GST %</label>
              <select className="input" value={form.tax_rate} onChange={e => f('tax_rate', parseFloat(e.target.value))}>
                {GST_RATES.map(r => <option key={r} value={r}>{r}%</option>)}
              </select>
            </div>
            <div><label className="label">Stock Qty</label><input type="number" className="input" value={form.stock_qty} onChange={e => f('stock_qty', parseInt(e.target.value) || 0)} /></div>
          </div>
          <div className="flex gap-2">
            <button onClick={save} disabled={loading} className="btn-primary"><Save size={16} />{loading ? 'Saving…' : 'Save Product'}</button>
            <button onClick={() => { setShowForm(false); setEditId(null) }} className="btn-secondary">Cancel</button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="glass-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr className="border-b border-white/10">
              <th className="th">SKU</th><th className="th">Name</th><th className="th">HSN</th>
              <th className="th">Unit</th><th className="th text-right text-blue-400">Purchase Price</th>
              <th className="th text-right">Price</th>
              <th className="th text-right">MRP</th>
              <th className="th text-right">GST %</th>
              <th className="th text-right">Stock</th><th className="th">Actions</th>
            </tr></thead>
            <tbody>
              {products.length === 0 && <tr><td colSpan={10} className="td text-center text-gray-500 py-8">No products. Add one or import CSV.</td></tr>}
              {products.map(p => (
                <tr key={p.id} className="tr">
                  <td className="td font-mono text-xs text-gray-400">{p.sku}</td>
                  <td className="td font-medium">{p.name}</td>
                  <td className="td text-gray-500 text-xs">{p.hsn_sac || '—'}</td>
                  <td className="td text-gray-400">{p.unit}</td>
                  <td className="td text-right text-blue-400 font-mono text-xs">{formatINR(p.purchase_price)}</td>
                  <td className="td text-right font-medium text-emerald-400">{formatINR(p.selling_price)}</td>
                  <td className="td text-right text-amber-300/80">{p.mrp ? formatINR(p.mrp) : '—'}</td>
                  <td className="td text-right text-xs text-gray-400">{p.tax_rate}%</td>
                  <td className={`td text-right font-medium ${p.stock_qty <= 5 ? 'text-red-400' : 'text-gray-200'}`}>{p.stock_qty}</td>
                  <td className="td">
                    <div className="flex gap-1">
                      <button onClick={() => startEdit(p)} className="btn-ghost p-1.5 text-brand-400" title="Edit Product"><Edit size={14} /></button>
                      <button onClick={() => del(p.id)} className="btn-ghost p-1.5 text-red-400" title="Delete Product"><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
