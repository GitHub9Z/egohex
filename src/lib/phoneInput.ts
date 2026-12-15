/** 接受通讯录粘贴的区号、空格和连字符，保留超长号码以便提示用户纠正。 */
export function mobileDigits(value: string): string {
  const digits = value.normalize('NFKC').replace(/\D/g, '')
  return digits.replace(/^(?:00)?86(?=1\d{10}$)/, '')
}

export function isMainlandMobile(digits: string): boolean {
  return /^1[3-9]\d{9}$/.test(digits)
}

export function formatMobile(digits: string): string {
  return digits.replace(/^(\d{3})(\d{4})(\d{4})$/, '$1 $2 $3')
}

export function smsDigits(value: string): string {
  return value.normalize('NFKC').replace(/\D/g, '').slice(0, 6)
}

/** 点已填的格子可替换该位，点空格则从末尾继续输入。 */
export function smsDigitIndex(offset: number, width: number, length: number): number {
  const index = width > 0 ? Math.floor((offset / width) * 6) : length
  return Math.max(0, Math.min(index, length, 5))
}
