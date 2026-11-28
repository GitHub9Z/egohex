import { AppBrand } from './AppBrand'
import { AccountMenu } from './AccountMenu'
import './AppHeader.css'

type AppHeaderProps = {
  onOpenProfileHub: (tab: 'card' | 'network') => void
}

export function AppHeader({ onOpenProfileHub }: AppHeaderProps) {
  return (
    <header className="app-header">
      <AppBrand />
      <AccountMenu onOpenProfileHub={onOpenProfileHub} />
    </header>
  )
}