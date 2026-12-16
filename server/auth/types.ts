export type AccountUser = {
  id: string
  phone: string
  phoneMasked: string
  email?: string
  emailMasked?: string
  displayName: string
  createdAt: string
  deactivatedAt?: string
}

export type AccountRecord = AccountUser & {
  /** 仅服务端存储，不下发 */
  phoneE164?: string
  passwordHash?: string
}

export type SessionRecord = {
  token: string
  userId: string
  createdAt: string
  expiresAt: string
}

export type AccountStoreFile = {
  users: AccountRecord[]
  sessions: SessionRecord[]
}

export type PublicUser = Omit<AccountUser, 'phone'> & {
  phone: string
}