'use client'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <html lang="zh-CN">
      <body
        style={{
          margin: 0,
          padding: '2rem',
          textAlign: 'center',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <h1 style={{ fontSize: '1.125rem', fontWeight: 600 }}>应用出错</h1>
        <p style={{ color: '#666', fontSize: '0.875rem' }}>{error.message}</p>
        <button type="button" onClick={() => reset()} style={{ marginTop: '1rem' }}>
          重试
        </button>
      </body>
    </html>
  )
}