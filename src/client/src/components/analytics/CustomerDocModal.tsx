import { FileCheck, Printer } from 'lucide-react'
import InvoicePreviewModal from '../print/InvoicePreviewModal'
import { WhatsAppIcon } from '../../utils/whatsappHelper'

interface CustomerDocModalProps {
  viewDoc: any
  profile: any
  viewModalPdfRef: any
  handleWhatsAppShare: (doc: any) => void
  handleConvert: (doc: any) => void
  onClose: () => void
}

// View Document Modal (Exact A4 Preview Parity)
export default function CustomerDocModal({ viewDoc, profile, viewModalPdfRef, handleWhatsAppShare, handleConvert, onClose }: CustomerDocModalProps) {
  return (
    <InvoicePreviewModal
      doc={viewDoc}
      profile={profile}
      title={viewDoc.doc_number}
      titleBadge={
        <span className="text-[10px] text-gray-500">({viewDoc.doc_type})</span>
      }
      actions={
        <>
          <button
            onClick={() => handleWhatsAppShare(viewDoc)}
            className="btn-primary text-xs py-1.5 bg-emerald-600 hover:bg-emerald-500 border-0 flex items-center gap-1.5 shadow-sm shadow-emerald-900/40"
            title="Share via WhatsApp"
          >
            <WhatsAppIcon size={13} className="text-white" /> WhatsApp
          </button>
          {viewDoc.doc_type === 'QUOTATION' && viewDoc.payment_status !== 'CANCELLED' && (
            <button
              onClick={() => handleConvert(viewDoc)}
              className="btn-primary text-xs py-1.5 bg-emerald-600 hover:bg-emerald-500 border-0 flex items-center gap-1.5"
            >
              <FileCheck size={13} /> Convert
            </button>
          )}
          <button
            onClick={() => window.print()}
            className="btn-primary text-xs py-1.5 flex items-center gap-1.5"
          >
            <Printer size={13} /> Print
          </button>
        </>
      }
      onClose={() => onClose()}
      templateRef={viewModalPdfRef}
    />
  )
}
