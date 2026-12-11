export type NotificationType =
  | 'unlock'
  | 'income'
  | 'invite_joined'
  | 'follow'
  | 'endorse'
  | 'tag_upgraded'
  | 'post_like'
  | 'post_comment'
  | 'dm_request'
  | 'dm_request_accepted'
  | 'friend_request'
  | 'friend_accepted'
  | 'find_match'

export type ClientNotification = {
  id: string
  type: NotificationType
  actor: { id: string; name: string; image: string } | null
  text: string
  amount: number | null
  link: string | null
  read: boolean
  createdAt: string
}
