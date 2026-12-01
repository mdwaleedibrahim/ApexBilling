import { formatINR, amountInWords } from '../../../utils/upiHelper'

export default function AmountInWordsCard({ doc, isA5, isQuotation, accentColor, totalSavings }: {
  doc: any
  isA5: boolean
  isQuotation: boolean
  accentColor: string
  totalSavings: number
}) {
  return (
        <div style={{ padding: isA5 ? '4px 8px' : '6px 10px', borderRadius: 6, background: '#f8fafc', border: '1px solid #e2e8f0', borderLeft: `3px solid ${accentColor}` }}>
          <span style={{ fontSize: '0.59375em', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Amount in Words</span>
          <p style={{ margin: '1px 0 0 0', fontSize: '0.6875em', fontWeight: 600, color: '#1e293b', lineHeight: 1.3 }}>{amountInWords(doc.grand_total)}</p>
          {totalSavings >= 0.5 && (
            <p style={{ margin: '2px 0 0 0', fontSize: '0.59375em', color: '#166534', fontWeight: 500 }}>
              {isQuotation ? 'You could save ' : 'You saved '}
              <strong style={{ fontWeight: 700 }}>{formatINR(totalSavings)}</strong> ({amountInWords(totalSavings)})
            </p>
          )}
        </div>
  )
}
