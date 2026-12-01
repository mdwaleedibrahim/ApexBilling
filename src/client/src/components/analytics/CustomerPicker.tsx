import { RefObject } from 'react'
import ReactDOM from 'react-dom'
import { Search, X } from 'lucide-react'
import { formatINR } from '../../utils/upiHelper'

interface CustomerPickerProps {
  searchTerm: string
  setSearchTerm: (v: string) => void
  selectedPhone: string | null
  dropdownOpen: boolean
  setDropdownOpen: (v: boolean) => void
  dropdownRect: DOMRect | null
  setDropdownRect: (r: DOMRect | null) => void
  highlightIndex: number
  setHighlightIndex: (v: number | ((prev: number) => number)) => void
  filteredCustomers: any[]
  isExactSelected: boolean
  handleSelectCustomer: (c: any) => void
  onClear: () => void
  inputRef: RefObject<HTMLInputElement>
  dropdownRef: RefObject<HTMLDivElement>
  portalRef: RefObject<HTMLDivElement>
}

// Autocomplete Customer Combobox
export default function CustomerPicker({
  searchTerm, setSearchTerm, selectedPhone, dropdownOpen, setDropdownOpen, dropdownRect, setDropdownRect,
  highlightIndex, setHighlightIndex, filteredCustomers, isExactSelected, handleSelectCustomer, onClear,
  inputRef, dropdownRef, portalRef,
}: CustomerPickerProps) {
  return (
    <div className="relative min-w-[340px] max-w-lg w-full" ref={dropdownRef} style={{ position: 'relative' }}>
      <div className="relative flex items-center">
        <Search size={14} className="absolute left-3.5 text-gray-400 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          className="input !pl-9 !pr-16 !py-2 w-full text-sm font-medium bg-[#111827] focus:border-brand-500 rounded-xl"
          style={{ backgroundColor: '#111827' }}
          placeholder="Search or select client by name / phone… (Enter to select)"
          value={searchTerm}
          onFocus={() => {
            if (inputRef.current) setDropdownRect(inputRef.current.getBoundingClientRect())
            setDropdownOpen(true)
          }}
          onChange={(e) => {
            if (inputRef.current) setDropdownRect(inputRef.current.getBoundingClientRect())
            setSearchTerm(e.target.value)
            setHighlightIndex(0)
            setDropdownOpen(true)
          }}
          onKeyDown={(e) => {
            if (!dropdownOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
              if (inputRef.current) setDropdownRect(inputRef.current.getBoundingClientRect())
              setDropdownOpen(true)
              return
            }
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setHighlightIndex(prev => Math.min(prev + 1, Math.max(0, filteredCustomers.length - 1)))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setHighlightIndex(prev => Math.max(prev - 1, 0))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              if (filteredCustomers.length > 0) {
                const chosen = filteredCustomers[highlightIndex] || filteredCustomers[0]
                handleSelectCustomer(chosen)
              }
            } else if (e.key === 'Escape') {
              setDropdownOpen(false)
            }
          }}
        />

        <div className="absolute right-2.5 flex items-center gap-1">
          {(searchTerm || selectedPhone) && (
            <button
              type="button"
              onClick={() => {
                onClear()
                inputRef.current?.focus()
              }}
              className="p-1 text-gray-400 hover:text-red-400 hover:bg-white/10 rounded-full transition-colors"
              title="Clear customer"
            >
              <X size={14} />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const next = !dropdownOpen
              setDropdownOpen(next)
              if (next) inputRef.current?.focus()
            }}
            className="text-xs text-brand-400 hover:text-brand-300 font-semibold p-1"
            title="Toggle client list"
          >
            {dropdownOpen ? '▲' : '▼'}
          </button>
        </div>
      </div>

      {dropdownOpen && dropdownRect && ReactDOM.createPortal(
        <div
          ref={portalRef}
          style={{
            position: 'fixed',
            top: dropdownRect.bottom + 6,
            left: dropdownRect.left,
            width: dropdownRect.width,
            zIndex: 9999,
            borderRadius: '12px',
            overflow: 'hidden',
            background: '#0f172a',
            border: '1px solid #334155',
            boxShadow: '0 25px 70px rgba(0,0,0,0.95)',
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: '8px 12px',
              fontSize: '11px',
              fontWeight: 600,
              textTransform: '',
              letterSpacing: '0.05em',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: '#1e293b',
              borderBottom: '1px solid #334155',
              color: '#94a3b8',
            }}
          >
            <span>{searchTerm.trim() && !isExactSelected ? 'Matching Clients' : 'All Clients'}</span>
            <span style={{ color: '#818cf8', fontFamily: 'monospace' }}>{filteredCustomers.length} clients</span>
          </div>

          {/* Scrollable list */}
          <div style={{ maxHeight: '320px', overflowY: 'auto', background: '#0f172a' }}>
            {filteredCustomers.length === 0 ? (
              <div style={{ padding: '20px', textAlign: 'center', fontSize: '12px', color: '#64748b' }}>
                No clients found matching &ldquo;{searchTerm}&rdquo;
              </div>
            ) : (
              filteredCustomers.map((c, idx) => {
                const isSelected = selectedPhone === c.phone
                const isHighlighted = idx === highlightIndex
                return (
                  <div
                    key={c.phone}
                    onMouseDown={(e) => {
                      e.preventDefault()
                      handleSelectCustomer(c)
                    }}
                    onClick={() => handleSelectCustomer(c)}
                    style={{
                      padding: '10px 14px',
                      borderBottom: '1px solid #1e293b',
                      background: isSelected ? '#1d4ed8' : isHighlighted ? '#1e293b' : '#0f172a',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                    onMouseEnter={() => setHighlightIndex(idx)}
                  >
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: 600, color: '#f1f5f9' }}>{c.name}</div>
                      <div style={{ fontSize: '11px', fontFamily: 'monospace', color: isSelected ? '#bfdbfe' : '#64748b', marginTop: '2px' }}>{c.phone}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      {c.outstanding_balance > 0 ? (
                        <>
                          <span style={{ fontSize: '10px', color: '#f87171', display: 'block', fontWeight: 500 }}>Due</span>
                          <span style={{ fontSize: '11px', fontFamily: 'monospace', color: '#f87171' }}>{formatINR(c.outstanding_balance)}</span>
                        </>
                      ) : (
                        <span style={{ fontSize: '10px', fontFamily: 'monospace', color: '#34d399' }}>Clear</span>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
