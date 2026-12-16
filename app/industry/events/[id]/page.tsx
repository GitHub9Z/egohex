import { IndustryEventPage } from '@/components/career/IndustryEventPage'

type PageProps = { params: Promise<{ id: string }> }

export const metadata = { title: '行业事件 · EgoHex' }

export default async function Page({ params }: PageProps) {
  const { id } = await params
  return <IndustryEventPage eventId={id} />
}
