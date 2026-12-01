export function cleanPhoneForWhatsApp(phone: string | null | undefined): string {
  if (!phone) return ''
  let digits = phone.replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)          // 0091… → 91…
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1) // 098765… → 98765…
  if (digits.length === 10) return '91' + digits                  // Indian mobile without country code
  // Anything else must already carry a country code (E.164 allows up to 15 digits)
  return digits.length >= 11 && digits.length <= 15 ? digits : ''
}
