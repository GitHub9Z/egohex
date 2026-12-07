import { NextResponse } from 'next/server'
import { listLedger } from '@server/ecoin/ledgerView'
import { getWalletBalance } from '@server/ecoin/wallet'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const [balance, items] = await Promise.all([getWalletBalance(user.id), listLedger(user.id)])
    return NextResponse.json({ balance, items })
  } catch (e) {
    return errorResponse(e)
  }
}
