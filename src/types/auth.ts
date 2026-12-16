export type UserProfile = {
  id: string
  phoneMasked: string
  emailMasked?: string
  displayName: string
  createdAt: string
}

export type AuthSession = {
  token: string
  expiresAt: string
}

export type VerifySmsResult = {
  user: UserProfile
  token: string
  expiresAt: string
  isNewUser: boolean
}

export type PhoneAuthMode = 'login' | 'register'

export type AccountOption = { id: string; displayName: string; image?: string; unread?: number }

export type AccountSelectionResult = {
  requiresAccountSelection: true
  ticket: string
  accounts: AccountOption[]
}

export type PhoneAuthResult = VerifySmsResult
export type SmsVerifyResult = PhoneAuthResult | AccountSelectionResult