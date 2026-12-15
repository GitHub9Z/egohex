import Link from 'next/link'

export default function NotFound() {
  return (
    <main style={{ padding: '2rem', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: '1.125rem', fontWeight: 600 }}>页面不存在</h1>
      <p style={{ color: '#666', fontSize: '0.875rem', marginTop: '0.5rem' }}>
        你访问的链接可能已失效。
      </p>
      <Link href="/app" style={{ display: 'inline-block', marginTop: '1.25rem', color: '#111' }}>
        返回首页
      </Link>
    </main>
  )
}