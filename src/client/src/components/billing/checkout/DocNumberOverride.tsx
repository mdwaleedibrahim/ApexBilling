/** Back-dated invoice number override (INVOICE only) */
export default function DocNumberOverride({ suggestedDocNumber, docNumberCheckLoading, docNumberExists, customDocNumber, setCustomDocNumber }: {
  suggestedDocNumber: string | null
  docNumberCheckLoading: boolean
  docNumberExists: boolean
  customDocNumber: string | null
  setCustomDocNumber: (v: string | null) => void
}) {
  return (
    <>
        <div className="p-3 bg-amber-500/8 border border-amber-500/25 rounded-xl space-y-2">
          <div className="flex items-center justify-between">
            <label className="label !mb-0 text-amber-300 font-semibold text-xs flex items-center gap-1.5">
              Invoice number
            </label>
            {docNumberCheckLoading && (
              <span className="text-[11px] text-gray-500 animate-pulse">Fetching…</span>
            )}
            {suggestedDocNumber && !docNumberCheckLoading && (
              <span className="text-[11px] text-gray-400">
                Next: <span className="font-mono text-brand-300">{suggestedDocNumber}</span>
              </span>
            )}
          </div>
          <input
            type="text"
            className={`input font-mono text-sm tracking-wide transition-colors ${
              docNumberExists ? 'border-red-500/60 bg-red-500/5 text-red-300 ring-1 ring-red-500/30' : ''
            }`}
            placeholder={suggestedDocNumber || 'e.g. INV-2026-0042'}
            value={customDocNumber ?? suggestedDocNumber ?? ''}
            onChange={e => setCustomDocNumber(e.target.value)}
          />
          {docNumberExists ? (
            <p className="text-[11px] text-red-400 px-0.5 flex items-center gap-1 font-medium">
              This number is already used. Pick a different one.
            </p>
          ) : (
            <p className="text-[11px] text-gray-500 px-0.5">
              Edit to use a custom invoice number. If it already exists, you'll be notified.
            </p>
          )}
        </div>
    </>
  )
}
