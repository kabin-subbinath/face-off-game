// The browser's view of an online race. Your runner reacts instantly; the other
// runner is replayed from the inputs the server relays, a moment behind.
import { audio } from '../game/audio'
import { countdown, statsOf, stepTime } from '../game/session'
import type { GameSound, GameState, Move, Phase, Player, Session } from '../game/session'
import { GRACE_SECONDS } from './protocol'
import { namesFor } from '../game/names'
import type { PlayerNames } from '../game/names'
import type { ClientMessage, Input, Result, ServerMessage } from './protocol'
import { Replay, replay } from './replay'

export type Hold = null | 'rival' | 'self' | 'resume'
type Sync = Extract<ServerMessage, { type: 'sync' }>

export class OnlineMatch implements Session {
  phase: Phase = 'countdown'
  clock = 0
  winner: Player | null = null
  result: Result | null = null
  hold: Hold = null
  holdLeft = 0 // seconds, for the overlays
  private mine: Replay
  private theirs: Replay
  private theirTick = 0
  private delay = 30 // ticks the other runner is shown behind ours
  private accumulator = 0
  private sendIn = 0
  private outbox: Input[] = []
  private audible = true
  readonly id: number
  readonly seed: number
  readonly you: Player
  names: PlayerNames // names from the server for this match; KABIN is fixed
  private readonly post: (message: ClientMessage) => void

  constructor(id: number, seed: number, you: Player, post: (message: ClientMessage) => void, names: PlayerNames = namesFor()) {
    this.id = id
    this.seed = seed
    this.you = you
    this.names = namesFor(names[1])
    this.post = post
    this.mine = new Replay(you, seed, this.sound)
    this.theirs = new Replay(you === 1 ? 2 : 1, seed)
  }

  private sound = (sound: GameSound) => { if (this.audible) audio.play(sound) }
  get runners() { return [this.mine.runner] }
  get rival() { return this.theirs.runner }
  get rivalName() { return this.names[this.theirs.runner.player] }

  move(_player: Player, move: Move) {
    const open = (this.phase === 'running' && !this.hold) || (this.phase === 'countdown' && this.clock > countdown - 0.5)
    if (!open || this.mine.runner.dead) return
    this.outbox.push(this.mine.press(move))
    this.flush()
  }

  private flush() {
    this.post({ type: 'progress', match: this.id, tick: this.mine.tick, inputs: this.outbox.splice(0, 64) })
    this.sendIn = 0.05
  }

  private follow() {
    const behind = this.mine.runner.dead ? this.theirTick : this.mine.tick - this.delay
    this.theirs.advanceTo(Math.min(this.theirTick, behind))
  }

  advance(seconds: number) {
    if (this.phase === 'results') return
    if (this.phase === 'countdown') {
      const previous = this.clock
      this.clock += seconds
      if (this.clock >= countdown) {
        this.phase = 'running'
        this.clock = 0
        this.sound('go')
      } else if (!previous || Math.floor(previous * 3 / countdown) !== Math.floor(this.clock * 3 / countdown)) {
        this.sound('tick')
      }
      return
    }
    if (this.phase === 'running') {
      if (this.hold) {
        this.holdLeft = Math.max(0, this.holdLeft - seconds)
        if (this.hold === 'resume' && !this.holdLeft) this.hold = null
        return
      }
      // Catch up after a slow frame; a long freeze is settled by the server.
      this.accumulator += Math.min(seconds, 5)
      let budget = 360
      while (this.accumulator >= stepTime && budget-- > 0 && !this.mine.runner.dead) {
        this.accumulator -= stepTime
        this.mine.step()
        this.clock += stepTime
      }
      this.follow()
      this.sendIn -= seconds
      if (this.sendIn <= 0 || this.mine.runner.dead) this.flush()
      if (this.mine.runner.dead) {
        this.phase = 'finish'
        this.clock = 0
      }
      return
    }
    const previous = this.clock
    this.clock += seconds
    this.follow()
    if (this.winner === this.you && previous < 0.38 && this.clock >= 0.38) this.sound('win')
    // Stay on the crash shot until the server has confirmed who won.
    if (this.result && this.clock >= (this.result.winner ? 2.25 : 1.65)) this.phase = 'results'
  }

  receiveRival(tick: number, inputs: Input[]) {
    this.theirs.inputs.push(...inputs)
    this.theirTick = Math.max(this.theirTick, tick)
    // Keep playback just behind what has arrived, so it stays smooth.
    const needed = Math.max(6, Math.min(360, this.mine.tick - tick + 10))
    this.delay = needed > this.delay ? needed : this.delay + (needed - this.delay) * 0.05
  }

  pause(reason: 'rival' | 'self') {
    if (this.phase === 'results' || this.result) return
    this.hold = reason
    this.holdLeft = GRACE_SECONDS
  }

  resume(delay: number) {
    if (this.result) return
    this.hold = delay > 0 ? 'resume' : null
    this.holdLeft = delay / 1000
    this.accumulator = 0
  }

  // Replace local state with the server's copy (reconnect or correction).
  sync(message: Sync) {
    this.audible = false
    for (const racer of message.runners) {
      if (racer.character === this.you) this.mine = replay(racer.character, this.seed, racer.inputs, racer.tick, this.sound)
      else {
        this.theirs = replay(racer.character, this.seed, racer.inputs, racer.tick)
        this.theirTick = racer.tick
      }
    }
    this.audible = true
    this.outbox = []
    this.accumulator = 0
    if (this.phase === 'results' || this.result) return
    const rejoined = this.phase === 'countdown' && (message.held || message.delay > 0 || this.mine.tick > 0)
    if (rejoined || (this.phase === 'finish' && !this.mine.runner.dead)) this.phase = 'running'
    if (this.phase === 'running') this.clock = this.mine.tick * stepTime
    if (message.held) this.pause('rival')
    else if (message.delay > 0 || this.hold === 'self') this.resume(message.delay)
    if (this.mine.runner.dead && this.phase === 'running') {
      this.phase = 'finish'
      this.clock = 0
    }
  }

  finish(result: Result) {
    this.result = result
    this.winner = result.winner
    this.hold = null
    if (this.phase === 'countdown' || this.phase === 'running') {
      this.phase = 'finish'
      this.clock = 0
    }
  }

  // Both scores are compared at the same moment of the race.
  standings() {
    const tick = Math.min(this.mine.tick, this.theirs.tick)
    const mine = this.mine.scoreAt(tick), theirs = this.theirs.scoreAt(tick)
    return {
      rival: this.theirs.runner.player,
      mine: this.mine.runner.score,
      theirs: this.theirs.runner.score,
      leader: mine === theirs ? null : mine > theirs ? this.you : this.theirs.runner.player,
      gap: Math.round(this.theirs.runner.distance - this.mine.distanceAt(this.theirs.tick)),
    }
  }

  snapshot(): GameState {
    return { phase: this.phase, clock: this.clock, winner: this.winner, runners: [statsOf(this.mine.runner)] }
  }
}
