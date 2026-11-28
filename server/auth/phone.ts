const CN_MOBILE = /^1[3-9]\d{9}$/

export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '')
  if (digits.length === 11 && CN_MOBILE.test(digits)) return digits
  if (digits.length === 13 && digits.startsWith('86')) {
    const local = digits.slice(2)
    return CN_MOBILE.test(local) ? local : null
  }
  return null
}

export function maskPhone(phone: string): string {
  if (phone.length !== 11) return phone
  return `${phone.slice(0, 3)}****${phone.slice(7)}`
}