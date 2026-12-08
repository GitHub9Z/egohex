import { HubTabPage } from '@/components/HubTabPage'

export const metadata = { title: '编辑资料 · EgoHex' }

export default function MeEditPage() {
  return (
    <div className="me-edit-page">
      <HubTabPage tab="card" edit />
    </div>
  )
}
