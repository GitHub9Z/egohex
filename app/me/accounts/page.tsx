import { PageShell } from '@/components/social/PageShell'
import { AccountsPage } from '@/components/settings/AccountsPage'

export const metadata = { title: '切换账号 · EgoHex' }

export default function AccountsRoute() {
  return (
    <PageShell title="切换账号">
      <AccountsPage />
    </PageShell>
  )
}
