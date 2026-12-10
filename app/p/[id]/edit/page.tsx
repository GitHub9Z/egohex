import { EditPostPage } from '@/components/social/EditPostPage'

export const metadata = { title: '编辑博客 · EgoHex' }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <EditPostPage postId={id} />
}
