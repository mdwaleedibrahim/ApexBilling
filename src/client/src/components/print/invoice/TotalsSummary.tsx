import { formatINR } from '../../../utils/upiHelper'
import { formatPaymentDate } from './invoiceCalc'

export default function TotalsSummary({ doc, isA5, isPartial, isCredit, hideTax, balanceDue, paymentHistory, displayedSubtotal, additionalRupeeDiscount, docTaxableAmount, docCgstTotal, docSgstTotal }: {
  doc: any
  isA5: boolean
  isPartial: boolean
  isCredit: boolean
  hideTax: boolean
  balanceDue: number
  paymentHistory: Array<{ date: string; amount: number; mode?: string }>
  displayedSubtotal: number
  additionalRupeeDiscount: number
  docTaxableAmount: number
  docCgstTotal: number
  docSgstTotal: number
}) {
  return (
      <div style={{ border: '1px solid #e2e8f0', borderRadius: 6, overflow: 'hidden', background: '#ffffff' }}>
        {[
          ['Subtotal', formatINR(displayedSubtotal)],
          additionalRupeeDiscount > 0 ? ['Discount', `− ${formatINR(additionalRupeeDiscount)}`] : null,
          !hideTax ? ['Taxable Value', formatINR(docTaxableAmount)] : null,
          !hideTax ? ['CGST Total', formatINR(docCgstTotal)] : null,
          !hideTax ? ['SGST Total', formatINR(docSgstTotal)] : null,
          doc.round_off !== 0 ? ['Round Off', (doc.round_off > 0 ? '+' : '') + formatINR(Math.abs(doc.round_off))] : null,
          (!isCredit && isPartial) ? ['Amount Paid', formatINR(doc.paid_amount || 0)] : null,
          (!isCredit && isPartial) ? ['Balance Due', formatINR(balanceDue)] : null,
        ].filter(Boolean).map(([label, value]: any, idx) => (
          <div
            key={label}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              padding: isA5 ? '3px 7px' : '4px 9px',
              fontSize: isA5 ? '0.625em' : '0.65625em',
              borderBottom: '1px solid #f1f5f9',
              background: idx % 2 === 0 ? '#ffffff' : '#fafafa',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            <span style={{ color: label === 'Balance Due' ? '#dc2626' : (label === 'Amount Paid' ? '#16a34a' : '#64748b'), fontWeight: isPartial && (label === 'Balance Due' || label === 'Amount Paid') ? 700 : 400 }}>
              {label}
            </span>
            <span style={{ fontWeight: 600, color: label === 'Balance Due' ? '#dc2626' : (label === 'Amount Paid' ? '#16a34a' : '#334155') }}>
              {value}
            </span>
          </div>
        ))}

        {/* Grand Total Row */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: isA5 ? '4px 7px' : '6px 9px', background: '#0f172a', color: 'white' }}>
          <span style={{ fontSize: isA5 ? '0.7em' : '0.75em', fontWeight: 700, letterSpacing: '0.02em', textTransform: 'uppercase' }}>Grand Total</span>
          <span style={{ fontSize: isA5 ? '0.88em' : '0.95em', fontWeight: 800, letterSpacing: '-0.01em', fontVariantNumeric: 'tabular-nums' }}>{formatINR(doc.grand_total)}</span>
        </div>

        {/* Credit Payment Ledger */}
        {isCredit && (
          <div style={{ borderTop: '1px solid #e2e8f0', background: '#ffffff' }}>
            {paymentHistory.map((p, idx) => (
              <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', padding: isA5 ? '3px 7px' : '4px 9px', fontSize: '0.625em', borderBottom: '1px solid #f1f5f9', background: idx % 2 === 0 ? '#ffffff' : '#fcfcfd', fontVariantNumeric: 'tabular-nums' }}>
                <span style={{ color: '#475569', fontWeight: 500 }}>
                  Paid: {formatPaymentDate(p.date)}{p.mode ? ` (${p.mode})` : ''}
                </span>
                <span style={{ fontWeight: 600, color: '#0f172a' }}>{formatINR(p.amount)}</span>
              </div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: isA5 ? '3px 7px' : '4px 9px', fontSize: '0.65625em', borderBottom: '1px solid #e2e8f0', background: '#f0fdf4', fontVariantNumeric: 'tabular-nums' }}>
              <span style={{ color: '#16a34a', fontWeight: 700 }}>Total Paid</span>
              <span style={{ fontWeight: 700, color: '#16a34a' }}>{formatINR(doc.paid_amount || 0)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: isA5 ? '3px 7px' : '4px 9px', fontSize: '0.65625em', background: balanceDue > 0 ? '#fef2f2' : '#f8fafc', fontVariantNumeric: 'tabular-nums' }}>
              <span style={{ color: balanceDue > 0 ? '#dc2626' : '#64748b', fontWeight: 700 }}>Balance Due</span>
              <span style={{ fontWeight: 700, color: balanceDue > 0 ? '#dc2626' : '#64748b' }}>{formatINR(balanceDue)}</span>
            </div>
          </div>
        )}
      </div>
  )
}
