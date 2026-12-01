/** Date & Time (+ back-dating hints) */
export default function DateTimeSection({ docDate, docTime, todayStr, isBackDated, canCustomizeDocNumber, onDateChange, onTimeChange }: {
  docDate: string
  docTime: string
  todayStr: string
  isBackDated: boolean
  canCustomizeDocNumber: boolean
  onDateChange: (value: string) => void
  onTimeChange: (value: string) => void
}) {
  return (
    <>
      {/* Date & Time */}
      <div>
        <label className="label">Date and time</label>
        <div className="flex gap-2">
          <input
            type="date"
            className="input flex-1"
            value={docDate}
            max={todayStr}
            onChange={e => {
              onDateChange(e.target.value)
            }}
          />
          <input
            type="time"
            className="input !w-36"
            value={docTime}
            onChange={e => onTimeChange(e.target.value)}
          />
        </div>
        {docDate === todayStr && (
          <p className="text-[11px] text-gray-500 mt-1 px-0.5">
            Using the current time. Change the date or time to back-date.
          </p>
        )}
        {isBackDated && (
          <p className="text-[11px] text-amber-400/80 mt-1 px-0.5 flex items-center gap-1">
            {canCustomizeDocNumber
              ? 'Back-dated. Check the invoice number below.'
              : 'Back-dated quotation'}
          </p>
        )}
      </div>
    </>
  )
}
