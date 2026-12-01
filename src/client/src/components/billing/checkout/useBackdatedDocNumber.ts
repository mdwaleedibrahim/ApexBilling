import { useState, useEffect, useRef, useCallback } from 'react'
import { api } from '../../../utils/api'

/** Back-date invoice number state (INVOICE only): suggestion fetch + debounced duplicate check. */
export function useBackdatedDocNumber({ docDate, docType, editingDocId, customDocNumber, setCustomDocNumber }: {
  docDate: string
  docType: string
  editingDocId: any
  customDocNumber: string | null
  setCustomDocNumber: (v: string | null) => void
}) {
  const todayStr = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` })()
  const isBackDated = !editingDocId && docDate < todayStr
  const canCustomizeDocNumber = isBackDated && docType === 'INVOICE'
  const [suggestedDocNumber, setSuggestedDocNumber] = useState<string | null>(null)
  const [docNumberCheckLoading, setDocNumberCheckLoading] = useState(false)
  const [docNumberExists, setDocNumberExists] = useState(false)

  // Use a ref to avoid re-triggering fetch when user types in the number field
  const customDocNumberRef = useRef(customDocNumber)
  customDocNumberRef.current = customDocNumber

  // Fetch suggested invoice number when back-dating invoice and not editing
  const fetchSuggestedNumber = useCallback(async () => {
    if (!canCustomizeDocNumber) { setSuggestedDocNumber(null); return }
    setDocNumberCheckLoading(true)
    try {
      const res = await api.documents.nextNumber('INVOICE')
      setSuggestedDocNumber(res.suggested)
      // Only pre-fill customDocNumber if user hasn't typed anything
      if (!customDocNumberRef.current) {
        setCustomDocNumber(res.suggested)
        setDocNumberExists(false)
      }
    } catch { /* ignore */ }
    finally { setDocNumberCheckLoading(false) }
  }, [canCustomizeDocNumber, setCustomDocNumber])

  useEffect(() => {
    if (canCustomizeDocNumber) {
      fetchSuggestedNumber()
    } else {
      setSuggestedDocNumber(null)
      setCustomDocNumber(null)
      setDocNumberExists(false)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canCustomizeDocNumber, docDate, docType])

  // Real-time debounced validation: check if typed invoice number already exists
  useEffect(() => {
    if (!canCustomizeDocNumber || !customDocNumber || !customDocNumber.trim()) {
      setDocNumberExists(false)
      return
    }
    const trimmed = customDocNumber.trim()
    const timer = setTimeout(async () => {
      try {
        const res = await api.documents.nextNumber('INVOICE', trimmed)
        setDocNumberExists(res.exists)
      } catch { /* ignore */ }
    }, 600)
    return () => clearTimeout(timer)
  }, [customDocNumber, canCustomizeDocNumber])

  return {
    todayStr, isBackDated, canCustomizeDocNumber,
    suggestedDocNumber, setSuggestedDocNumber,
    docNumberCheckLoading, docNumberExists,
  }
}
