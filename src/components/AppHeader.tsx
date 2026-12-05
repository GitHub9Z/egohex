import { AppBrand } from './AppBrand'
import { AccountMenu } from './AccountMenu'
import type { HubTab } from '@/types/profileHub'
import './AppHeader.css'

type AppHeaderProps = {
  overlayOpen?: boolean
  onOpenProfileHub: (tab: HubTab) => void
  onRequestSignIn: () => void
}

export function AppHeader({ overlayOpen = false, onOpenProfileHub, onRequestSignIn }: AppHeaderProps) {
  return (
    <header className="app-header">
      <AppBrand />
      <AccountMenu
        overlayOpen={overlayOpen}
        onOpenProfileHub={onOpenProfileHub}
        onRequestSignIn={onRequestSignIn}
      />
    </header>
  )
}