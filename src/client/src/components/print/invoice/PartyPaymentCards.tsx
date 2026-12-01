import { formatINR } from '../../../utils/upiHelper'

export default function PartyPaymentCards({ doc, snap, isA5, isQuotation, isPartial, isPaid, balanceDue }: {
  doc: any
  snap: any
  isA5: boolean
  isQuotation: boolean
  isPartial: boolean
  isPaid: boolean
  balanceDue: number
}) {
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: isA5 ? 6 : 10, tableLayout: 'auto' }}>
      <tbody>
        <tr>
          {/* Customer Panel: Left aligned, hugs content dynamically */}
          <td style={{ verticalAlign: 'top', padding: 0, textAlign: 'left' }}>
            <div style={{
              display: 'inline-block',
              padding: isA5 ? '4px 8px' : '6px 12px',
              border: '1px solid #e2e8f0',
              borderRadius: 6,
              background: '#f8fafc',
              textAlign: 'left',
              minWidth: isA5 ? 130 : 160,
              maxWidth: isQuotation ? '100%' : '56%',
              boxSizing: 'border-box'
            }}>
              <div style={{ fontSize: '0.59375em', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 3 }}>
                {isQuotation ? 'Quotation Issued To' : 'Billed To (Customer)'}
              </div>
              <div style={{ fontSize: '0.8125em', fontWeight: 700, color: '#0f172a' }}>
                {snap.name || (snap.phone && !snap.phone.startsWith('NO_PHONE_') ? `Customer (${snap.phone})` : 'Walk-in Customer')}
              </div>
              {snap.phone && !snap.phone.startsWith('NO_PHONE_') && (
                <div style={{ fontSize: '0.65625em', color: '#475569', marginTop: 1 }}>
                  Phone: <strong style={{ color: '#1e293b' }}>{snap.phone}</strong>
                </div>
              )}
              {snap.billing_address && (
                <div style={{ fontSize: '0.65625em', color: '#475569', marginTop: 1, lineHeight: 1.3 }}>
                  {snap.billing_address}
                </div>
              )}
              {snap.gstin && (
                <div style={{ fontSize: '0.65625em', color: '#475569', marginTop: 1 }}>
                  GSTIN: <strong style={{ color: '#0f172a', fontFamily: 'monospace' }}>{snap.gstin}</strong>
                </div>
              )}
            </div>
          </td>

          {/* Payment Summary Box (Invoices only): Right aligned, hugs content dynamically */}
          {!isQuotation && (
            <td style={{ verticalAlign: 'top', padding: 0, textAlign: 'right' }}>
              <div style={{
                display: 'inline-block',
                padding: isA5 ? '4px 8px' : '6px 12px',
                border: '1px solid #e2e8f0',
                borderRadius: 6,
                background: '#f8fafc',
                textAlign: 'left',
                minWidth: isA5 ? 130 : 160,
                maxWidth: '44%',
                boxSizing: 'border-box'
              }}>
                <div style={{ fontSize: '0.59375em', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 3 }}>
                  Payment Information
                </div>
                {isPartial ? (
                  <div style={{ display: 'grid', gridTemplateColumns: 'auto auto', gap: isA5 ? '2px 12px' : '3px 18px', fontSize: '0.65625em', marginTop: 2 }}>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.59375em' }}>Mode</span>
                      <strong style={{ color: '#0f172a', whiteSpace: 'nowrap' }}>
                        {doc.payment_mode === 'CREDIT' ? `CREDIT (${doc.partial_payment_mode || 'Cash'})` : (doc.payment_mode || 'CASH')}
                      </strong>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.59375em' }}>Status</span>
                      <span style={{ display: 'inline-block', fontSize: '0.59375em', fontWeight: 700, padding: '1px 5px', borderRadius: 3, background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a', whiteSpace: 'nowrap' }}>
                        PARTIAL
                      </span>
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.59375em' }}>Amount Paid</span>
                      <strong style={{ color: '#15803d', whiteSpace: 'nowrap' }}>{formatINR(doc.paid_amount || 0)}</strong>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.59375em' }}>Balance Due</span>
                      <strong style={{ color: '#dc2626', whiteSpace: 'nowrap' }}>{formatINR(balanceDue)}</strong>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: isA5 ? 14 : 24, marginTop: 2 }}>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.59375em' }}>Mode</span>
                      <strong style={{ fontSize: '0.75em', color: '#0f172a', whiteSpace: 'nowrap' }}>{doc.payment_mode || 'CASH'}</strong>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.59375em' }}>Status</span>
                      <span style={{
                        display: 'inline-block',
                        fontSize: '0.625em',
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: 3,
                        backgroundColor: isPaid ? '#f0fdf4' : '#fffbeb',
                        color: isPaid ? '#15803d' : '#b45309',
                        border: `1px solid ${isPaid ? '#bbf7d0' : '#fde68a'}`,
                        whiteSpace: 'nowrap',
                      }}>
                        {doc.payment_status}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </td>
          )}
        </tr>
      </tbody>
    </table>
  )
}
