export function TermsCard({ termsList, isA5 }: { termsList: string[]; isA5: boolean }) {
  if (!(termsList.length > 0)) return null
  return (
          <div style={{ padding: isA5 ? '4px 8px' : '6px 10px', borderRadius: 6, background: '#f8fafc', border: '1px solid #e2e8f0', fontSize: isA5 ? '0.56em' : '0.59375em', color: '#475569' }}>
            <div style={{ fontWeight: 700, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 2, fontSize: '0.5625em' }}>
              Terms & Conditions
            </div>
            <ol style={{ margin: 0, paddingLeft: 14, lineHeight: 1.35 }}>
              {termsList.map((term: string, idx: number) => (
                <li key={idx} style={{ marginBottom: 1 }}>{term}</li>
              ))}
            </ol>
          </div>
  )
}

export function NotesCard({ doc, isA5 }: { doc: any; isA5: boolean }) {
  if (!doc.notes) return null
  return (
          <div style={{ padding: isA5 ? '4px 6px' : '5px 8px', borderRadius: 6, background: '#f8fafc', border: '1px solid #e2e8f0', fontSize: '0.625em', color: '#475569' }}>
            <strong style={{ color: '#334155' }}>Note:</strong> {doc.notes}
          </div>
  )
}
