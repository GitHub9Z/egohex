import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Keep Next.js and Turbopack anchored to this repository when a parent
  // directory also contains a lockfile.
  turbopack: {
    root: process.cwd(),
  },
  serverExternalPackages: ['sharp', 'detect-libc', 'heic-convert', 'heic-decode', 'libheif-js', 'web-push'],
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ]
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'api.dicebear.com' },
    ],
  },
}

export default nextConfig
