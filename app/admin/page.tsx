import { AdminConsole } from '@/components/admin/AdminConsole'
import '@/components/admin/AdminConsole.css'

export const metadata = {
  title: 'EgoHex 运维',
  robots: { index: false, follow: false },
}

export default function AdminPage() {
  return <AdminConsole />
}