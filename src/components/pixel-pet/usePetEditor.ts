import { useEffect, useRef, useState } from 'react'
import { fetchPetRemote, savePetRemote } from '@/api/pet'
import { useToast } from '@/components/Toast'
import { starText } from '@/components/starText'
import { useLocale } from '@/context/LocaleContext'
import { track } from '@/lib/analytics'
import {
  DEFAULT_PIXEL_PET, getPetBreed, normalizePixelPet, petOrder, petQuote, petWallet, pixelPetStorageKey,
  type PetPayment, type PixelPetState,
} from '@/lib/pixelPet'
import type { MotionMode } from './petRig'

type Account = Awaited<ReturnType<typeof fetchPetRemote>>
function demoAccount(): Account {
  return { userId: '', pet: null, influence: 0, wallet: petWallet(5, []) }
}

function initialLook(userId?: string) {
  if (!userId) return DEFAULT_PIXEL_PET
  try {
    const local = normalizePixelPet(JSON.parse(window.localStorage.getItem(pixelPetStorageKey(userId)) ?? 'null'))
    // Only suggest a starting look. The server alone grants the free adoption.
    if (!petQuote(local, []).total) return local
  } catch { /* Private browsing may disable storage. */ }
  return DEFAULT_PIXEL_PET
}

// Both previews use exactly the same catalog, pricing and checkout as the
// account page. They keep a separate, ephemeral wallet and never call the API.
export function usePetEditor(userId?: string) {
  const { m: { pixelPet: copy } } = useLocale()
  const { toast } = useToast()
  const [account, setAccount] = useState<Account | null>(() => userId ? null : demoAccount())
  const [draft, setDraft] = useState<PixelPetState>()
  const [motion, setMotion] = useState<MotionMode>('auto')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [reload, setReload] = useState(0)
  const version = useRef(0)
  const saving = useRef(false)

  useEffect(() => {
    if (!userId) return
    let active = true
    const refresh = async (initial: boolean) => {
      if (saving.current) return
      const current = ++version.current
      try {
        const result = await fetchPetRemote(userId)
        if (!active || current !== version.current) return
        setAccount(result)
        if (initial && !result.pet) setDraft(initialLook(userId))
        else setDraft(look => look && petOrder(look, result.wallet).payment ? look : undefined)
        setError(false)
      } catch {
        if (active && initial && current === version.current) setError(true)
      }
    }
    void refresh(true)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh(false)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      version.current = 0
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [userId, reload])

  const look = draft ?? account?.pet ?? DEFAULT_PIXEL_PET
  const persist = async (next: PixelPetState, payment?: PetPayment) => {
    if (!account || saving.current) return
    const { wallet } = account
    const order = petOrder(next, wallet)
    if (payment?.expectedPrice !== order.payment?.expectedPrice || payment?.adoptionPrice !== order.adoptionPrice) {
      toast(copy.failed)
      return
    }
    if (order.total > wallet.available) { toast(starText(copy.short(order.total - wallet.available))); return }
    if (!userId) {
      setAccount({ ...account, pet: next, wallet: {
        earned: wallet.earned, spent: wallet.spent + order.total, available: wallet.available - order.total,
        owned: [...wallet.owned, ...order.items.map(item => item.id)],
        breeds: order.adoptionPrice === undefined ? wallet.breeds : [...wallet.breeds, next.breed],
      } })
      setDraft(undefined)
      if (payment) toast(starText(copy.demoDone))
      return true
    }
    saving.current = true
    setBusy(true)
    const current = ++version.current
    const breed = getPetBreed(next.breed)
    const success = order.adoptionPrice === undefined ? copy.bought : copy.adoptionDone(copy.breedName(breed.nameZh, breed.nameEn))
    try {
      const result = await savePetRemote(next, userId, payment)
      if (current !== version.current) return
      setAccount({ ...result, userId })
      setDraft(undefined)
      if (payment) toast(success)
      try {
        window.localStorage.setItem(pixelPetStorageKey(userId), JSON.stringify(result.pet))
      } catch { /* Server save succeeded. */ }
      track('pet.customize', {
        species: next.species, breed: next.breed, outfit: next.outfit, accessory: next.accessory,
      })
      return true
    } catch {
      // Retry reads only. A lost response can mean the order already settled.
      const result = await fetchPetRemote(userId).catch(() => null)
      if (current !== version.current) return
      if (result) {
        setAccount(result)
        const updated = petOrder(next, result.wallet)
        if (!updated.payment) {
          setDraft(undefined)
          toast(payment ? success : copy.failed)
          return !!payment
        }
        if (updated.total > result.wallet.available) {
          toast(starText(copy.short(updated.total - result.wallet.available)))
          return
        }
      }
      toast(copy.failed)
    } finally {
      saving.current = false
      if (current === version.current) setBusy(false)
    }
  }
  const change = (next: PixelPetState) => {
    if (!account || saving.current) return
    if (next.species !== look.species) setMotion('auto')
    if (petOrder(next, account.wallet).payment) setDraft(next)
    else void persist(next)
  }
  const undo = () => {
    setMotion('auto')
    setDraft(account?.pet ? undefined : { ...look, outfit: 'none', accessory: 'none' })
  }
  const resetDemo = userId ? undefined : () => {
    setMotion('auto')
    setDraft(undefined)
    setAccount(demoAccount())
  }
  const retry = () => { setError(false); setReload(n => n + 1) }
  return { account, look, motion, setMotion, busy, error, retry, change, undo, resetDemo,
    confirm: (payment: PetPayment) => persist(look, payment) }
}
