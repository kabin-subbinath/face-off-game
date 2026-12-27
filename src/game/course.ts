export const laneWidth = 2.7
export const sectionLength = 240
export const villageLength = 180
// Route order. The city sections come first, then the Tirunelveli road.
export const villages = [
  { name: 'Kavalkinaru', tamil: 'காவல்கிணறு' },
  { name: 'Panagudi', tamil: 'பணகுடி' },
  { name: 'Pambankulam', tamil: 'பாம்பன்குளம்' },
  { name: 'Kalanthapanai', tamil: 'கலந்தபனை' },
  { name: 'Vadalivillai', tamil: 'வடலிவிளை' },
  { name: 'Vallioor', tamil: 'வள்ளியூர்' },
  { name: 'Tirunelveli', tamil: 'திருநெல்வேலி' },
] as const
export const cityZones = 4
export const locations: readonly string[] = ['Chennai City', 'Central Station', 'Neon Tunnel', 'Skyline Works',
  ...villages.map(v => v.name)]
const cityLength = cityZones * sectionLength
export const routeLength = cityLength + villages.length * villageLength
export const isVillage = (zone: number) => zone >= cityZones

// The route repeats forever. Zones 0-3 are the city, 4-10 the villages.
export function sectionAt(metres: number) {
  const distance = Math.max(0, metres)
  const lap = Math.floor(distance / routeLength) * routeLength
  const m = distance - lap
  const city = m < cityLength
  const size = city ? sectionLength : villageLength
  const base = city ? 0 : cityLength
  const index = Math.floor((m - base) / size)
  const start = lap + base + index * size
  return { zone: (city ? 0 : cityZones) + index, start, end: start + size }
}
export const zoneAt = (metres: number) => sectionAt(metres).zone

export const powers = ['magnet', 'shield', 'boost', 'double', 'slow'] as const
export type Power = (typeof powers)[number]
export const powerInfo = {
  magnet: { name: 'Coin magnet', color: '#ff527c', duration: 9, tip: 'Pulls in nearby coins.' },
  shield: { name: 'Shield', color: '#48deff', duration: Infinity, tip: 'Absorbs one collision.' },
  boost: { name: 'Speed boost', color: '#ffae29', duration: 5, tip: 'Blast through obstacles at high speed.' },
  double: { name: 'Double coins', color: '#bf80ff', duration: 10, tip: 'Every coin counts twice.' },
  slow: { name: 'Slow motion', color: '#54ffc5', duration: 6, tip: 'Slows the track and oncoming traffic.' },
}

// Obstacles are anchored at their leading edge. Travel factors also define
// the renderer's relative motion, so the hit volume follows the visible model.
export const obstacles = {
  barrier: { width: 2.18, length: 0.6, travel: 1, clearance: 1.04 },
  cones: { width: 1.99, length: 0.62, travel: 1, clearance: 0.79 },
  gate: { width: 2.46, length: 0.58, travel: 1, clearance: 0 },
  train: { width: 2.43, length: 12, travel: 1.46, clearance: Infinity },
  car: { width: 2.04, length: 4.25, travel: 1.22, clearance: 1.43 },
  truck: { width: 2.31, length: 6, travel: 1, clearance: Infinity },
}
export type Obstacle = keyof typeof obstacles
export type Kind = Obstacle | Power | 'coin'
export type Item = {
  kind: Kind
  at: number
  lane: number
  height: number
  taken: boolean
}
export const isObstacle = (kind: Kind): kind is Obstacle => kind in obstacles
export const frontOf = (item: Item, distance: number) =>
  (item.at - distance) * (isObstacle(item.kind) ? obstacles[item.kind].travel : 1)

function randomStream(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}

export class Course {
  readonly items: Item[] = []
  private random: () => number
  private nextRow = 54
  private row = 0
  private path = 0
  private bonus = 0

  constructor(seed: number) {
    this.random = randomStream(seed)
    this.bonus = Math.floor(this.random() * powers.length)
    for (let i = 0; i < 10; i++) this.add('coin', 0, 8 + i * 3)
    this.extend(0)
  }

  private add(kind: Kind, lane: number, at: number, height = 1.04) {
    this.items.push({ kind, at, lane, height, taken: false })
  }

  private trail(lane: number, at: number, action?: Obstacle) {
    for (let i = -3; i <= 3; i++) {
      let height = 1.04
      if (action === 'barrier' || action === 'cones') height += Math.max(0, 2.1 - i * i * 0.44)
      if (action === 'gate') height = 0.5
      this.add('coin', lane, at + i * 2.45, height)
    }
  }

  private generate() {
    const at = this.nextRow
    const zone = zoneAt(at)
    const r = this.random
    const level = Math.min(1, at / 1500)
    const lanes = [-1, 0, 1]
    const small = (): Obstacle => r() < 0.33 ? 'gate' : r() < 0.72 ? 'barrier' : 'cones'
    const large = (): Obstacle => {
      if (zone === 1 || (zone === 2 && r() < 0.68)) return 'train'
      if (zone === 3) return 'truck'
      return r() < 0.48 ? 'car' : 'truck'
    }

    // The opening teaches one action at a time. Later rows always have a
    // traversable coin trail, even when all three lanes contain obstacles.
    if (this.row < 2) {
      const kind = this.row === 0 ? 'barrier' : 'gate'
      this.add(kind, 0, at)
      this.trail(0, at, kind)
      if (this.row === 1) this.add('cones', 1, at)
    } else {
      const options = lanes.filter(lane => lane !== this.path)
      if (this.row === 2) this.path = -1
      else if (r() < 0.72) this.path = options[Math.floor(r() * options.length)]
      const blocked = lanes.filter(lane => lane !== this.path)
      if (r() < 0.5 && this.row !== 2) blocked.reverse()
      this.add(this.row === 2 ? 'truck' : r() < 0.72 ? large() : small(), blocked[0], at)
      if (r() < 0.64 + level * 0.32 || this.row === 2) this.add(r() < 0.6 ? small() : large(), blocked[1], at)
      const challenge = this.row > 3 && r() < 0.24 + level * 0.42 ? small() : undefined
      if (challenge) this.add(challenge, this.path, at)
      this.trail(this.path, at, challenge)
      if (this.row % 3 === 2) {
        this.add(powers[this.bonus++ % powers.length], this.path, at - 11, 1.2)
      }
    }
    this.row++
    this.nextRow += this.row < 4 ? 34 : 30 - 6 * level + r() * 6
  }

  extend(distance: number) {
    while (this.nextRow < distance + 122) this.generate()
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i]
      if (item.taken || item.at < distance - 18) this.items.splice(i, 1)
    }
  }
}