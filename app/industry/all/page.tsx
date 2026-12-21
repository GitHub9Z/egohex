import { IndustryComparison } from '@/components/career/IndustryComparison'

export const metadata = { title: '所有行业 · EgoHex' }

export default async function Page({ searchParams }: { searchParams: Promise<{ industryId?: string }> }) {
  const { industryId } = await searchParams
  return <IndustryComparison initialIndustryId={industryId} />
}
