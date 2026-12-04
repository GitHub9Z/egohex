'use client'

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <main style={{ padding: '2rem', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: '1.125rem', fontWeight: 600 }}>页面加载失败</h1>
      <p style={{ color: '#666', fontSize: '0.875rem', marginTop: '0.5rem' }}>
        {error.message || '请稍后重试'}
      </p>
      <button
        type="button"
        onClick={() => reset()}
        style={{
          marginTop: '1.25rem',
          padding: '0.5rem 1rem',
          borderRadius: '0.5rem',
          border: '1px solid #ddd',
          background: '#fff',
          cursor: 'pointer',
        }}
      >
        重试
      </button>
    </main>
  )
}