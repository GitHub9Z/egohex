import { mkdir, copyFile } from 'node:fs/promises'
import { join } from 'node:path'

// Edited one-shots are bundled locally so the first pickup never waits for a network request.
export const effects = [
  'tap',
  'launch',
  'coin',
  'coin2',
  'coin3',
  'coin4',
  'coin5',
  'find',
  'charge',
  'crash',
  'clear',
]

export async function writeSounds(dest) {
  const folder = join(dest, 'audio')
  await mkdir(folder, { recursive: true })
  for (const name of effects) {
    await copyFile(new URL('./assets/effects/' + name + '.wav', import.meta.url), join(folder, name + '.wav'))
  }
}
