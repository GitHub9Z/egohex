import { ProfilePage } from '@/components/social/ProfilePage'

type PageProps = { params: Promise<{ id: string }> }

export const metadata = { title: '个人主页 · EgoHex' }

export default async function Page({ params }: PageProps) {
  const { id } = await params
  return <ProfilePage userId={id} />
}
