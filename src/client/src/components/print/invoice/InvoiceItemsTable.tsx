import { Fragment } from 'react'
import { formatINR } from '../../../utils/upiHelper'

export default function InvoiceItemsTable({ items, profile, seller, isA5, hideTax, hidePrice, hideDiscount, pctDiscountRate, displayedDiscountPct }: {
  items: any[]
  profile?: any
  seller: any
  isA5: boolean
  hideTax: boolean
  hidePrice: boolean
  hideDiscount: boolean
  pctDiscountRate: number
  displayedDiscountPct: number
}) {
  const showHsn = (() => {
    if (profile?.show_hsn_column !== undefined) {
      return profile.show_hsn_column !== 0 && profile.show_hsn_column !== false
    }
    if (seller?.show_hsn_column !== undefined) {
      return seller.show_hsn_column !== 0 && seller.show_hsn_column !== false
    }
    return true
  })()

  const shouldSpanFullLine = (name: string) => {
    if (!name) return false
    const maxChars = (hideTax ? (hidePrice ? 120 : 105) : 75) + (hideDiscount ? 15 : 0)
    const newlineCount = (name.match(/\n/g) || []).length
    return name.trim().length > maxChars || newlineCount >= 3
  }

  const tableColumns = hideTax
    ? (hidePrice
      ? [
        { id: 'num', label: '#', align: 'center' },
        { id: 'sku', label: 'SKU', align: 'left' },
        { id: 'desc', label: 'Item Description', align: 'left' },
        ...(showHsn ? [{ id: 'hsn', label: 'HSN', align: 'left' }] : []),
        { id: 'qty', label: 'Qty', align: 'center' },
        { id: 'unit', label: 'Unit', align: 'center' },
        ...(!hideDiscount ? [{ id: 'discount', label: 'Disc', align: 'center' }] : []),
        { id: 'total', label: 'Total', align: 'right' },
      ]
      : [
        { id: 'num', label: '#', align: 'center' },
        { id: 'sku', label: 'SKU', align: 'left' },
        { id: 'desc', label: 'Item Description', align: 'left' },
        ...(showHsn ? [{ id: 'hsn', label: 'HSN', align: 'left' }] : []),
        { id: 'qty', label: 'Qty', align: 'center' },
        { id: 'unit', label: 'Unit', align: 'center' },
        ...(!hideDiscount ? [{ id: 'discount', label: 'Disc', align: 'center' }] : []),
        { id: 'price', label: 'Price', align: 'right' },
        { id: 'total', label: 'Total', align: 'right' },
      ])
    : [
      { id: 'num', label: '#', align: 'center' },
      { id: 'sku', label: 'SKU', align: 'left' },
      { id: 'desc', label: 'Item Description', align: 'left' },
      ...(showHsn ? [{ id: 'hsn', label: 'HSN', align: 'left' }] : []),
      { id: 'qty', label: 'Qty', align: 'center' },
      { id: 'unit', label: 'Unit', align: 'center' },
      ...(!hideDiscount ? [{ id: 'discount', label: 'Disc', align: 'center' }] : []),
      { id: 'price', label: 'Price', align: 'right' },
      { id: 'taxable', label: 'Taxable', align: 'right' },
      { id: 'cgst', label: 'CGST', align: 'right' },
      { id: 'sgst', label: 'SGST', align: 'right' },
      { id: 'total', label: 'Total', align: 'right' },
    ]

  const totalCols = tableColumns.length

  return (
    <div className="items-table-wrapper" style={{ borderRadius: 6, border: '1px solid #cbd5e1', marginBottom: isA5 ? 8 : 12, width: '100%', boxSizing: 'border-box', overflow: 'hidden' }}>
      <table className="items-table" style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'auto' }}>
        <thead>
          <tr style={{ background: '#f8fafc', borderBottom: '1.5px solid #cbd5e1' }}>
            {tableColumns.map((col) => (
              <th
                key={col.id}
                style={{
                  width: col.id === 'desc' ? '100%' : 'auto',
                  padding: isA5 ? '4px 5px' : '6px 7px',
                  fontSize: isA5 ? '0.56em' : '0.6em',
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  color: '#334155',
                  textAlign: col.align as any,
                  whiteSpace: 'nowrap',
                  boxSizing: 'border-box'
                }}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((item: any, i: number) => {
            const isLarge = shouldSpanFullLine(item.product_name)
            const rowBg = i % 2 === 0 ? '#ffffff' : '#fcfcfd'

            if (isLarge) {
              return (
                <Fragment key={i}>
                  {/* Full-width line for large item name */}
                  <tr style={{ background: rowBg, borderTop: i > 0 ? '1px solid #f1f5f9' : 'none', breakInside: 'avoid' }}>
                    <td
                      colSpan={totalCols}
                      style={{
                        padding: '5px 8px 2px 8px',
                        fontSize: '0.6875em',
                        fontWeight: 600,
                        color: '#0f172a',
                        lineHeight: 1.35,
                        wordBreak: 'break-word',
                        overflowWrap: 'anywhere',
                        whiteSpace: 'normal',
                      }}
                    >
                      <span style={{ fontWeight: 700, color: '#64748b', marginRight: 5, fontSize: '0.625em' }}>#{i + 1}</span>
                      <span style={{ wordBreak: 'break-word', overflowWrap: 'anywhere', whiteSpace: 'normal' }}>{item.product_name}</span>
                      {(parseFloat(item.mrp) || 0) > 0 && (
                        <div style={{ fontSize: '0.5625em', color: '#64748b', fontWeight: 500, marginTop: 1, whiteSpace: 'nowrap' }}>
                          MRP {formatINR(item.mrp)}
                        </div>
                      )}
                    </td>
                  </tr>
                  {(() => {
                    const origPrice = parseFloat(item.unit_price) || 0
                    const displayedPrice = origPrice * (1 - pctDiscountRate)
                    const qty = parseFloat(item.quantity) || 1
                    const lineTotal = qty * displayedPrice
                    const gstRate = parseFloat(item.gst_rate) || 0
                    const gstFactor = 1 + gstRate / 100
                    const lineTaxable = gstFactor > 0 ? (lineTotal / gstFactor) : lineTotal
                    const totalGst = lineTotal - lineTaxable
                    const lineCgstRate = parseFloat(item.cgst_rate) || (gstRate / 2)
                    const lineSgstRate = parseFloat(item.sgst_rate) || (gstRate / 2)
                    const lineCgstAmount = totalGst / 2
                    const lineSgstAmount = totalGst - lineCgstAmount
                    const mrp = parseFloat(item.mrp) || 0

                    return (
                      <tr style={{ background: rowBg, borderBottom: '1px solid #f1f5f9', breakInside: 'avoid' }}>
                        <td style={{ padding: '2px 4px 5px 4px', textAlign: 'center', fontSize: '0.5625em', color: '#94a3b8', whiteSpace: 'nowrap' }}>↳</td>
                        <td style={{ padding: '2px 7px 5px 7px', fontSize: '0.625em', fontFamily: 'monospace', color: '#334155', fontWeight: 600, whiteSpace: 'nowrap' }}>
                          {item.sku || '—'}
                        </td>
                        <td style={{ padding: '2px 8px 5px 8px' }}></td>
                        {showHsn && (
                          <td style={{ padding: '2px 7px 5px 7px', fontSize: '0.59375em', color: '#475569', whiteSpace: 'nowrap' }}>
                            {item.hsn_sac || '—'}
                          </td>
                        )}
                        <td style={{ padding: '2px 6px 5px 6px', textAlign: 'center', fontSize: '0.65625em', fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                          {item.quantity}
                        </td>
                        <td style={{ padding: '2px 6px 5px 6px', textAlign: 'center', fontSize: '0.59375em', color: '#64748b', whiteSpace: 'nowrap' }}>
                          {item.unit || 'PCS'}
                        </td>
                        {!hideDiscount && (
                          <td style={{ padding: '2px 6px 5px 6px', textAlign: 'center', fontSize: '0.65625em', whiteSpace: 'nowrap' }}>
                            {mrp > displayedPrice && mrp > 0 ? (
                              <span style={{ color: '#dc2626', fontWeight: 700, fontSize: '0.625em' }}>
                                {Math.round(((mrp - displayedPrice) / mrp) * 100)}%
                              </span>
                            ) : displayedDiscountPct > 0 ? (
                              <span style={{ color: '#dc2626', fontWeight: 700, fontSize: '0.625em' }}>{displayedDiscountPct}%</span>
                            ) : (
                              <span style={{ color: '#94a3b8' }}>—</span>
                            )}
                          </td>
                        )}
                        {!hidePrice && (
                          <td style={{ padding: '2px 7px 5px 7px', textAlign: 'right', fontSize: '0.65625em', color: '#334155', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                            {formatINR(displayedPrice)}
                          </td>
                        )}
                        {!hideTax && (
                          <td style={{ padding: '2px 7px 5px 7px', textAlign: 'right', fontSize: '0.65625em', color: '#334155', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                            {formatINR(lineTaxable)}
                          </td>
                        )}
                        {!hideTax && (
                          <td style={{ padding: '2px 7px 5px 7px', textAlign: 'right', fontSize: '0.59375em', color: '#64748b', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                            <span>{lineCgstRate}%</span>
                            <span style={{ display: 'block', color: '#334155', fontWeight: 500, fontSize: '0.9em', whiteSpace: 'nowrap' }}>{formatINR(lineCgstAmount)}</span>
                          </td>
                        )}
                        {!hideTax && (
                          <td style={{ padding: '2px 7px 5px 7px', textAlign: 'right', fontSize: '0.59375em', color: '#64748b', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                            <span>{lineSgstRate}%</span>
                            <span style={{ display: 'block', color: '#334155', fontWeight: 500, fontSize: '0.9em', whiteSpace: 'nowrap' }}>{formatINR(lineSgstAmount)}</span>
                          </td>
                        )}
                        <td style={{ padding: '2px 8px 5px 8px', textAlign: 'right', fontSize: '0.6875em', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                          {formatINR(lineTotal)}
                        </td>
                      </tr>
                    )
                  })()}
                </Fragment>
              )
            }

            // Standard single line for compact item names
            return (
              <tr key={i} style={{ borderBottom: '1px solid #f1f5f9', background: rowBg, breakInside: 'avoid' }}>
                <td style={{ padding: '5px 6px', textAlign: 'center', fontSize: '0.625em', color: '#64748b', whiteSpace: 'nowrap' }}>{i + 1}</td>
                <td style={{
                  padding: '5px 7px',
                  fontSize: '0.625em',
                  fontFamily: 'monospace',
                  color: '#334155',
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                }}>
                  {item.sku || '—'}
                </td>
                <td style={{
                  padding: '5px 8px',
                  fontSize: '0.6875em',
                  fontWeight: 600,
                  color: '#0f172a',
                  wordBreak: 'break-word',
                  overflowWrap: 'anywhere',
                  whiteSpace: 'normal',
                  lineHeight: 1.3,
                }}>
                  <div>{item.product_name}</div>
                  {(parseFloat(item.mrp) || 0) > 0 && (
                    <div style={{ fontSize: '0.5625em', color: '#64748b', fontWeight: 500, marginTop: 1, whiteSpace: 'nowrap' }}>
                      MRP {formatINR(item.mrp)}
                    </div>
                  )}
                </td>
                {showHsn && (
                  <td style={{ padding: '5px 7px', fontSize: '0.59375em', color: '#475569', whiteSpace: 'nowrap' }}>{item.hsn_sac || '—'}</td>
                )}
                <td style={{ padding: '5px 6px', textAlign: 'center', fontSize: '0.65625em', fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{item.quantity}</td>
                <td style={{ padding: '5px 6px', textAlign: 'center', fontSize: '0.59375em', color: '#64748b', whiteSpace: 'nowrap' }}>{item.unit || 'PCS'}</td>
                {(() => {
                  const origPrice = parseFloat(item.unit_price) || 0
                  const displayedPrice = origPrice * (1 - pctDiscountRate)
                  const qty = parseFloat(item.quantity) || 1
                  const lineTotal = qty * displayedPrice
                  const gstRate = parseFloat(item.gst_rate) || 0
                  const gstFactor = 1 + gstRate / 100
                  const lineTaxable = gstFactor > 0 ? (lineTotal / gstFactor) : lineTotal
                  const totalGst = lineTotal - lineTaxable
                  const lineCgstRate = parseFloat(item.cgst_rate) || (gstRate / 2)
                  const lineSgstRate = parseFloat(item.sgst_rate) || (gstRate / 2)
                  const lineCgstAmount = totalGst / 2
                  const lineSgstAmount = totalGst - lineCgstAmount
                  const mrp = parseFloat(item.mrp) || 0

                  return (
                    <>
                      {!hideDiscount && (
                        <td style={{ padding: '5px 6px', textAlign: 'center', fontSize: '0.65625em', whiteSpace: 'nowrap' }}>
                          {mrp > displayedPrice && mrp > 0 ? (
                            <span style={{ color: '#dc2626', fontWeight: 700, fontSize: '0.625em' }}>
                              {Math.round(((mrp - displayedPrice) / mrp) * 100)}%
                            </span>
                          ) : displayedDiscountPct > 0 ? (
                            <span style={{ color: '#dc2626', fontWeight: 700, fontSize: '0.625em' }}>{displayedDiscountPct}%</span>
                          ) : (
                            <span style={{ color: '#94a3b8' }}>—</span>
                          )}
                        </td>
                      )}
                      {!hidePrice && (
                        <td style={{ padding: '5px 7px', textAlign: 'right', fontSize: '0.65625em', color: '#334155', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                          {formatINR(displayedPrice)}
                        </td>
                      )}
                      {!hideTax && (
                        <td style={{ padding: '5px 7px', textAlign: 'right', fontSize: '0.65625em', color: '#334155', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                          {formatINR(lineTaxable)}
                        </td>
                      )}
                      {!hideTax && (
                        <td style={{ padding: '5px 7px', textAlign: 'right', fontSize: '0.59375em', color: '#64748b', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                          <span>{lineCgstRate}%</span>
                          <span style={{ display: 'block', color: '#334155', fontWeight: 500, fontSize: '0.9em', whiteSpace: 'nowrap' }}>{formatINR(lineCgstAmount)}</span>
                        </td>
                      )}
                      {!hideTax && (
                        <td style={{ padding: '5px 7px', textAlign: 'right', fontSize: '0.59375em', color: '#64748b', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                          <span>{lineSgstRate}%</span>
                          <span style={{ display: 'block', color: '#334155', fontWeight: 500, fontSize: '0.9em', whiteSpace: 'nowrap' }}>{formatINR(lineSgstAmount)}</span>
                        </td>
                      )}
                      <td style={{ padding: '5px 8px', textAlign: 'right', fontSize: '0.6875em', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                        {formatINR(lineTotal)}
                      </td>
                    </>
                  )
                })()}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
