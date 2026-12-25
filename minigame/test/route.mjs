// Captured input edges for the first two gates on precision route 2, with the rush starter.
export const edges = [
  0, 5, 7, 8, 10, 11, 13, 14, 16, 17, 19, 20, 21, 22, 23, 24, 26, 27, 28, 29, 31, 32, 33, 34, 35, 36, 37, 38,
  40, 41, 42, 43, 44, 45, 47, 48, 49, 50, 51, 52, 54, 55, 56, 57, 58, 59, 61, 62, 63, 64, 65, 66, 68, 69, 70,
  71, 72, 73, 75, 76, 77, 78, 79, 80, 81, 82, 84, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 113, 114, 171,
  172, 240, 241, 303, 304, 323, 324, 343, 344, 363, 364, 427, 428, 485, 486, 564, 565, 622, 623, 685, 686,
  724, 725, 769, 770, 832, 833, 873, 874, 959, 960, 989, 990, 1022, 1025, 1068, 1069, 1143, 1144, 1149, 1171,
  1185, 1186, 1222, 1223,
]
export const waitForCard = (game) => {
  for (let i = 0; i < 4; i++) game.step(100)
}
export const waitForButtons = (game) => {
  for (let i = 0; i < 3; i++) game.step(100)
}

// The local seed-2 flight under the 1.9 rules with the boost and uncapped speed,
// recorded through the client's own input handling: [tick, down] touch pairs, the
// card chosen at each offer, and both exit prompts as [tick, meters].
export const rogue = {
  touches: [0,1,36,0,90,1,216,0,240,1,252,0,300,1,306,0,360,1,366,0,402,1,450,0,552,1,576,0,630,1,673,1,709,0,763,1,788,1,806,0,860,1,896,0,944,1,974,0,1052,1,1124,0,1220,1,1256,0,1274,1,1316,0,1400,1,1406,0,1694,1,1718,0,1766,1,1802,0],
  picks: [[667,"破障"]],
  gates: [[788,166],[1846,444]],
  edges: [0,36,90,216,240,252,300,306,360,366,402,450,552,576,630,667,673,709,763,788,789,806,860,896,944,974,1052,1124,1220,1256,1274,1316,1400,1406,1694,1718,1766,1802],
  actions: [[667,"pick",0,"pierce"]],
  pickMeters: 139,
}
// Replays the recorded touches from `from` to `end` with uneven frames, and
// chooses the recorded card whenever the flight stops for an offer.
export function flyRogue(game, from, end, maxStep = 6) {
  const events = new Map()
  for (let i = 0; i < rogue.touches.length; i += 2) events.set(rogue.touches[i], rogue.touches[i + 1] === 1)
  const picks = new Map(rogue.picks)
  const stops = [...new Set([...events.keys(), ...picks.keys()])].sort((a, b) => a - b)
  let tick = from
  while (tick < end) {
    if (events.has(tick)) game.touch(events.get(tick))
    const next = Math.min(end, stops.find((t) => t > tick) ?? end, tick + maxStep)
    game.step(((next - tick) * 1000) / 60)
    tick = next
    if (picks.has(tick) && tick < end) {
      // The panel ignores touches briefly, so a flying finger cannot choose by accident.
      waitForCard(game)
      game.tap(picks.get(tick))
    }
  }
}
// Every first-time explanation, already seen. Tests that do not cover tips start with these.
export const seenTips = ['magnet', 'double', 'rush', 'shield', 'slow', 'stream', 'slot', 'card', 'mount', 'reroll', 'relic', 'hurt', 'unhorse']
