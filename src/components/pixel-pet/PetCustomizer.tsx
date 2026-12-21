'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Check, ChevronRight } from 'lucide-react'
import { starText } from '@/components/starText'
import { useConfirm } from '@/hooks/useConfirm'
import { useLocale } from '@/context/LocaleContext'
import {
  getPetBreed, PET_ACCESSORIES, PET_ADOPTION_PRICE, PET_BREEDS, PET_OUTFITS, petGroup, petOrder,
  type PetItemId, type PetPayment, type PetStage,
} from '@/lib/pixelPet'
import { PixelPet } from './PixelPet'
import type { usePetEditor } from './usePetEditor'
import './PetCustomizer.css'

type Tab = 'companions' | 'closet'
type Group = ReturnType<typeof petGroup> | 'adopted'
type Props = {
  editor: ReturnType<typeof usePetEditor>
  form: PetStage
}

export function PetOptions({ editor, form, tab, intro }: Props & { tab: Tab; intro?: boolean }) {
  const { look: value, account, change: onChange, undo: onUndo } = editor
  const { m: { pixelPet: copy } } = useLocale()
  const [group, setGroup] = useState<Group>(petGroup(value.species))
  const [category, setCategory] = useState<'outfit' | 'accessory'>('outfit')
  const list = useRef<HTMLElement>(null)
  const owned = account?.wallet.breeds.includes(value.breed)
  // Never leave a pending adoption button pointing at a hidden breed.
  const filter = owned ? group : petGroup(value.species)
  const page = tab === 'closet' ? category : filter
  const selection = tab === 'closet' ? value[category] : value.breed
  const previousPage = useRef(page)
  useLayoutEffect(() => {
    const body = list.current?.closest('.pet-sheet__body')
    if (!body) return
    // Changing category should start at the top. Within one category the
    // checkout bar can shrink the viewport just after a tap on the last row.
    if (previousPage.current !== page) body.scrollTop = 0
    else list.current?.querySelector('.pet-option[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' })
    previousPage.current = page
  }, [page, selection])
  if (!account) return null
  const { wallet, pet: equipped } = account
  const browse = (selected: Group) => {
    if (selected === filter) return
    setGroup(selected)
    if (!equipped && selected !== 'adopted') {
      const first = PET_BREEDS.find(breed => petGroup(breed.species) === selected)!
      onChange({ ...value, species: first.species, breed: first.id })
    } else if (!owned) {
      onUndo()
    }
  }
  const check = <Check className="pet-option__check" size={16} strokeWidth={3} aria-hidden />
  const label = (item: { id: PetItemId; price: number }) => equipped?.[category] === item.id ? copy.wearing : !item.price ? copy.free
    : wallet.owned.includes(item.id) ? copy.owned : `${item.price} 火花`

  if (tab === 'closet') {
    const catalog = category === 'outfit' ? PET_OUTFITS : PET_ACCESSORIES
    return (
      <section ref={list} aria-label={copy.wardrobe}>
        <div className="pet-filters">
          {(['outfit', 'accessory'] as const).map(key => <button key={key} type="button"
            aria-pressed={category === key} onClick={() => setCategory(key)}>{copy[key]}</button>)}
        </div>
        <div className="pet-options">
          {catalog.map(item => {
            const selected = item.id === value[category]
            const next = { ...value, [category]: item.id }
            const name = copy.breedName(item.nameZh, item.nameEn)
            return (
              <button key={category + item.id} className="pet-option" type="button" aria-label={name}
                aria-description={label(item)} aria-pressed={selected} onClick={() => !selected && onChange(next)}>
                {selected && check}
                <PixelPet still pet={{ ...next, form, ...(category === 'outfit' && { accessory: 'none' as const }) }} size={82} />
                <span>{name}</span><small>{starText(label(item))}</small>
              </button>
            )
          })}
        </div>
        <p className="pet-hint">{copy.walletHint}</p>
      </section>
    )
  }

  const breeds = PET_BREEDS.filter(b => filter === 'adopted' ? wallet.breeds.includes(b.id) : petGroup(b.species) === filter)
  return (
    <section ref={list} aria-label={copy.breed}>
      <div className="pet-filters pet-filters--breeds">
        {intro && <h2>{copy.pick}</h2>}
        {(['dog', 'cat', 'small'] as const).map(key => <button key={key} type="button"
          aria-pressed={filter === key} onClick={() => browse(key)}>{copy[key]}</button>)}
        {!!wallet.breeds.length && <button type="button" aria-pressed={filter === 'adopted'}
          onClick={() => browse('adopted')}>{copy.adopted} · {wallet.breeds.length}</button>}
      </div>
      <div className="pet-options">
        {breeds.map(breed => {
          const selected = breed.id === value.breed
          const adopted = wallet.breeds.includes(breed.id)
          const name = copy.breedName(breed.nameZh, breed.nameEn)
          const cost = adopted ? breed.id === equipped?.breed ? copy.equipped : copy.adopted
            : wallet.breeds.length ? `${PET_ADOPTION_PRICE} 火花` : copy.first
          return (
            <button key={breed.id} className="pet-option" type="button" aria-label={name} aria-description={cost}
              aria-pressed={selected} onClick={() => {
                if (selected) return
                if (filter !== 'adopted') setGroup(petGroup(breed.species))
                onChange({ ...value, species: breed.species, breed: breed.id })
              }}>
              {selected && check}
              <PixelPet still pet={{ ...value, breed: breed.id, species: breed.species, outfit: 'none', accessory: 'none' }} size={80} />
              <span>{name}</span>
              {!!wallet.breeds.length && <small>{starText(cost)}</small>}
            </button>
          )
        })}
      </div>
      <p className="pet-hint">{filter === 'adopted' ? copy.switchFree
        : starText(wallet.breeds.length ? copy.adoptionInfo(PET_ADOPTION_PRICE) : copy.adoptionRule(PET_ADOPTION_PRICE))}</p>
    </section>
  )
}

export function PetCheckout({ editor, form, onDone }: Pick<Props, 'editor'> & { form?: PetStage; onDone?: () => void }) {
  const { look, account, confirm, busy, undo, resetDemo } = editor
  const { m: { pixelPet: copy } } = useLocale()
  const { ask, dialog } = useConfirm()
  if (!account) return null
  const { wallet, pet } = account
  const { items, total, adoptionPrice, payment } = petOrder(look, wallet)
  if (!payment) return null
  const breed = getPetBreed(look.breed)
  const name = copy.breedName(breed.nameZh, breed.nameEn)
  const adopting = adoptionPrice !== undefined
  const short = total - wallet.available
  const price = (n: number) => n === 0 ? copy.free : `${n} 火花`
  const breakdown = [
    ...(adopting ? [name + ' ' + price(adoptionPrice)] : []),
    ...items.map(item => copy.breedName(item.nameZh, item.nameEn) + ' ' + price(item.price)),
  ].join(' + ')
  const action = !adopting ? copy.buy(total) : items.length ? copy.adoptDressed(total)
    : total ? copy.adoptPaid(name, total) : copy.adopt(name)
  const details = !total ? copy.adoptFirst(name, PET_ADOPTION_PRICE)
    : !adopting ? copy.receipt(breakdown, wallet.available - total)
    : copy.adoptionReceipt(breakdown, total, wallet.available - total)
  const checkout = async (order: PetPayment) => {
    if (busy || short > 0) return
    const ok = await ask({
      title: starText(action),
      description: starText(resetDemo ? copy.demoOrder(breakdown, wallet.available - total) : details),
      confirmLabel: total ? starText(copy.confirm(total)) : copy.confirmAdopt,
      cancelLabel: copy.cancel, tone: 'primary',
    })
    if (ok && await confirm(order)) onDone?.()
  }
  const cancel = !!pet || !!items.length
  return (
    <div className="pet-checkout">
      {!!items.length && <div className="pet-checkout__items" role="status">{starText(breakdown)}</div>}
      {form && !!items.length && <PixelPet pet={{ ...look, form }} size={56} mood="happy" />}
      {cancel && <button className="s-btn s-btn--ghost" type="button" onClick={undo} disabled={busy}>
        {adopting && pet ? copy.undoSelection : copy.undo}
      </button>}
      {short > 0 ? resetDemo ?
        <button type="button" className="s-btn s-btn--primary" onClick={() => { resetDemo(); onDone?.() }}>{starText(copy.short(short) + ' · ' + copy.reset)}</button>
        : <Link href="/me/pet?tab=tasks" className="s-btn s-btn--primary">{starText(copy.short(short) + ' · ' + copy.earn)}<ChevronRight size={15} /></Link>
        : <button type="button" className="s-btn s-btn--primary" disabled={busy} onClick={() => checkout(payment)}>
            {busy ? copy.pending : starText(action)}
          </button>}
      {dialog}
    </div>
  )
}

// The standalone preview keeps both catalog tabs for testing mixed orders.
export function PetCustomizer({ editor, form }: Props) {
  const { m: { pixelPet: copy } } = useLocale()
  const [tab, setTab] = useState<Tab>('companions')
  const { account, busy } = editor
  if (!account) return null
  const tabs: Tab[] = ['companions', 'closet']
  return (
    <div className="pet-customizer" aria-busy={busy}>
      <div className="s-tabs pet-tabs">
        {tabs.map(key => <button key={key} type="button" className={`s-tab${tab === key ? ' is-active' : ''}`}
          aria-pressed={tab === key} onClick={() => setTab(key)}>{copy[key]}</button>)}
      </div>
      <div inert={busy}>
        <PetOptions editor={editor} form={form} tab={tab} />
      </div>
      <PetCheckout editor={editor} form={form} />
    </div>
  )
}
