import { ENGINES } from './jetEngines'
import type { Jet } from './jets'
import { rushing, LASER_WARN, LASER_ON, PILOT_X, type Run } from '@/lib/jetRun'

// Short voices die on their own. The continuous engine and wind share a
// single gain envelope and are silenced on blur, pause, retry and settlement.
export function createJetSound(skin: Jet) {
  const engine = ENGINES[skin]
  const a = new AudioContext()
  const master = a.createGain()
  master.gain.value = 0.42
  const limiter = a.createDynamicsCompressor()
  limiter.threshold.value = -14
  master.connect(limiter).connect(a.destination)
  function note(f: number, ms: number, v: number, type: OscillatorType = 'triangle', end = f, delay = 0) {
    const t = a.currentTime + delay
    const o = a.createOscillator(),
      env = a.createGain()
    o.type = type
    o.frequency.setValueAtTime(f, t)
    o.frequency.exponentialRampToValueAtTime(end, t + ms)
    env.gain.setValueAtTime(0.0001, t)
    env.gain.linearRampToValueAtTime(v, t + 0.005)
    env.gain.exponentialRampToValueAtTime(0.0001, t + ms)
    o.connect(env).connect(master)
    o.start(t)
    o.stop(t + ms + 0.01)
  }
  const noise = a.createBuffer(1, a.sampleRate, a.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  function hiss(freq: number, volume: number, length: number) {
    const src = a.createBufferSource(),
      filter = a.createBiquadFilter(),
      env = a.createGain()
    filter.type = 'lowpass'
    filter.frequency.value = freq
    src.buffer = noise
    env.gain.setValueAtTime(volume, a.currentTime)
    env.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + length)
    src.connect(filter).connect(env).connect(master)
    src.start()
    src.stop(a.currentTime + length + 0.01)
  }
  const drive = a.createGain(),
    motor = a.createOscillator(),
    air = a.createBufferSource(),
    lp = a.createBiquadFilter()
  drive.gain.value = 0
  lp.type = 'lowpass'
  lp.frequency.value = 420
  air.loop = true
  air.buffer = noise
  motor.type = 'triangle'
  motor.connect(drive)
  air.connect(lp).connect(drive)
  drive.connect(master)
  motor.start()
  air.start()
  function tone(...pitches: number[]) {
    pitches.forEach((f, j) => {
      note(f, 0.18, 0.112, 'square', f, j * 0.071)
      note(f * 2, 0.25, 0.07, 'sine', f * 2, j * 0.071)
    })
  }
  let lastCoin = -1,
    coinNote = 0
  let lastWarn = -1,
    lastCharge = -1
  let firing = false,
    onset = 0
  const bass = [49, 55, 61.74, 41.2]
  function step(s: Run) {
    if (a.state !== 'running') return
    const t = s.tick
    const m = s.mounted ? s.model : null
    const active = !m && (s.pressed || s.power === 'rush' || rushing(s))
    if (t === s.cast + 1) {
      const root = { bike: 196, mech: 98, gravity: 147, drake: 110, blink: 247, ray: 165 }[s.model]
      note(root, 0.55, 0.25, 'sawtooth', root * 4)
      tone(root * 2, root * 3, root * 4, root * 6)
    }
    if (t === s.discarded + 1) note(580, 0.16, 0.16, 'triangle', 125)
    if (t === s.dealt) {
      if (s.handRank >= 2) {
        note(105, 0.6, 0.33, 'sine', 37)
        for (let i = 0; i < 5; i++)
          note(392 * 2 ** (i / 2), 0.22, 0.115, 'square', 415 * 2 ** (i / 2), 0.15 + i * 0.052)
      }
      hiss(1800, 0.35, 0.32)
      note(125, 0.34, 0.26, 'triangle', 920)
      tone(659, 988, 1319, 1568, 1760 + 120 * s.handRank)
    } else if (t === s.pickup && s.hand.length) note(540 + s.hand.length * 180, 0.15, 0.21, 'triangle', 1200)
    if (active && !firing) onset = t
    if (active && (t - onset) % engine.beat === 0) {
      const i = (t - onset) / engine.beat
      const f = engine.hz * 2 ** (engine.notes[i % engine.notes.length] / 12)
      const length = engine.beat / 66
      note(f, length, engine.wave === 'sine' ? 0.12 : 0.055, engine.wave, f * (1 + 0.055 * engine.cycles))
      if (!i) hiss(260 + engine.hz * 6, 0.045 + engine.width * 0.004, length * 0.65)
    }
    const changed = active !== firing
    firing = active
    if (t % 3 === 0 || changed) {
      const freq = !m
        ? 40 + engine.hz * 0.32
        : { bike: 56, mech: 39, gravity: 100, ray: 138, drake: 47, blink: 161 }[m]
      const power = s.pressed || s.power === 'rush' || rushing(s)
      motor.type = m ? 'triangle' : engine.wave
      motor.frequency.setTargetAtTime(freq + (power ? 48 : 0) + Math.abs(s.vy) * 0.18, a.currentTime, 0.045)
      drive.gain.setTargetAtTime(power ? 0.098 : 0.027, a.currentTime, 0.035)
      lp.frequency.setTargetAtTime(power ? (m ? 1800 : 500 + engine.cycles * 240) : 720, a.currentTime, 0.06)
    }
    // A four-bar chip sequence, synced to game time rather than a wall-clock timer.
    if (t % 8 === 0) {
      const i = t / 8
      const base = bass[Math.floor(i / 16) % 4]
      if (i % 4 === 0) note(124, 0.18, 0.225, 'sine', 38)
      if (i % 4 === 2) hiss(2800, 0.12, 0.09)
      if (i % 2 === 0) note(base * (i % 8 === 6 ? 1.5 : 1), 0.26, 0.13)
      if (i % 2 || s.power) note(base * [4, 6, 8, 9, 6, 8, 12, 9][i % 8], 0.18, 0.035, 'square')
    }
    if (t === s.stroke && m) {
      if (m === 'mech') {
        hiss(1350, 0.4, 0.34)
        note(55, 0.37, 0.26, 'sawtooth', 159)
      }
      if (m === 'blink') {
        note(1810, 0.24, 0.135, 'sine', 254)
        note(212, 0.24, 0.15, 'sine', 1670, 0.06)
      }
      if (m === 'gravity') note(s.flipped ? 168 : 920, 0.18, 0.19, 'triangle', s.flipped ? 920 : 168)
      if (m === 'ray') {
        hiss(1100, 0.28, 0.4)
        note(488, 0.18, 0.14, 'sine', 817)
      }
      if (m === 'bike') note(78, 0.25, 0.16, 'triangle', 267)
    }
    if (m === 'drake' && s.pressed && t % 8 === 0) hiss(1550, 0.18, 0.23)
    if (t === s.landed) {
      hiss(890, 0.48, 0.2)
      note(107, 0.25, 0.32, 'sine', 32)
    }
    if (t === s.blast || t === s.hit || s.crashed) {
      hiss(2710, 0.64, 0.5)
      note(183, 0.39, 0.3, 'sawtooth', 29)
    }
    if (t === s.nearAt) {
      hiss(4150, 0.29, 0.27)
      note(309, 0.27, 0.18, 'sine', 1130)
    }
    if (s.hunt) {
      if (t === s.hunt.opened) tone(392, 523, 784, 1047)
      if (t === s.hunt.revealed) {
        note(405, 0.082, 0.24, 'sine', 1560)
        hiss(3400, 0.07, 0.08)
        if (!s.hunt.skipped) tone(988, 1319, 1568)
      }
      if (t === s.hunt.missed && s.hunt.bag.length) tone(493, 330)
      if (s.gates.some((g) => g.cache?.shot === t)) note(1100, 0.12, 0.1, 'triangle', 180)
    }
    if (t === s.slotAt) {
      tone(784, 988, 1175, 1568)
      note(1976, 0.38, 0.16, 'sine', 1976, 0.29)
      note(2349, 0.4, 0.12, 'sine', 2349, 0.36)
    }
    if (t === s.powered) {
      if (s.power === 'slow') tone(880, 554, 330)
      else if (s.power === 'stream') tone(780, 1046, 1568)
      else tone(659, 988, 1318)
    }
    if (t === s.mission || t === s.nearBonus) tone(523, 659, 784, 1047, 1568)
    if (t === s.coinAt && (t < lastCoin || t - lastCoin >= 3 || lastCoin < 0)) {
      coinNote = t < lastCoin || t - lastCoin > 24 || lastCoin < 0 ? 0 : Math.min(7, coinNote + 1)
      lastCoin = t
      const f = [784, 880, 988, 1175, 1319, 1568, 1760, 1976][coinNote]
      note(f * 0.78, 0.072, 0.16, 'triangle', f)
      note(f, 0.19, 0.22, 'sine', f * 1.004, 0.018)
      note(f * 2, 0.1, 0.055, 'sine', f * 2, 0.035)
    }
    if (s.crashed) {
      note(380, 0.47, 0.2, 'triangle', 54, 0.08)
      note(117, 0.23, 0.26, 'sine', 33, 0.58)
      note(92, 0.17, 0.16, 'sine', 41, 0.81)
    }
    const g = s.gates[s.next]
    if (
      g &&
      !g.broken &&
      (g.kind === 'laser' || g.kind === 'rocket') &&
      g.x - s.scroll - PILOT_X < (g.kind === 'laser' ? LASER_WARN : 153) &&
      lastWarn !== g.x
    ) {
      lastWarn = g.x
      note(680, 0.135, 0.075, 'square', 854)
      note(680, 0.135, 0.075, 'square', 854, 0.18)
    }
    if (g?.kind === 'laser' && !g.broken && lastCharge !== g.x && g.x - s.scroll - PILOT_X < LASER_ON + 75) {
      lastCharge = g.x
      note(445, 0.38, 0.12, 'sawtooth', 1650)
    }
  }
  const quiet = () => {
    firing = false
    drive.gain.setTargetAtTime(0, a.currentTime, 0.021)
  }
  return {
    tone,
    step,
    quiet,
    enable: () => {
      if (a.state !== 'running') void a.resume().catch(() => {})
    },
    close: () => void a.close().catch(() => {}),
  }
}
