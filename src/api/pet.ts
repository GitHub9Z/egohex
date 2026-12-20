import { api } from '@/api/http'
import type { PetPayment, PetWallet, PixelPetState } from '@/lib/pixelPet'

type PetResponse = { pet: PixelPetState; influence: number; wallet: PetWallet }

export async function fetchPetRemote(userId: string) {
  const result = await api<Omit<PetResponse, 'pet'> & { pet: PixelPetState | null; userId: string }>('/api/pet')
  if (result.userId !== userId) throw new Error('Account changed')
  return result
}

export function savePetRemote(pet: PixelPetState, userId: string, payment?: PetPayment) {
  return api<PetResponse>('/api/pet', {
    method: payment ? 'POST' : 'PUT',
    body: { pet, userId, ...payment },
  })
}
