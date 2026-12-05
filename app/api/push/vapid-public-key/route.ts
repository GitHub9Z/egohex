import { NextResponse } from 'next/server'
import { getVapidPublicKey, pushConfigured } from '@server/push/config'

export const runtime = 'nodejs'

export async function GET() {
  if (!pushConfigured()) {
    return NextResponse.json({ enabled: false, publicKey: null })
  }
  return NextResponse.json({ enabled: true, publicKey: getVapidPublicKey() })
}