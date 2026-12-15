'use client'

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="zh-CN">
      <body style={{
        margin: 0, display: 'grid', placeItems: 'center', minHeight: '100dvh',
        background: '#f3f7f5', color: '#14271f', textAlign: 'center', fontFamily: 'system-ui, sans-serif',
      }}>
        <main role="alert">
          <img src="/logo.svg" width="52" height="52" alt="EgoHex" />
          <h1 style={{ fontSize: '1.5rem' }}>应用加载失败</h1>
          <p>请稍后重试。</p>
          <button type="button" onClick={reset} style={{
            border: 0, background: '#1f5c45', color: 'white', borderRadius: '2rem',
            fontSize: '1rem', padding: '0.8rem 1.6rem', cursor: 'pointer',
          }}>重新加载</button>
        </main>
      </body>
    </html>
  )
}
