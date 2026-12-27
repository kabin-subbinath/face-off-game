import { cityZones, frontOf, isObstacle, isVillage, laneWidth, powerInfo, sectionAt, villages, zoneAt } from '../game/course'
import { placeBoard } from './signs'
import { nameTag } from './opponent'
import { countdown, slideDuration } from '../game/session'
import type { Runner, Session } from '../game/session'
import { Kit, clamp, PI, sides } from './kit'
import { ground, powerToken, towerWindows } from './textures'
import { viewport } from './viewport'

function image(name: string) {
  const img = new Image()
  img.src = `/art/${name}.webp`
  return img
}

const props = { barrier: 8, gate: 9, cones: 10, car: 11, truck: 12, train: 13 }
const accents = ['#5bddff', '#b0eaff', '#ff56c6', '#ffbd39']

// Canvas compatibility path for browsers with WebGL disabled. The two atlases
// are poses captured from RunnerModel, Monster and ItemView, not photos. All
// movement, track generation, collision and scoring still use the same Session.
export class PortableView {
  private kit = new Kit()
  private runners = image('runners')
  private props = image('props')
  private skyline = image('skyline')
  private countryside = image('village')
  private ctx: CanvasRenderingContext2D
  constructor(canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!
  }

  render(match: Session) {
    const c = this.ctx, canvas = c.canvas
    const dpr = Math.min(devicePixelRatio, 1.25)
    const width = Math.floor(canvas.clientWidth * dpr), height = Math.floor(canvas.clientHeight * dpr)
    if (!width || !height) return
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    match.runners.forEach((runner, index) => {
      const { x, top, w, h } = viewport(width, height, index, match.runners.length > 1)
      c.save()
      c.translate(x, top)
      c.beginPath()
      c.rect(0, 0, w, h)
      c.clip()
      this.draw(match, runner, w, h)
      c.restore()
    })
  }

  private prop(id: number, x: number, y: number, size: number, anchor = 0.9375) {
    if (!this.props.naturalWidth) return
    this.ctx.drawImage(this.props, id % 4 * 320, Math.floor(id / 4) * 320, 320, 320, x - size / 2, y - anchor * size, size, size)
  }

  // Palms, tiled houses and fields for the village road, in the same projection.
  private countrySide(d: number, x: (lane: number, unit: number) => number, floor: (unit: number) => number, scale: (z: number) => number) {
    const c = this.ctx
    for (let j = 10; j >= -1; j--) {
      const z = 9 * j - (d % 9)
      if (z <= -5) continue
      const u = scale(z), n = Math.abs(Math.floor(d / 9) + j)
      for (const s of sides) {
        const tx = x(s * (6.4 + (n % 3) * 1.6), u), top = floor(u) - (5.6 + (n % 2)) * u
        c.strokeStyle = '#6d4b30'
        c.lineWidth = Math.max(1, 0.24 * u)
        c.beginPath()
        c.moveTo(tx, floor(u))
        c.lineTo(tx + s * 0.35 * u, top)
        c.stroke()
        c.fillStyle = n % 2 ? '#2f7d2c' : '#3f9a34'
        for (let i = 0; i < 7; i++) {
          c.beginPath()
          c.ellipse(tx + s * 0.35 * u + Math.cos(i) * u * 0.9, top + Math.sin(i) * u * 0.45, u * 1.15, u * 0.25, i * 0.9, 0, 2 * PI)
          c.fill()
        }
        if ((n + (s > 0 ? 2 : 0)) % 4 === 0) {
          const hx = x(s * 10.5, u)
          c.fillStyle = n % 8 ? '#e9d9a6' : '#8fc7dd'
          c.fillRect(hx - 1.8 * u, floor(u) - 2.4 * u, 3.6 * u, 2.4 * u)
          c.fillStyle = '#b4472c'
          c.beginPath()
          c.moveTo(hx - 2.3 * u, floor(u) - 2.3 * u)
          c.lineTo(hx, floor(u) - 3.8 * u)
          c.lineTo(hx + 2.3 * u, floor(u) - 2.3 * u)
          c.fill()
        }
      }
    }
  }

  private board(d: number, x: (lane: number, unit: number) => number, floor: (unit: number) => number, scale: (z: number) => number) {
    const section = sectionAt(d)
    for (const start of [section.end, section.start]) {
      const zone = zoneAt(start)
      const z = start + 7 - d
      if (!isVillage(zone) || z < -3 || z > 80) continue
      const { name, tamil } = villages[zone - cityZones]
      const u = scale(z), left = x(-8.9, u)
      this.ctx.fillStyle = '#9aa3ad'
      for (const at of [-8.2, -5.3]) this.ctx.fillRect(x(at, u), floor(u) - 2.2 * u, 0.2 * u, 2.2 * u)
      this.ctx.drawImage(placeBoard(this.kit, tamil, name).image as HTMLCanvasElement, left, floor(u) - 4.2 * u, 4.4 * u, 2.2 * u)
    }
  }

  private draw(match: Session, r: Runner, w: number, h: number) {
    const c = this.ctx
    const ready = match.phase === 'countdown'
    const finish = match.phase === 'finish' || match.phase === 'results'
    const t = match.clock, reverse = finish || (ready && t < countdown * 2 / 3)
    const d = ready ? (t - countdown) * 12 : r.distance
    const zone = zoneAt(d), indoor = zone === 1 || zone === 2
    const village = isVillage(zone)
    const sky = village ? this.countryside : this.skyline
    const base = Math.min(w * 0.178, h * 0.119)
    const horizon = h * 0.262, height = h * 0.603 / base
    const cameraX = reverse ? 0 : r.x * 0.616
    const scale = (z: number) => base * 8 / (8 + z)
    const x = (lane: number, unit: number) => w / 2 + (lane - cameraX) * unit
    const floor = (unit: number) => horizon + unit * height
    c.fillStyle = zone === 2 ? '#190f3a' : '#252c55'
    c.fillRect(0, 0, w, h)
    if (!indoor && sky.naturalWidth) {
      const sw = Math.max(w, h * 1.64)
      c.drawImage(sky, (w - sw) / 2, -0.63 * h, sw, 1.65 * h)
    }
    if (village) {
      c.fillStyle = '#5a9a37'
      c.fillRect(0, horizon + h * 0.03, w, h)
      this.countrySide(d, x, floor, scale)
      this.board(d, x, floor, scale)
    } else for (let j = 11; j >= -1; j--) {
      const z = 8 * j - (d % 8)
      if (z <= -5) continue
      const u = scale(z)
      if (indoor) {
        c.strokeStyle = zone === 2 && j % 2 ? '#5cfaff' : accents[zone]
        c.lineWidth = Math.max(1, 0.121 * u)
        c.strokeRect(x(-5.6, u), floor(u) - 8.3 * u, 11.2 * u, 8.3 * u)
        if (zone === 1) for (const s of sides) {
          c.fillStyle = '#445c86'
          c.fillRect(x(5.734 * s - 0.362, u), floor(u) - 8.4 * u, 0.724 * u, 8.4 * u)
        }
      } else for (const s of sides) {
        const n = Math.abs(Math.floor(d / 8) + j + s) % 3
        const tex = towerWindows(this.kit, n).image as HTMLCanvasElement
        const tx = x((9 + n * 3) * s - (s < 0 ? 6 : 0), u)
        c.globalAlpha = clamp(1 - z / 108)
        c.drawImage(tex, tx, floor(u) - u * (zone === 3 ? n + 1 : 11 + n * 5), 6 * u, 25 * u)
        c.globalAlpha = 1
        c.fillStyle = '#16214b'
        c.fillRect(x(4.813 * s, u), floor(u) - u * 5.15, 0.132 * u, 5.15 * u)
        c.fillStyle = s < 0 ? '#5feeff' : '#ff86d6'
        c.fillRect(x(4.813 * s, u), floor(u) - u * 5.15, -s * u * 1.33, 0.123 * u)
      }
    }
    // Project horizontal slices of the same road texture as the 3D chunks.
    const road = ground(this.kit, zone).image as HTMLCanvasElement
    const start = Math.floor(floor(scale(90)))
    const slice = Math.max(2, Math.ceil(h / 220))
    for (let py = start; py < h; py += slice) {
      const u = (py - horizon) / height
      const distance = 8 * (base / u - 1)
      const source = ((d + distance + 80) * 64) % road.height
      const pixels = clamp(512 * base * slice / (height * u * u), 1, road.height * 0.07)
      c.drawImage(road, 0, clamp(road.height - source, 0, road.height - pixels), road.width, pixels,
        x(-4.5, u), py, 9 * u, slice + 0.6)
    }
    for (const s of sides) {
      c.strokeStyle = village ? '#e8b93a' : s === -1 ? accents[zone] : '#ff71b3'
      c.lineWidth = Math.max(2, 0.057 * base)
      c.beginPath()
      c.moveTo(x(4.293 * s, scale(90)), start)
      c.lineTo(x(4.293 * s, scale(-2)), floor(scale(-2)))
      c.stroke()
    }
    if (reverse) {
      const size = Math.min(w * 1.36, h * 0.997)
      if (ready || r.dead) this.prop(Math.floor(t * 7.614) % 8, w / 2, h * 0.7, size, 0.868)
    } else {
      const ordered = [...r.track.items].sort((a, b) => frontOf(b, r.distance) - frontOf(a, r.distance))
      for (const item of ordered) {
        const front = frontOf(item, r.distance)
        if (front < -0.932 || front > 90 || item.taken) continue
        const u = scale(front)
        const magnet = r.timers.magnet && item.kind === 'coin' ? clamp(1 - (front - 1) / 11) ** 2 : 0
        const posX = x(item.lane * laneWidth * (1 - magnet) + magnet * r.x, u)
        const posY = floor(u) - u * (item.height * (1 - magnet) + magnet * (r.y + 1))
        if (isObstacle(item.kind)) {
          this.prop(props[item.kind], posX, floor(u), u * 4)
        } else if (item.kind === 'coin') {
          const radius = u * 0.347
          const spin = 0.788 + 0.211 * Math.sin(t * 7.5 + item.at * 0.195)
          c.fillStyle = '#ffac08'
          c.lineWidth = radius * 0.187
          c.strokeStyle = '#ffef75'
          c.beginPath()
          c.ellipse(posX, posY, radius * spin, radius, 0, 0, 2 * PI)
          c.fill()
          c.stroke()
          c.fillStyle = '#fff9b6'
          c.fillRect(posX - radius * 0.23, posY - radius * 0.38, radius * 0.46, radius * 0.76)
        } else {
          const texture = powerToken(this.kit, item.kind).image as HTMLCanvasElement
          c.shadowColor = powerInfo[item.kind].color
          c.shadowBlur = u * 0.49
          c.drawImage(texture, posX - u * 0.613, posY - u * (0.61 + Math.sin(t * 6) * 0.143), u * 1.226, u * 1.226)
          c.shadowBlur = 0
        }
      }
    }
    // The next village board is visible while still approaching from the city.
    if (!village && !reverse) this.board(d, x, floor, scale)
    const them = match.rival
    if (them && !finish) {
      const gap = them.distance - r.distance
      if (gap > -4 && gap < 70) {
        const unit = scale(gap)
        const shift = Math.abs(them.x - r.x) < 1 && Math.abs(gap) < 2 ? (them.player === 1 ? -1.3 : 1.3) : 0
        let pose = 1 + Math.floor(them.stride * 4 / PI) % 8
        if (them.jump) pose = 17 + Math.floor(them.jump * 5)
        if (them.slide) pose = 23
        if (them.player === 2) pose += 32
        const tx = x(them.x + shift, unit), ty = floor(unit) - them.y * unit
        c.globalAlpha = gap < -0.6 ? 0.45 : 1
        c.drawImage(this.runners, (pose % 8) * 192, Math.floor(pose / 8) * 256, 192, 256, tx - unit * 1.26, ty - unit * 2.9, 2.52 * unit, 3.36 * unit)
        c.globalAlpha = 1
        c.drawImage(nameTag(this.kit, them.player, match.rivalName).image as HTMLCanvasElement, tx - unit * 0.8, ty - unit * 3.35, unit * 1.6, unit * 0.45)
      }
    }
    const u = reverse ? Math.min(w * 0.283, h * 0.165) : base
    const actorX = reverse ? w / 2 : x(r.x, u), feet = floor(base)
    const actorY = feet - (finish ? 0 : r.y) * u
    c.fillStyle = '#06032296'
    c.beginPath()
    c.ellipse(actorX, feet, u * 0.759, u * 0.175, 0, 0, PI * 2)
    c.fill()
    if (!finish && (r.timers.boost || r.timers.shield || r.immune)) {
      c.strokeStyle = r.timers.boost ? '#ffaa00' : '#53faff'
      c.fillStyle = r.timers.boost ? '#ff770020' : '#299cff33'
      c.lineWidth = Math.max(2, u * 0.047)
      c.beginPath()
      c.ellipse(actorX, actorY - u * 1.25, u * 1.08, u * 1.42, 0, 0, 2 * PI)
      c.fill()
      c.stroke()
    }
    if (!this.runners.naturalWidth) return
    let frame = reverse ? 9 + Math.floor(t * 17) % 8 : 1 + Math.floor(r.stride * 4 / PI) % 8
    if (r.jump) frame = 17 + Math.floor(r.jump * 5)
    if (r.slide) frame = r.slide > slideDuration - 0.091 ? 22 : 23
    if (finish) frame = r.dead ? 24 + Math.min(3, Math.floor(t * 7)) : 28 + Math.floor(t * 6.3) % 4
    if (r.player === 2) frame += 32
    c.drawImage(this.runners, (frame % 8) * 192, Math.floor(frame / 8) * 256, 192, 256,
      actorX - u * 1.26, actorY - u * 2.9, 2.52 * u, 3.36 * u)
  }

  dispose() { this.kit.dispose() }
}