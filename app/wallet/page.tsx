import { redirect } from 'next/navigation'

export const metadata = { title: '职业体检 · EgoHex' }

export default function Page() {
  redirect('/career')
}
