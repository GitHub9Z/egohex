import { mongoEnabled } from '@server/db/mongo'
import * as file from './store-file'
import * as mongo from './store-mongo'

const impl = () => (mongoEnabled() ? mongo : file)

export const findUserByPhone = (phone: string) => impl().findUserByPhone(phone)
export const findUserById = (id: string) => impl().findUserById(id)
export const upsertUserByPhone = (phone: string, displayName?: string) =>
  impl().upsertUserByPhone(phone, displayName)
export const createSession = (userId: string) => impl().createSession(userId)
export const getUserByToken = (token: string) => impl().getUserByToken(token)
export const revokeToken = (token: string) => impl().revokeToken(token)