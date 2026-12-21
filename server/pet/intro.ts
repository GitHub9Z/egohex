import { complete } from './tasks'
import { getDb } from '@server/db/mongo'
import { reward, INTRO, type IntroGrants } from '@/lib/starRewards'
import { regionFilled } from '@/lib/userRegion'
import type { UserCardDoc } from '@server/profile/cardRepository'

export function profileReady(card: UserCardDoc | null) {
  return !!(
    card?.displayName?.trim() &&
    card.bio?.trim() &&
    regionFilled({
      country: card.country ?? '',
      province: card.province ?? '',
      location: card.location ?? '',
    })
  )
}

export function introGrant(key: keyof IntroGrants) {
  return complete('intro.' + key, reward(key, INTRO[key]))
}

// Record successful writes immediately. A later balance read can also
// reconcile pre-existing profiles and tasks, or recover from a transient error.
export async function awardIntro(userId: string, key: keyof IntroGrants) {
  try {
    const db = await getDb()
    await db
      .collection<{ _id: string; intro?: IntroGrants }>('star_progress')
      .updateOne({ _id: userId }, [{ $set: introGrant(key) }], { upsert: true })
  } catch (e) {
    console.error('[star] intro', key, e)
  }
}
