export type Award = { title: string; amount: number }
export const eventName = 'egohex:spark-reward'

export function showSparkReward(amount: number, title: string) {
  if (amount > 0) window.dispatchEvent(new CustomEvent<Award>(eventName, { detail: { title, amount } }))
}
