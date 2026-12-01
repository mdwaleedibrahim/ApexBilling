/** Preview Button */
export default function PreviewButton({ itemCount, docType, onPreview }: {
  itemCount: number
  docType: string
  onPreview?: () => void
}) {
  return (
    <button
      type="button"
      onClick={onPreview}
      disabled={itemCount === 0}
      className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold border transition-all ${itemCount === 0
          ? 'border-white/10 text-gray-600 bg-white/5 cursor-not-allowed opacity-50'
          : 'border-brand-500/40 text-brand-300 bg-brand-500/10 hover:bg-brand-500/20 hover:border-brand-400 hover:text-brand-200 shadow-sm shadow-brand-500/10'
        }`}
      title={itemCount === 0 ? 'Add items to preview' : `Preview ${docType === 'QUOTATION' ? 'Quotation' : 'Invoice'}`}
    >
      <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
      Preview {docType === 'QUOTATION' ? 'Quotation' : 'Invoice'}
    </button>
  )
}
