import { PageShell } from '@/components/social/PageShell'
import { AccountSettings } from '@/components/settings/AccountSettings'

export const metadata = { title: '切换账号 · EgoHex' }

export default function AccountsPage() {
  return (
    <PageShell title="切换账号">
      <AccountSettings showDeactivate={false} />
    </PageShell>
  )
}
