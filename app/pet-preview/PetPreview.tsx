'use client'

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { StarlingLab } from '@/components/star-beast/StarlingLab'
import { PageShell } from '@/components/social/PageShell'
import { publicPet, DEFAULT_PIXEL_PET } from '@/lib/pixelPet'
import { STARTER } from '@/lib/starBeast'
import type { ClientPost } from '@/types/post'
import { BlogPreview } from './BlogPreview'
import './blog-preview.css'

export default function PetPreview({ posts }: { posts: ClientPost[] }) {
  const params=useSearchParams()
  const play=params.get('play')
  const [look, setLook] = useState(STARTER)
  return <PageShell title="小喷友体验" backFallback="/me/pet">
    <StarlingLab openAtlas={!play&&params.get('tab')==='atlas'} onLook={setLook} openRun={play === 'run' || play === 'garage'} openGarage={play === 'garage'} />
    <BlogPreview posts={posts} pet={{ ...publicPet(DEFAULT_PIXEL_PET, 160), beast: look }} motion="auto" />
  </PageShell>
}
