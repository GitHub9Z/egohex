import { EgohexLogo } from './EgohexLogo'
import './AppBrand.css'

export function AppBrand() {
  return (
    <a href="/" className="app-brand" aria-label="EgoHex 首页">
      <EgohexLogo size={20} />
      <span className="app-brand__wordmark">EgoHex</span>
    </a>
  )
}