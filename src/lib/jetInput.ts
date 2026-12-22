import type { Run } from './jetRun'
import { ACTION_INTERVAL, applyAction, type Action, type Command } from './jetSkills'

// A 60 Hz replay can encode one edge per tick. Keep the latest tap even when
// it ends between frames, without playing a backlog of old taps after a stall.
export function createJetInput() {
  const sources = new Set<string | number>()
  let pressPending = false
  const commands: { cmd: Command; tick: number }[] = []

  return {
    set(source: string | number, down: boolean, run: Run) {
      if (!down) {
        sources.delete(source)
        return
      }
      if (sources.has(source)) return
      // A second finger can flap/jump. Continuous jets and dives stay held.
      if (!sources.size || (run.mounted && run.model !== 'drake')) pressPending = true
      sources.add(source)
    },
    get thrust() {
      return pressPending || sources.size > 0
    },
    sample(pressed: boolean) {
      if (!pressPending) return sources.size > 0
      // A release/repress between frames needs a release edge before the tap.
      if (pressed) return false
      pressPending = false
      return true
    },
    enqueue(cmd: Command, tick: number) {
      // Only two commands can fit within one action interval. Never let a
      // duplicate activation displace a distinct command.
      if (commands.length >= 2) return
      const last = commands[0]?.cmd
      if (last && last[0] === cmd[0] && last[1] === cmd[1] && last[2] === cmd[2]) return
      commands.push({ cmd, tick })
    },
    act(run: Run): Action | undefined {
      if (run.tick - run.acted < ACTION_INTERVAL) return
      while (commands.length) {
        const { cmd, tick } = commands.shift()!
        if (run.tick - tick > ACTION_INTERVAL) continue
        const action: Action = [run.tick, ...cmd]
        if (applyAction(run, action)) return action
      }
    },
    clear() {
      sources.clear()
      commands.length = 0
      pressPending = false
    },
  }
}
