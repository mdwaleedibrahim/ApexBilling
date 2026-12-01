import React, { useState } from 'react'
import { QRCodeSVG, QRCodeCanvas } from 'qrcode.react'
import { formatINR } from '../upiHelper'
import { useWhatsAppShareStore } from '../../store/useWhatsAppShareStore'
import {
  CheckCircle2,
  MessageSquare,
  Share2,
  Download,
  X,
  ExternalLink,
  Loader2,
  BellRing,
  Copy,
  Check,
  QrCode,
  FileText,
  Image as ImageIcon,
  Sparkles
} from 'lucide-react'
import { WhatsAppIcon } from './WhatsAppIcon'
import { openWhatsAppChat, openWhatsAppWeb, shareInvoiceAndQrAttachments, triggerBlobDownload } from './attachments'
import { commitPendingReminder, discardPendingReminder } from './reminder'

/**
 * Global 2-Step WhatsApp Share Modal Component
 * Supports both Standard Share and Creditor Payment Reminder with live UPI QR code preview
 */
export function WhatsAppShareModal() {
  const {
    isOpen,
    mode,
    doc,
    phone,
    textMsg,
    filename,
    qrFilename,
    pdfBlob,
    qrBlob,
    qrDataUrl,
    isGeneratingPdf,
    isGeneratingQr,
    step1Completed,
    step2Completed,
    isAutoSharingStep2,
    autoShareAttempted,
    autoShareSuccess,
    autoError,
    balanceDue = 0,
    upiLink,
    upiId,
    payeeName,
    reminderNumber,
    setStep1Completed,
    setStep2Completed,
    close: closeStore
  } = useWhatsAppShareStore()

  const [isSharingStep2, setIsSharingStep2] = useState(false)
  const [copiedUpi, setCopiedUpi] = useState(false)
  const [copiedMsg, setCopiedMsg] = useState(false)

  if (!isOpen || !doc) return null

  // Closing without sending must not use up a reminder number
  const close = () => { discardPendingReminder(); closeStore() }

  const customerName = doc.customer_name || 'Customer'
  const isReminder = mode === 'reminder'

  const handleStep1 = () => {
    openWhatsAppChat(phone, textMsg)
    setStep1Completed(true)
    if (isReminder) commitPendingReminder()
  }

  const handleStep1WebFallback = () => {
    openWhatsAppWeb(phone, textMsg)
    setStep1Completed(true)
    if (isReminder) commitPendingReminder()
  }

  const handleStep2 = async () => {
    if (!pdfBlob) return
    setIsSharingStep2(true)
    try {
      const success = await shareInvoiceAndQrAttachments({
        pdfBlob,
        qrBlob: isReminder ? qrBlob : null,
        pdfFilename: filename,
        qrFilename: isReminder ? qrFilename : undefined,
        title: isReminder
          ? (reminderNumber ? `Payment Reminder - ${reminderNumber} - ${doc.doc_number}` : `Reminder: Invoice ${doc.doc_number}`)
          : filename
      })
      if (success) {
        setStep2Completed(true)
        if (isReminder) commitPendingReminder()
      }
    } finally {
      setIsSharingStep2(false)
    }
  }

  const handleDownloadOnly = () => {
    if (!pdfBlob) return
    triggerBlobDownload(pdfBlob, filename)
  }

  const handleDownloadBoth = () => {
    if (pdfBlob) triggerBlobDownload(pdfBlob, filename)
    if (qrBlob && qrFilename) triggerBlobDownload(qrBlob, qrFilename)
  }

  const handleCopyUpiLink = async () => {
    if (!upiLink) return
    try {
      await navigator.clipboard.writeText(upiLink)
      setCopiedUpi(true)
      setTimeout(() => setCopiedUpi(false), 2000)
    } catch {}
  }

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(textMsg)
      setCopiedMsg(true)
      setTimeout(() => setCopiedMsg(false), 2000)
    } catch {}
  }

  const handleDownloadQrImage = () => {
    if (qrBlob && qrFilename) {
      triggerBlobDownload(qrBlob, qrFilename)
      return
    }
    const canvas = document.getElementById('reminder-qr-canvas') as HTMLCanvasElement
    if (!canvas) return
    const dataUrl = canvas.toDataURL('image/png')
    const a = document.createElement('a')
    a.href = dataUrl
    a.download = qrFilename || `${doc.doc_number}-Payment-QR.png`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in duration-150">
      <div className="bg-gray-900 border border-white/10 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between p-4 border-b border-white/10 bg-gray-950/60">
          <div className="flex items-center gap-2.5">
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
              isReminder ? 'bg-amber-500/20 text-amber-400' : 'bg-emerald-500/20 text-emerald-400'
            }`}>
              {isReminder ? <BellRing size={18} /> : <WhatsAppIcon size={18} />}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                {isReminder
                  ? (reminderNumber ? `Payment Reminder - ${reminderNumber} • WhatsApp` : 'Payment Reminder • WhatsApp')
                  : 'Send on WhatsApp'}
                <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  {doc.doc_number}
                </span>
                {isReminder && reminderNumber && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-mono font-bold border border-amber-500/30">
                    Reminder #{reminderNumber}
                  </span>
                )}
                {isReminder && balanceDue > 0 && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 font-mono font-bold border border-red-500/30">
                    Due: {formatINR(balanceDue)}
                  </span>
                )}
              </h3>
              <p className="text-xs text-gray-400">
                {customerName} • <span className="font-mono text-gray-300">{phone}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            className="p-1 text-gray-400 hover:text-white rounded-lg hover:bg-white/5 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Reminder UPI QR Code Section */}
          {isReminder && upiLink && (
            <div className="p-3.5 rounded-xl border border-amber-500/30 bg-gradient-to-br from-amber-950/30 to-amber-900/10 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <QrCode size={15} className="text-amber-400" />
                  <h4 className="text-xs font-semibold text-amber-300 uppercase tracking-wider">
                    UPI QR Scanner Image for Balance Due ({formatINR(balanceDue)})
                  </h4>
                </div>
                <span className="text-[10px] font-mono text-amber-400/80 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                  Scan & Pay
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-3.5 bg-gray-950/70 p-3 rounded-xl border border-white/5">
                {/* QR preview thumbnail */}
                <div className="p-1.5 bg-white rounded-xl shadow-md shrink-0 border border-slate-200 overflow-hidden flex flex-col items-center">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="UPI QR Scanner Card"
                      className="w-24 h-32 object-contain rounded-lg hover:scale-105 transition-transform"
                      title="Preview of Payment QR Scanner Card Image sent to creditor"
                    />
                  ) : (
                    <div className="p-1">
                      <QRCodeSVG value={upiLink} size={92} />
                    </div>
                  )}
                  {/* Hidden high-res canvas for image generation & fallback download */}
                  <div className="hidden">
                    <QRCodeCanvas id="reminder-qr-canvas" value={upiLink} size={400} includeMargin={true} />
                  </div>
                </div>

                <div className="flex-1 text-center sm:text-left space-y-1 min-w-0">
                  <p className="text-xs font-medium text-gray-300">
                    Outstanding Due:{' '}
                    <span className="text-red-400 font-mono text-sm font-bold">{formatINR(balanceDue)}</span>
                  </p>
                  {upiId && (
                    <p className="text-[11px] text-gray-400 font-mono truncate">
                      UPI ID: <span className="text-brand-300 font-semibold">{upiId}</span>
                    </p>
                  )}
                  {payeeName && (
                    <p className="text-[11px] text-gray-400 truncate">
                      Payee: <span className="text-gray-200">{payeeName}</span>
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={handleDownloadQrImage}
                      className="px-2.5 py-1 bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-300 rounded-lg text-xs font-medium flex items-center gap-1 transition-all"
                      title="Download full QR Scanner Card image"
                    >
                      <Download size={12} /> {qrBlob ? 'Save QR Image (PNG)' : 'Download QR'}
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyUpiLink}
                      className="px-2.5 py-1 bg-white/5 hover:bg-white/10 border border-white/10 text-gray-300 rounded-lg text-xs font-medium flex items-center gap-1 transition-all"
                      title="Copy UPI payment deep link"
                    >
                      {copiedUpi ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                      {copiedUpi ? 'Copied Link!' : 'Copy UPI Link'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Step 1: Direct Message */}
          <div className={`p-4 rounded-xl border transition-all ${step1Completed ? 'bg-emerald-950/20 border-emerald-500/30' : 'bg-white/5 border-white/10'}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 w-full">
                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold mt-0.5 shrink-0 ${step1Completed ? 'bg-emerald-500 text-white' : 'bg-gray-700 text-gray-300'}`}>
                  {step1Completed ? <CheckCircle2 size={16} /> : '1'}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-semibold text-gray-200">
                      {isReminder
                        ? (reminderNumber ? `Step 1: Direct Reminder Message (#${reminderNumber})` : 'Step 1: Direct Reminder Message')
                        : 'Step 1: Direct Message'}
                    </h4>
                    {step1Completed && (
                      <span className="text-[10px] font-medium text-emerald-400 uppercase tracking-wider bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 flex items-center gap-1">
                        <Sparkles size={10} /> Chat opened
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {isReminder
                      ? `Message: Payment Reminder - ${reminderNumber || 1} with balance due and UPI payment link.`
                      : 'Message: document number and store name.'}
                  </p>
                  <div className="mt-2 text-xs font-mono bg-gray-950/70 border border-white/5 p-2.5 rounded text-gray-300 whitespace-pre-line select-all max-h-36 overflow-y-auto">
                    {textMsg}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 mt-3 ml-10">
              <button
                type="button"
                onClick={handleStep1}
                className="px-3 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all"
              >
                <MessageSquare size={13} />
                {step1Completed ? 'Re-open Direct Chat' : 'Open Direct Chat'}
              </button>
              <button
                type="button"
                onClick={handleStep1WebFallback}
                className="px-2.5 py-1.5 text-gray-400 hover:text-gray-200 text-xs font-medium flex items-center gap-1 hover:underline"
                title="Open in WhatsApp Web browser tab"
              >
                <ExternalLink size={12} /> WhatsApp Web
              </button>
              <button
                type="button"
                onClick={handleCopyMessage}
                className="px-2.5 py-1.5 text-gray-400 hover:text-gray-200 text-xs font-medium flex items-center gap-1 hover:underline ml-auto"
                title="Copy reminder text"
              >
                {copiedMsg ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                {copiedMsg ? 'Copied' : 'Copy Text'}
              </button>
            </div>
          </div>

          {/* Step 2: Attachment Share (Automated with Invoice PDF & QR Scanner Image) */}
          <div className={`p-4 rounded-xl border transition-all ${step2Completed ? 'bg-emerald-950/20 border-emerald-500/30' : 'bg-brand-950/20 border-brand-500/30'}`}>
            <div className="flex items-start gap-3">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold mt-0.5 shrink-0 ${step2Completed ? 'bg-emerald-500 text-white' : 'bg-brand-600 text-white'}`}>
                {step2Completed ? <CheckCircle2 size={16} /> : '2'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-semibold text-gray-200">
                    {isReminder ? 'Step 2: Send Invoice & QR Code Scanner Image' : 'Step 2: Send PDF Attachment'}
                  </h4>
                  {step2Completed ? (
                    <span className="text-[10px] font-medium text-emerald-400 uppercase tracking-wider bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                      Sent
                    </span>
                  ) : (isGeneratingPdf || isGeneratingQr) ? (
                    <span className="text-[10px] font-medium text-amber-400 uppercase tracking-wider bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 flex items-center gap-1">
                      <Loader2 size={10} className="animate-spin" /> Preparing
                    </span>
                  ) : isAutoSharingStep2 ? (
                    <span className="text-[10px] font-medium text-brand-300 uppercase tracking-wider bg-brand-500/20 px-2 py-0.5 rounded border border-brand-500/30 flex items-center gap-1">
                      <Sparkles size={10} className="animate-pulse" /> Sending in WhatsApp...
                    </span>
                  ) : (
                    <span className="text-[10px] font-medium text-brand-300 uppercase tracking-wider bg-brand-500/10 px-2 py-0.5 rounded border border-brand-500/20">
                      Automated
                    </span>
                  )}
                </div>

                <p className="text-xs text-gray-300 mt-1 leading-relaxed">
                  {isReminder
                    ? 'The invoice PDF and the UPI QR image are sent to this chat automatically in WhatsApp Desktop. Leave WhatsApp in the foreground until it finishes.'
                    : `${filename} is sent to this chat automatically in WhatsApp Desktop. Leave WhatsApp in the foreground until it finishes.`}
                </p>

                {/* Attached Files Chips */}
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-950/80 border border-white/10 text-[11px] text-gray-300">
                    <FileText size={12} className="text-brand-400" />
                    <span className="font-mono text-gray-200">{filename}</span>
                    {pdfBlob && <span className="text-[10px] text-emerald-400 font-semibold">✓ Ready</span>}
                  </div>
                  {isReminder && (
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-950/80 border border-white/10 text-[11px] text-gray-300">
                      <ImageIcon size={12} className="text-amber-400" />
                      <span className="font-mono text-gray-200">{qrFilename}</span>
                      {qrBlob && <span className="text-[10px] text-emerald-400 font-semibold">✓ Ready</span>}
                    </div>
                  )}
                </div>

                {/* Result of the automatic send */}
                {autoError && (
                  <div role="alert" className={`mt-2.5 text-[11px] rounded-lg p-2 flex items-start gap-2 border ${
                    step2Completed
                      ? 'text-amber-200/90 bg-amber-500/10 border-amber-500/20'
                      : 'text-red-200 bg-red-500/10 border-red-500/30'
                  }`}>
                    <Sparkles size={13} className="shrink-0 mt-0.5" />
                    <span>
                      {autoError}
                      {!step2Completed && ' You can still send it by hand with the buttons below.'}
                    </span>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isGeneratingPdf || isGeneratingQr || !pdfBlob || isSharingStep2}
                    onClick={handleStep2}
                    className="px-4 py-2 bg-brand-600 hover:bg-brand-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-semibold flex items-center gap-2 shadow-lg shadow-brand-500/25 transition-all"
                  >
                    {isGeneratingPdf || isGeneratingQr ? (
                      <>
                        <Loader2 size={14} className="animate-spin text-brand-200" />
                        Generating Attachments...
                      </>
                    ) : isSharingStep2 || isAutoSharingStep2 ? (
                      <>
                        <Loader2 size={14} className="animate-spin text-white" />
                        Opening Share Menu…
                      </>
                    ) : (
                      <>
                        <Share2 size={14} />
                        {step2Completed
                          ? (isReminder ? 'Share Invoice & QR Again' : 'Share PDF Again')
                          : (isReminder ? 'Send by hand: Invoice & QR via share menu' : 'Send by hand: PDF via share menu')}
                      </>
                    )}
                  </button>

                  {isReminder && pdfBlob && qrBlob && (
                    <button
                      type="button"
                      onClick={handleDownloadBoth}
                      className="px-3 py-2 bg-white/5 hover:bg-white/10 border border-white/10 text-gray-300 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-all"
                      title="Download both Invoice PDF and QR Scanner Image"
                    >
                      <Download size={13} />
                      Save Both Files
                    </button>
                  )}

                  {pdfBlob && (
                    <button
                      type="button"
                      onClick={handleDownloadOnly}
                      className="px-3 py-2 bg-white/5 hover:bg-white/10 border border-white/10 text-gray-300 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-all"
                      title="Download Invoice PDF file"
                    >
                      <Download size={13} />
                      Save PDF
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-white/10 bg-gray-950/40 flex justify-between items-center">
          <p className="text-[11px] text-gray-400">
            {step1Completed && step2Completed
              ? 'Sent. You can close this window.'
              : isAutoSharingStep2
                ? 'Sending through WhatsApp Desktop. Please do not click or type until it finishes.'
                : autoError
                  ? 'Automatic sending did not finish. Use the manual buttons.'
                  : 'Preparing the files…'}
          </p>
          <button
            type="button"
            onClick={close}
            className="px-4 py-1.5 bg-white/10 hover:bg-white/15 text-gray-200 text-xs font-medium rounded-lg transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
