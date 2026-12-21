'use client'

import { useState } from 'react'
import { StarlingLab } from '@/components/star-beast/StarlingLab'
import { PageShell } from '@/components/social/PageShell'
import { publicPet, DEFAULT_PIXEL_PET } from '@/lib/pixelPet'
import { STARTER } from '@/lib/starBeast'
import type { ClientPost } from '@/types/post'
import { BlogPreview } from './BlogPreview'
import './blog-preview.css'

export default function PetPreview({ posts }: { posts: ClientPost[] }) {
  const [look, setLook] = useState(STARTER)
  return <PageShell title="小喷友体验" backFallback="/me/pet">
    <StarlingLab onLook={setLook} />
    <BlogPreview posts={posts} pet={{ ...publicPet(DEFAULT_PIXEL_PET, 160), beast: look }} motion="auto" />
  </PageShell>
}
