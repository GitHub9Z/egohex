import { handleGame, readiness } from '@server/minigame/handler'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export function GET() {
  return readiness('douyin')
}

export function POST(req: Request) {
  return handleGame(req, 'douyin')
}
