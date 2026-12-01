import { X } from 'lucide-react'
import { useBillingStore } from '../../../store/useBillingStore'
import { useDialogStore } from '../../../store/useDialogStore'

/** Requirement 5: Cancel button beside editing Invoice */
export default function EditingBanner() {
  const store = useBillingStore()
  const { editingDocNumber } = store
  return (
    <>
      {editingDocNumber && (
        <div className="flex items-center justify-between px-3 py-2 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-400">
          <span className="font-medium">✏️ Editing {editingDocNumber} (Rev {store.revisionNumber + 1})</span>
          <button
            type="button"
            onClick={async () => {
              const ok = await useDialogStore.getState().show('Discard changes and cancel editing?', true, 'Discard Changes')
              if (ok) {
                store.clearCart()
              }
            }}
            className="flex items-center gap-1 text-[11px] font-semibold text-amber-300 hover:text-white bg-amber-500/20 hover:bg-red-500/40 px-2 py-0.5 rounded-lg transition-colors border border-amber-500/30 hover:border-red-500/50"
            title="Discard changes and exit edit mode"
          >
            <X size={13} /> Cancel Edit
          </button>
        </div>
      )}
    </>
  )
}
