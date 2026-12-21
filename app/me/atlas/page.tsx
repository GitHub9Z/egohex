import { Suspense } from 'react'
import { IndustryAtlasPage } from '@/components/home/IndustryAtlas'

export const metadata = { title: '行业图鉴 · EgoHex' }

export default function AtlasPage() {
  return <Suspense><IndustryAtlasPage /></Suspense>
}
