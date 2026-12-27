import { Course, frontOf, isObstacle, laneWidth, obstacles, powerInfo, powers, zoneAt } from './course'
import type { Item, Obstacle, Power } from './course'

export type Player = 1 | 2
export type Mode = 'solo' | 'versus'
export type Move = 'left' | 'right' | 'jump' | 'slide'
export type GameSound = Move | 'coin' | 'power' | 'smash' | 'crash' | 'win' | 'go' | 'tick' | 'zone'
export type Phase = 'countdown' | 'running' | 'finish' | 'results'
export type Timers = Record<Power, number>
export type SoundSink = (sound: GameSound) => void

export const stepTime = 1 / 120
export const jumpDuration = 0.87
export const slideDuration = 0.82
export const countdown = 2.76

// 1 - e^-x using only + - * /. Math.exp may differ by an ulp between browser
// engines, and online play replays the same inputs on phones and the server.
function approach(x: number) {
  const r = -Math.min(x, 40) / 32
  let term = 1, decay = 1
  for (let i = 1; i <= 12; i++) {
    term *= r / i
    decay += term
  }
  for (let i = 0; i < 5; i++) decay *= decay
  return 1 - decay
}

export class Runner {
  readonly player: Player
  readonly track: Course
  private readonly sound: SoundSink
  lane = 0
  x = 0
  y = 0
  lean = 0
  jump = 0
  slide = 0
  stride = 0
  distance = 0
  coins = 0
  speed = 12
  dead = false
  hit: Obstacle | null = null
  immune = 0
  coinFlash = 0
  smashFlash = 0
  powerFlash = 0
  lastPower: Power | null = null
  zoneFlash = 0
  timers: Timers = { magnet: 0, shield: 0, boost: 0, double: 0, slow: 0 }

  constructor(player: Player, seed: number, sound: SoundSink) {
    this.player = player
    this.track = new Course(seed)
    this.sound = sound
  }

  get score() { return Math.floor(this.distance * 10) + this.coins * 25 }

  move(move: Move) {
    if (this.dead) return
    if (move === 'left' || move === 'right') {
      const target = this.lane + (move === 'right' ? 1 : -1)
      if (Math.abs(target) > 1) return
      this.lane = target
    } else if (move === 'jump') {
      if (this.jump > 0) return
      this.slide = 0
      this.jump = 0.001
    } else {
      this.slide = slideDuration
      this.jump = 0
    }
    this.sound(move)
  }

  private collide(item: Item, kind: Obstacle, front: number) {
    const shape = obstacles[kind]
    if (front > 0.21 || front < -shape.length - 0.21) return
    if (Math.abs(this.x - item.lane * laneWidth) > shape.width * 0.5 + 0.26) return
    if (kind === 'gate' ? this.slide > 0 && this.y < 0.25 : this.y > shape.clearance) return
    if (this.immune > 0 || this.timers.boost || this.timers.shield) {
      if (!this.timers.boost && this.immune <= 0) {
        this.timers.shield = 0
        this.immune = 1.25
      }
      item.taken = true
      this.smashFlash = 0.35
      this.sound('smash')
      return
    }
    this.hit = kind
    this.dead = true
    // Remove the colliding mesh for the reverse-angle capture shot.
    item.taken = true
    this.sound('crash')
  }

  private collect(item: Item, kind: Power | 'coin') {
    item.taken = true
    if (kind === 'coin') {
      this.coins += this.timers.double > 0 ? 2 : 1
      this.coinFlash = 0.19
      this.sound('coin')
    } else {
      this.timers[kind] = powerInfo[kind].duration
      this.lastPower = kind
      this.powerFlash = 1.2
      this.sound('power')
    }
  }

  step(dt: number) {
    if (this.dead) return
    this.immune = Math.max(0, this.immune - dt)
    this.coinFlash = Math.max(0, this.coinFlash - dt)
    this.powerFlash = Math.max(0, this.powerFlash - dt)
    this.smashFlash = Math.max(0, this.smashFlash - dt)
    this.zoneFlash = Math.max(0, this.zoneFlash - dt)
    for (const p of powers) this.timers[p] = Math.max(0, this.timers[p] - dt)

    const zone = zoneAt(this.distance)
    const base = 12 + 13 * approach(this.distance / 1030)
    this.speed = base * (this.timers.boost ? 1.58 : 1) * (this.timers.slow ? 0.57 : 1)
    this.distance += this.speed * dt
    this.stride += dt * (10.4 + this.speed * 0.33)
    if (zone !== zoneAt(this.distance)) {
      this.zoneFlash = 1.85
      this.sound('zone')
    }
    const deltaX = this.lane * laneWidth - this.x
    const lateral = Math.sign(deltaX) * Math.min(Math.abs(deltaX), 16.8 * dt)
    this.x += lateral
    this.lean += (lateral / dt / 16.8 - this.lean) * dt * 15

    this.slide = Math.max(0, this.slide - dt)
    if (this.jump) {
      this.jump += dt / jumpDuration
      if (this.jump >= 1) this.jump = 0
      this.y = 9.5 * this.jump * (1 - this.jump)
    } else this.y = Math.max(0, this.y - dt * 25)

    this.track.extend(this.distance)
    for (const item of this.track.items) {
      const front = frontOf(item, this.distance)
      if (front > 1.1 || item.taken) continue
      if (isObstacle(item.kind)) {
        this.collide(item, item.kind, front)
        if (this.dead) break
      } else if (front > -0.65) {
        const magnet = item.kind === 'coin' && this.timers.magnet > 0
        const height = this.y + (this.slide ? 0.54 : 1.05)
        if (magnet || (Math.abs(this.x - item.lane * laneWidth) < 0.92 && Math.abs(item.height - height) < 1.23)) {
          this.collect(item, item.kind)
        }
      }
    }
  }
}

export type Stats = {
  player: Player
  lane: number
  score: number
  distance: number
  coins: number
  dead: boolean
  zone: number
  zoneFlash: number
  coinFlash: number
  powerFlash: number
  lastPower: Power | null
  timers: Timers
}
export type GameState = {
  phase: Phase
  clock: number
  winner: Player | null
  runners: Stats[]
}

export function statsOf(r: Runner): Stats {
  return {
    player: r.player, lane: r.lane, score: r.score, distance: Math.floor(r.distance), coins: r.coins,
    zone: zoneAt(r.distance), dead: r.dead, timers: { ...r.timers }, zoneFlash: r.zoneFlash,
    lastPower: r.lastPower, powerFlash: r.powerFlash, coinFlash: r.coinFlash,
  }
}

// Local keyboard/touch input and the Three.js view depend only on this boundary.
// A networked session would own its own input transport and synchronization.
export interface Session {
  readonly runners: readonly Runner[]
  // The other racer in an online match, drawn inside the local runner's view.
  readonly rival?: Runner
  readonly rivalName?: string
  readonly phase: Phase
  readonly clock: number
  readonly winner: Player | null
  move(player: Player, move: Move): void
  advance(seconds: number): void
  snapshot(): GameState
}

export class LocalMatch implements Session {
  readonly runners: Runner[]
  phase: Phase = 'countdown'
  clock = 0
  winner: Player | null = null
  private accumulator = 0
  private readonly sound: SoundSink

  constructor(mode: Mode, player: Player, sound: SoundSink, seed = Math.floor(Math.random() * 4294967296)) {
    this.sound = sound
    this.runners = mode === 'solo'
      ? [new Runner(player, seed, sound)]
      : [new Runner(1, seed, sound), new Runner(2, seed, sound)]
  }

  move(player: Player, move: Move) {
    if (this.phase === 'running' || (this.phase === 'countdown' && this.clock > countdown - 0.5)) {
      this.runners.find(r => r.player === player)?.move(move)
    }
  }

  advance(seconds: number) {
    if (this.phase === 'results') return
    // Fixed steps prevent tunnelling through thin obstacles on slower phones.
    this.accumulator += Math.min(seconds, 0.2)
    while (this.accumulator >= stepTime) {
      this.accumulator -= stepTime
      this.tick()
    }
  }

  private tick() {
    const previous = this.clock
    this.clock += stepTime
    if (this.phase === 'countdown') {
      if (this.clock >= countdown) {
        this.phase = 'running'
        this.clock = 0
        this.sound('go')
      } else if (!previous || Math.floor(previous * 3 / countdown) !== Math.floor(this.clock * 3 / countdown)) {
        this.sound('tick')
      }
    } else if (this.phase === 'running') {
      // Resolve both inputs for the same tick before deciding a win or tie.
      for (const r of this.runners) r.step(stepTime)
      if (this.runners.some(r => r.dead)) {
        this.phase = 'finish'
        this.clock = 0
        this.winner = this.runners.find(r => !r.dead)?.player ?? null
      }
    } else if (this.phase === 'finish') {
      if (this.winner && previous < 0.38 && this.clock >= 0.38) this.sound('win')
      if (this.clock >= (this.winner ? 2.25 : 1.65)) {
        this.phase = 'results'
        this.accumulator = 0
      }
    }
  }

  snapshot(): GameState {
    return {
      phase: this.phase, clock: this.clock, winner: this.winner,
      runners: this.runners.map(statsOf),
    }
  }
}