import { defaultAvatar } from '@/lib/defaultAvatar'
import type { Person } from '@/types/person'

/** 首页人脉球纯展示：固定默认头像，不对应真实用户，也不可点击打开名片 */
export const SPHERE_MOCK_PEOPLE: Person[] = Array.from({ length: 36 }, (_, i) => ({
  id: `sphere-mock-${i + 1}`,
  name: `成员 ${String(i + 1).padStart(2, '0')}`,
  role: '',
  bio: '',
  image: defaultAvatar(`egohex-sphere-${i + 1}`, 160),
  source: 'mock',
  visibility: 'public',
}))
