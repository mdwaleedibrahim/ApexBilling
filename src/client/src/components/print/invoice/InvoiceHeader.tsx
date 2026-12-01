import { formatDateTime } from '../../../utils/upiHelper'

export default function InvoiceHeader({ doc, seller, isA5, isQuotation, accentColor }: {
  doc: any
  seller: any
  isA5: boolean
  isQuotation: boolean
  accentColor: string
}) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: isA5 ? 8 : 12, paddingBottom: isA5 ? 6 : 10, borderBottom: `1.5px solid ${accentColor}` }}>
      {/* Left: Seller identity */}
      <div style={{ maxWidth: '64%' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
          <h1 style={{ fontSize: isA5 ? '1.15em' : '1.25em', fontWeight: 800, color: '#0f172a', margin: 0, letterSpacing: '-0.02em', lineHeight: 1.2 }}>
            {seller.business_name}
          </h1>
          {seller.trade_name && (
            <span style={{
              fontSize: '0.625em',
              fontWeight: 600,
              color: accentColor,
              background: '#f1f5f9',
              border: '1px solid #e2e8f0',
              padding: '1px 5px',
              borderRadius: 3,
              lineHeight: 1.2,
            }}>
              {seller.trade_name}
            </span>
          )}
        </div>
        <p style={{ margin: '3px 0 0 0', color: '#475569', fontSize: '0.6875em', lineHeight: 1.35 }}>
          {seller.address_line1}{seller.address_line2 ? `, ${seller.address_line2}` : ''}
          {seller.city ? ` · ${seller.city} — ${seller.pincode}` : ''}
        </p>
        <div style={{ marginTop: 3, display: 'flex', gap: 10, fontSize: '0.65625em', color: '#64748b' }}>
          {seller.gstin && <span>GSTIN: <strong style={{ color: '#0f172a', fontFamily: 'monospace' }}>{seller.gstin}</strong></span>}
          {seller.phone && <span>Ph: <strong style={{ color: '#0f172a' }}>{seller.phone}</strong></span>}
        </div>
      </div>

      {/* Right: Document Identification */}
      <div style={{ textAlign: 'right', minWidth: isA5 ? 135 : 170 }}>
        <div style={{ fontSize: '0.8125em', fontWeight: 800, color: accentColor, letterSpacing: '0.06em', textTransform: 'uppercase', lineHeight: 1.15 }}>
          {isQuotation ? 'Estimate / Quotation' : 'Tax Invoice'}
        </div>
        <div style={{ fontSize: '1em', fontWeight: 800, color: '#0f172a', fontFamily: 'monospace', letterSpacing: '-0.01em', marginTop: 2 }}>
          {doc.doc_number}
        </div>
        <div style={{ fontSize: '0.65625em', color: '#64748b', marginTop: 2 }}>
          <span>Date: </span>
          <strong style={{ color: '#334155' }}>{formatDateTime(doc.doc_date, doc.doc_time || doc.created_at)}</strong>
        </div>
        {doc.revision_number > 1 && (
          <span style={{ display: 'inline-block', marginTop: 2, fontSize: '0.59375em', fontWeight: 700, color: '#b45309', background: '#fef3c7', border: '1px solid #fde68a', padding: '1px 5px', borderRadius: 3 }}>
            Rev v{doc.revision_number}
          </span>
        )}
      </div>
    </div>
  )
}
