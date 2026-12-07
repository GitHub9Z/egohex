import { PostPage } from '@/components/social/PostPage'

type PageProps = { params: Promise<{ id: string }> }

export const metadata = { title: '博客 · EgoHex' }

export default async function Page({ params }: PageProps) {
  const { id } = await params
  return <PostPage postId={id} />
}
