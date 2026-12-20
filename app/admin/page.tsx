import { AdminConsole } from '@/components/admin/AdminConsole'
import '@/components/admin/AdminConsole.css'

export const metadata = {
  title: '运营工作台 · EgoHex',
  robots: { index: false, follow: false },
}

export default function AdminPage() {
  return <AdminConsole />
}
