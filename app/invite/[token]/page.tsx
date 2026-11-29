import { InviteJoinPage } from '@/components/invite/InviteJoinPage'

type PageProps = {
  params: Promise<{ token: string }>
}

export default async function InvitePage({ params }: PageProps) {
  const { token } = await params
  return <InviteJoinPage token={token} />
}