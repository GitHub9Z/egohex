import { AppBrand } from './AppBrand'
import { AccountMenu } from './AccountMenu'
import type { HubTab } from '@/types/profileHub'
import './AppHeader.css'

type AppHeaderProps = {
  onOpenProfileHub: (tab: HubTab) => void
  onRequestSignIn: () => void
}

export function AppHeader({ onOpenProfileHub, onRequestSignIn }: AppHeaderProps) {
  return (
    <header className="app-header">
      <AppBrand />
      <AccountMenu onOpenProfileHub={onOpenProfileHub} onRequestSignIn={onRequestSignIn} />
    </header>
  )
}