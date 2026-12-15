import { EgohexLogo } from './EgohexLogo'
import './AppBrand.css'

export function AppBrand() {
  return (
    <a href="/app" className="app-brand" aria-label="EgoHex 首页">
      <EgohexLogo size={22} />
      <span className="app-brand__wordmark">EgoHex</span>
    </a>
  )
}