import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// Short mono chiptunes. WAVs are bundled so the game can start entirely offline.
const notes = {
  tap: [520, 760],
  launch: [261, 392, 523, 784, 1046],
  coin: [1318, 1976],
  find: [659, 880, 1318, 1760],
  charge: [392, 587, 784, 987, 1175, 1568],
  crash: [392, 330, 220, 196, 130, 98, 65],
  clear: [523, 659, 784, 1046, 0, 784, 1046, 1568],
}
function synth(sequence, ms) {
  const rate = 22050
  const length = Math.round((rate * ms) / 1000)
  const bytes = sequence.length * length * 2
  const pcm = Buffer.alloc(44 + bytes)
  pcm.write('RIFF')
  pcm.writeUInt32LE(36 + bytes, 4)
  pcm.write('WAVEfmt ', 8)
  pcm.writeUInt32LE(16, 16)
  pcm.writeUInt16LE(1, 20)
  pcm.writeUInt16LE(1, 22)
  pcm.writeUInt32LE(rate, 24)
  pcm.writeUInt32LE(rate * 2, 28)
  pcm.writeUInt16LE(2, 32)
  pcm.writeUInt16LE(16, 34)
  pcm.write('data', 36)
  pcm.writeUInt32LE(bytes, 40)
  for (const [i, hz] of sequence.entries()) {
    for (let j = 0; j < length; j++) {
      const phase = ((j * hz) / rate) * 2 * Math.PI
      const envelope = Math.min(1, j / 36) * (1 - j / length)
      const wave = Math.sin(phase) + 0.23 * Math.sin(phase * 3)
      pcm.writeInt16LE(Math.round(wave * envelope * 11000), 44 + 2 * (i * length + j))
    }
  }
  return pcm
}
export async function writeSounds(dest) {
  const folder = join(dest, 'audio')
  await mkdir(folder, { recursive: true })
  for (const [name, seq] of Object.entries(notes)) {
    await writeFile(
      join(folder, name + '.wav'),
      synth(seq, name === 'clear' ? 85 : seq.length === 2 ? 38 : 55),
    )
  }
}
