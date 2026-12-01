import { QRCodeSVG } from 'qrcode.react'

export default function RemittanceBlock({ seller, showQr, upiLink, qrMode, balanceDue, isA5, accentColor }: {
  seller: any
  showQr: any
  upiLink: string | null
  qrMode: 'default' | 'balance'
  balanceDue: number
  isA5: boolean
  accentColor: string
}) {
  if (!Boolean(seller.bank_name || showQr)) return null
  return (
          <div style={{ padding: isA5 ? '5px 8px' : '8px 10px', border: '1px solid #e2e8f0', borderRadius: 6, background: '#ffffff' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: isA5 ? 6 : 10 }}>
              {seller.bank_name && (
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '0.59375em', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 3 }}>
                    Bank Account Details
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '2px 8px', fontSize: '0.625em', color: '#334155' }}>
                    <span style={{ color: '#94a3b8' }}>Bank:</span>
                    <strong style={{ color: '#0f172a' }}>{seller.bank_name}</strong>
                    <span style={{ color: '#94a3b8' }}>A/c:</span>
                    <strong style={{ fontFamily: 'monospace', color: '#0f172a' }}>{seller.bank_account_no}</strong>
                    <span style={{ color: '#94a3b8' }}>IFSC:</span>
                    <strong style={{ fontFamily: 'monospace', color: '#0f172a' }}>{seller.bank_ifsc}</strong>
                    {seller.bank_branch && (
                      <>
                        <span style={{ color: '#94a3b8' }}>Branch:</span>
                        <span style={{ color: '#334155' }}>{seller.bank_branch}</span>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Inline Compact QR */}
              {showQr && (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', paddingLeft: seller.bank_name ? 10 : 0, borderLeft: seller.bank_name ? '1px dashed #e2e8f0' : 'none', flexShrink: 0 }}>
                  <span style={{ fontSize: '0.5625em', fontWeight: 700, color: accentColor, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 2 }}>
                    {qrMode === 'balance' && balanceDue > 0 ? 'Scan for balance' : 'Scan to pay'}
                  </span>
                  <div style={{ padding: 3, background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 4, display: 'inline-block' }}>
                    <QRCodeSVG value={upiLink!} size={isA5 ? 54 : 68} />
                  </div>
                  <span style={{ fontSize: '0.5em', color: '#94a3b8', marginTop: 2 }}>UPI · GPay · PhonePe</span>
                </div>
              )}
            </div>
          </div>
  )
}
