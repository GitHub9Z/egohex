import { redirect } from 'next/navigation'

export const metadata = { title: '失业倒计时 · EgoHex' }

export default function Page() {
  redirect('/career')
}
