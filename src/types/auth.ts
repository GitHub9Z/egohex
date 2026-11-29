export type UserProfile = {
  id: string
  phoneMasked: string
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

export type PhoneAuthResult = VerifySmsResult