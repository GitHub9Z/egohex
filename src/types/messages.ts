export type DmPeer = {
  peerId: string
  name: string
  role: string
  image: string
}

export type DmThread = DmPeer & {
  lastBody: string
  lastAt: string | null
  unreadCount: number
}

export type DmMessage = {
  id: string
  senderId: string
  body: string
  createdAt: string
}