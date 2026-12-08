import { NextResponse } from 'next/server'
import { mongoEnabled, pingMongo } from '@server/db/mongo'
import { ensureAutomationScheduler } from '@server/automation/bootstrap'

export const runtime = 'nodejs'

export async function GET() {
  ensureAutomationScheduler()
  const mongo = mongoEnabled() ? await pingMongo() : null
  return NextResponse.json({
    ok: true,
    mongo: mongoEnabled() ? (mongo ? 'up' : 'down') : 'disabled',
  })
}