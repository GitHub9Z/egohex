import Link from 'next/link'
import { EgohexLogo } from '@/components/EgohexLogo'
import './landing.css'

export const metadata = {
  title: 'EgoHex · 个人主页',
  description: 'EgoHex 是 AI 时代的高信任职业网络。用真实人脉、行业影响力和职业续航，把自己的专业关系变成长期资产。',
}

export default function LandingPage() {
  return (
    <main className="landing">
      <header className="landing__top">
        <Link href="/" className="landing__brand" aria-label="EgoHex 首页">
          <EgohexLogo size={30} />
          <span>EgoHex</span>
        </Link>
        <Link href="/app" className="landing__enter">进入产品</Link>
      </header>

      <section className="landing__hero">
        <p className="landing__eyebrow">EgoHex · 个人主页</p>
        <h1>
          把专业关系
          <br />
          变成长期资产
        </h1>
        <p className="landing__lead">
          EgoHex 是 AI 时代的高信任职业网络。用真实人脉、行业影响力和职业续航，
          记录你正在积累的专业价值。
        </p>
        <div className="landing__actions">
          <Link href="/app" className="landing__primary">进入 EgoHex</Link>
          <a href="mailto:hello@egohex.com" className="landing__secondary">联系我们</a>
        </div>
      </section>

      <section className="landing__principles" aria-label="EgoHex 的三个关键词">
        <div>
          <span>01</span>
          <strong>真实人脉</strong>
          <p>不靠泛泛点赞，用真实连接和引荐建立信任。</p>
        </div>
        <div>
          <span>02</span>
          <strong>行业影响力</strong>
          <p>持续输出行业判断，让专业积累被同行看见。</p>
        </div>
        <div>
          <span>03</span>
          <strong>职业续航</strong>
          <p>看清行业变化，提前为下一阶段做准备。</p>
        </div>
      </section>

      <footer className="landing__foot">
        <span>© {new Date().getFullYear()} EgoHex</span>
        <span>AI 时代的高信任职业网络</span>
      </footer>
    </main>
  )
}
