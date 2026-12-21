import { AutomationsPage } from '@/components/social/AutomationsPage'

export const metadata = { title: 'AI代理 · EgoHex' }

export default async function Page({ searchParams }: { searchParams: Promise<{ from?: string; create?: string }> }) {
  const params = await searchParams
  return <AutomationsPage fromGame={params.from === 'pet' && params.create === '1'} />
}
