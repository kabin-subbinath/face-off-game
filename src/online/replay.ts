// One runner driven tick by tick from a list of timestamped inputs. The course
// comes from the shared seed and the rules are deterministic, so the browser and
// the server reach exactly the same state from the same inputs.
import { Runner, stepTime } from '../game/session'
import type { Move, Player, SoundSink } from '../game/session'
import type { Input } from './protocol'

export class Replay {
  readonly runner: Runner
  readonly inputs: Input[] = []
  tick = 0
  diedAt: number | null = null
  private applied = 0
  private readonly scores: number[] = []
  private readonly distances: number[] = []

  constructor(character: Player, seed: number, sound: SoundSink = () => {}) {
    this.runner = new Runner(character, seed, sound)
  }

  private applyDue() {
    while (this.applied < this.inputs.length && this.inputs[this.applied][0] <= this.tick) {
      this.runner.move(this.inputs[this.applied++][1])
    }
  }

  step() {
    if (this.runner.dead) return
    this.applyDue()
    this.runner.step(stepTime)
    this.distances[this.tick] = this.runner.distance
    this.scores[this.tick++] = this.runner.score
    if (this.runner.dead) this.diedAt = this.tick
  }

  advanceTo(target: number) {
    while (this.tick < target && !this.runner.dead) this.step()
  }

  // A live key press or swipe: applied now and recorded for the server.
  press(move: Move): Input {
    this.applyDue()
    const input: Input = [this.tick, move]
    this.inputs.push(input)
    this.applied++
    this.runner.move(move)
    return input
  }

  // Where this runner was after `tick` steps (or now, if not that far yet).
  distanceAt(tick: number) {
    return this.distances[Math.min(tick, this.distances.length) - 1] ?? 0
  }

  scoreAt(tick: number) {
    return this.scores[Math.min(tick, this.scores.length) - 1] ?? 0
  }
}

export function replay(character: Player, seed: number, inputs: readonly Input[], tick: number, sound?: SoundSink) {
  const copy = new Replay(character, seed, sound)
  copy.inputs.push(...inputs)
  copy.advanceTo(tick)
  return copy
}
