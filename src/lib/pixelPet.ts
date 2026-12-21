import type { RideId } from './jetMounts'
import type { BeastLook } from './starBeast'
export type PetSpecies = 'dog' | 'cat' | 'rabbit' | 'hamster' | 'guineaPig' | 'chinchilla' | 'hedgehog'

export function petGroup(species: PetSpecies) {
  return species === 'dog' || species === 'cat' ? species : 'small'
}

export type PetBreed =
  | 'shiba'
  | 'corgi'
  | 'golden'
  | 'frenchie'
  | 'borderCollie'
  | 'dachshund'
  | 'britishShorthair'
  | 'orangeTabby'
  | 'blackCat'
  | 'ragdoll'
  | 'tuxedo'
  | 'siamese'
  | 'dwarfRabbit'
  | 'lopRabbit'
  | 'goldenHamster'
  | 'guineaPig'
  | 'chinchilla'
  | 'hedgehog'

export type PetOutfit = typeof PET_OUTFITS[number]['id']
export type PetAccessory = 'none' | 'hexTag' | 'cap' | 'scarf' | 'glasses' | 'bow'

export const PET_STAGES = [
  { id: 'baby',   min: 0,   nameZh: '幼崽', nameEn: 'Baby' },
  { id: 'junior', min: 30,  nameZh: '少年', nameEn: 'Junior' },
  { id: 'adult',  min: 150, nameZh: '成年', nameEn: 'Adult' },
  { id: 'star',   min: 600, nameZh: '星耀', nameEn: 'Stellar' },
] as const
export type PetStage = typeof PET_STAGES[number]['id']
export type PetEvolution = 'auto' | PetStage

export function petGrowth(influence: number, evolution: PetEvolution = 'auto') {
  const points = Number.isFinite(influence) ? Math.max(0, Math.floor(influence)) : 0
  const unlocked = PET_STAGES.filter(stage => stage.min <= points)
  const latest = unlocked[unlocked.length - 1]
  const current = unlocked.find(stage => stage.id === evolution) ?? latest
  const next = PET_STAGES[unlocked.length]
  const progress = next ? (points - latest.min) / (next.min - latest.min) : 1
  return { current, next, points, progress }
}

export type PixelPetState = {
  evolution: PetEvolution
  species: PetSpecies
  breed: PetBreed
  outfit: PetOutfit
  accessory: PetAccessory
  level: number
  xp: number
}

export type PublicPet = Omit<PixelPetState, 'xp' | 'evolution'> & { form: PetStage; beast?: BeastLook; ride?: RideId }

export function publicPet(input: unknown, influence = 0): PublicPet {
  const { species, breed, outfit, accessory, level, evolution } = normalizePixelPet(input)
  const form = petGrowth(influence, evolution).current.id
  return { species, breed, outfit, accessory, level, form }
}

export type PetCatalogItem = {
  id: PetBreed
  species: PetSpecies
  nameZh: string
  nameEn: string
  taglineZh: string
  taglineEn: string
}

export const DEFAULT_PIXEL_PET: PixelPetState = {
  evolution: 'auto',
  species: 'dog',
  breed: 'shiba',
  outfit: 'none',
  accessory: 'none',
  level: 1,
  xp: 0,
}

export const PET_BREEDS: PetCatalogItem[] = [
  {
    id: 'shiba',
    species: 'dog',
    nameZh: '柴犬',
    nameEn: 'Shiba Inu',
    taglineZh: '好奇、独立，先去看看再说',
    taglineEn: 'Curious and independent',
  },
  {
    id: 'corgi',
    species: 'dog',
    nameZh: '柯基',
    nameEn: 'Corgi',
    taglineZh: '亲和、活跃，很快找到同频的人',
    taglineEn: 'Warm and energetic',
  },
  {
    id: 'golden',
    species: 'dog',
    nameZh: '金毛',
    nameEn: 'Golden Retriever',
    taglineZh: '可靠、热情，愿意认真听你说',
    taglineEn: 'Reliable and warm',
  },
  {
    id: 'frenchie',
    species: 'dog',
    nameZh: '法斗',
    nameEn: 'French Bulldog',
    taglineZh: '沉稳、直接，适合轻松开场',
    taglineEn: 'Calm and direct',
  },
  {
    id: 'borderCollie',
    species: 'dog',
    nameZh: '边牧',
    nameEn: 'Border Collie',
    taglineZh: '专注、敏锐，总能抓住关键线索',
    taglineEn: 'Focused and sharp',
  },
  {
    id: 'dachshund',
    species: 'dog',
    nameZh: '腊肠犬',
    nameEn: 'Dachshund',
    taglineZh: '坚持、耐心，把一件事聊到底',
    taglineEn: 'Patient and persistent',
  },
  {
    id: 'britishShorthair',
    species: 'cat',
    nameZh: '英短',
    nameEn: 'British Shorthair',
    taglineZh: '安静、稳定，慢慢建立信任',
    taglineEn: 'Quiet and steady',
  },
  {
    id: 'orangeTabby',
    species: 'cat',
    nameZh: '橘猫',
    nameEn: 'Orange Tabby',
    taglineZh: '轻松、外向，先打个招呼',
    taglineEn: 'Easygoing and outgoing',
  },
  {
    id: 'blackCat',
    species: 'cat',
    nameZh: '黑猫',
    nameEn: 'Black Cat',
    taglineZh: '安静、敏锐，观察后再靠近',
    taglineEn: 'Quiet and observant',
  },
  {
    id: 'ragdoll',
    species: 'cat',
    nameZh: '布偶猫',
    nameEn: 'Ragdoll',
    taglineZh: '温柔、耐心，适合深入交流',
    taglineEn: 'Gentle and patient',
  },
  {
    id: 'tuxedo',
    species: 'cat',
    nameZh: '奶牛猫',
    nameEn: 'Tuxedo Cat',
    taglineZh: '活泼、会聊天，容易带动气氛',
    taglineEn: 'Social and playful',
  },
  {
    id: 'siamese',
    species: 'cat',
    nameZh: '暹罗猫',
    nameEn: 'Siamese',
    taglineZh: '好奇、专注，总有一个好问题',
    taglineEn: 'Curious and focused',
  },
  {
    id: 'dwarfRabbit', species: 'rabbit', nameZh: '侏儒兔', nameEn: 'Dwarf rabbit',
    taglineZh: '耳朵一竖，准备起跳', taglineEn: 'Ears up, ready to hop',
  },
  {
    id: 'lopRabbit', species: 'rabbit', nameZh: '垂耳兔', nameEn: 'Lop rabbit',
    taglineZh: '慢慢靠近，蹭蹭你的手', taglineEn: 'Always up for a nuzzle',
  },
  {
    id: 'goldenHamster', species: 'hamster', nameZh: '金丝熊', nameEn: 'Golden hamster',
    taglineZh: '两颊鼓鼓，藏着小零食', taglineEn: 'Snacks tucked in both cheeks',
  },
  {
    id: 'guineaPig', species: 'guineaPig', nameZh: '豚鼠', nameEn: 'Guinea pig',
    taglineZh: '听到动静就探出头', taglineEn: 'Peeks out at every rustle',
  },
  {
    id: 'chinchilla', species: 'chinchilla', nameZh: '龙猫', nameEn: 'Chinchilla',
    taglineZh: '喜欢蹦高，也爱打滚', taglineEn: 'High jumps and dust baths',
  },
  {
    id: 'hedgehog', species: 'hedgehog', nameZh: '刺猬', nameEn: 'Hedgehog',
    taglineZh: '用小鼻子探索每个角落', taglineEn: 'Sniffs out every corner',
  },
]

export const PET_OUTFITS = [
  { id: 'none', price: 0, nameZh: '原生造型', nameEn: 'Natural' },
  { id: 'hoodie', price: 0, nameZh: '连帽卫衣', nameEn: 'Hoodie' },
  { id: 'raincoat', price: 1, nameZh: '连帽雨衣', nameEn: 'Raincoat' },
  { id: 'sweater', price: 1, nameZh: '针织毛衣', nameEn: 'Sweater' },
  { id: 'overalls', price: 2, nameZh: '工装背带', nameEn: 'Overalls' },
  { id: 'cape', price: 2, nameZh: '游侠披风', nameEn: 'Ranger cape' },
  { id: 'sailor', price: 1, nameZh: '水手服', nameEn: 'Sailor suit' },
  { id: 'dino', price: 3, nameZh: '恐龙睡衣', nameEn: 'Dino pajamas' },
  { id: 'dress', price: 2, nameZh: '蓬蓬裙', nameEn: 'Tutu' },
  { id: 'hiker', price: 1, nameZh: '远足背心', nameEn: 'Hiking vest' },
  { id: 'knight', price: 3, nameZh: '骑士铠甲', nameEn: 'Knight armor' },
  { id: 'bee', price: 2, nameZh: '小蜜蜂装', nameEn: 'Bumblebee' },
] as const

export const PET_ACCESSORIES: { id: PetAccessory; price: number; nameZh: string; nameEn: string }[] = [
  { id: 'none', price: 0, nameZh: '不佩戴', nameEn: 'None' },
  { id: 'hexTag', price: 0, nameZh: '六边形吊牌', nameEn: 'Hex tag' },
  { id: 'cap', price: 1, nameZh: '像素帽', nameEn: 'Pixel cap' },
  { id: 'scarf', price: 1, nameZh: '小围巾', nameEn: 'Scarf' },
  { id: 'glasses', price: 1, nameZh: '圆框眼镜', nameEn: 'Round glasses' },
  { id: 'bow', price: 1, nameZh: '蝴蝶结', nameEn: 'Bow' },
]

export type PetItemId = PetOutfit | PetAccessory
export const PET_ADOPTION_PRICE = 2
export type PetAdoption = { breed: PetBreed; price: number; createdAt: string }
export type PetPayment = { expectedPrice: number; adoptionPrice?: number }
export type PetWallet = { earned: number; spent: number; available: number; owned: PetItemId[]; breeds: PetBreed[] }
export type PetUnlock = { id: PetItemId; price: number; createdAt: string }

// Use the price recorded at purchase, even if catalog prices change later.
export function petWallet(earned: number, unlocks: PetUnlock[], adoptions: PetAdoption[] = []): PetWallet {
  const spent = [...unlocks, ...adoptions].reduce((sum, item) => sum + item.price, 0)
  return {
    earned, spent, available: Math.max(0, earned - spent),
    owned: unlocks.map(item => item.id), breeds: adoptions.map(item => item.breed),
  }
}

export function petQuote(pet: Pick<PixelPetState, 'outfit' | 'accessory'>, owned: PetItemId[]) {
  const items = [
    ...PET_OUTFITS.filter(item => item.id === pet.outfit),
    ...PET_ACCESSORIES.filter(item => item.id === pet.accessory),
  ].filter(item => item.price > 0 && !owned.includes(item.id))
  return { items, total: items.reduce((sum, item) => sum + item.price, 0) }
}

// Zero is a first adoption. Undefined means no adoption is needed at all.
export function petOrder(pet: PixelPetState, wallet: PetWallet) {
  const clothes = petQuote(pet, wallet.owned)
  const adoptionPrice = wallet.breeds.includes(pet.breed) ? undefined : wallet.breeds.length ? PET_ADOPTION_PRICE : 0
  const total = clothes.total + (adoptionPrice ?? 0)
  const payment: PetPayment | undefined = adoptionPrice !== undefined || total > 0
    ? { expectedPrice: total, adoptionPrice } : undefined
  return { ...clothes, total, adoptionPrice, payment }
}

export function getPetBreed(id: PetBreed): PetCatalogItem {
  return PET_BREEDS.find((breed) => breed.id === id) ?? PET_BREEDS[0]!
}

export function normalizePixelPet(input: unknown): PixelPetState {
  if (!input || typeof input !== 'object') return DEFAULT_PIXEL_PET
  const raw = input as Partial<PixelPetState>
  const breed = PET_BREEDS.some((item) => item.id === raw.breed) ? raw.breed! : DEFAULT_PIXEL_PET.breed
  const catalog = getPetBreed(breed)
  const outfit = PET_OUTFITS.some((item) => item.id === raw.outfit) ? raw.outfit! : DEFAULT_PIXEL_PET.outfit
  const accessory = PET_ACCESSORIES.some((item) => item.id === raw.accessory) ? raw.accessory! : DEFAULT_PIXEL_PET.accessory
  return {
    evolution: PET_STAGES.some(stage => stage.id === raw.evolution) ? raw.evolution! : 'auto',
    species: catalog.species,
    breed,
    outfit,
    accessory,
    level: Number.isFinite(raw.level) ? Math.max(1, Math.min(99, Number(raw.level))) : 1,
    xp: Number.isFinite(raw.xp) ? Math.max(0, Number(raw.xp)) : 0,
  }
}

export const PIXEL_PET_STORAGE_KEY = 'egohex.pixel-pet.v1'

export function pixelPetStorageKey(userId?: string | null): string {
  return `${PIXEL_PET_STORAGE_KEY}.${userId || 'guest'}`
}
