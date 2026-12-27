import * as T from 'three'
import { Kit, Parts, PI, sides } from './kit'
import type { Point } from './kit'
import { ground, sign, towerWindows } from './textures'
import { vehicle } from './items'
import { cityZones, isVillage, zoneAt } from '../game/course'
import { routeGantry, villageEntry, villageSection } from './village'

const metal = '#293351/#536380'
const shadow = '#15182f'
const violet = '*#ac4eff'
const cyan = '*#39e1ff'
const pink = '*#ff49c0'
const gold = '#ca571b/#ffbc33'
const white = '*#ffffec'
const length = 20

function billboard(kit: Kit, root: T.Group, b: Parts, p: Point, yaw: number, width: number, title: string, color: string) {
  const rot: Point = [0, yaw, 0]
  b.box(metal, p, [width + 0.176, width / 4 + 0.196, 0.349], 0, rot)
  kit.decal(root, sign(kit, title, color, true), [p[0] + 0.181 * Math.sin(yaw), p[1], p[2] + 0.181 * Math.cos(yaw)], width, width / 4, rot)
}

function tower(kit: Kit, root: T.Group, b: Parts, x: number, z: number, w: number, h: number, index: number) {
  const s = Math.sign(x), n = index % 3, y = h / 2 - 13
  const light = [pink, cyan, violet][n]
  b.box('#1b1742/#37336d', [x, y, z], [w, h, w])
  const tex = towerWindows(kit, n)
  kit.decal(root, tex, [x, y, z + w / 2 + 0.02], w, h)
  kit.decal(root, tex, [x - (w / 2 + 0.02) * s, y, z], w, h, [0, -s * PI / 2, 0])
  b.box(light, [x - s * w / 2, y, z + w / 2], [0.147, h, 0.152])
  for (let j = 0; j < 3; j++) {
    b.box(j === 1 ? light : metal, [x, h - 13 + j * 0.474, z], [w * (1.04 - j * 0.134), 0.44, w * (1.04 - j * 0.134)])
  }
  b.cyl(metal, [x, h - 11, z], 0.064, 0.191, 3.997)
  b.ball(pink, [x, h - 9, z], [0.144, 0.144, 0.144], undefined, 0)
}

function palm(b: Parts, x: number, z: number, h: number) {
  const tilt = Math.sign(x) * 0.672
  const crown: Point = [x + tilt, h, z]
  b.rod('#1a142d/#764451', [x, -2.6, z], crown, 0.301, 0.126, 9)
  for (let i = 0; i < 11; i++) {
    const a = i * 2.399
    const sx = Math.sin(a), sz = Math.cos(a)
    const rise = 0.81 + 0.766 * Math.sin(4.11 * i)
    const color = i % 2 ? '#0b2447/#157673' : '#1d1a40/#218582'
    const mid: Point = [crown[0] + sx * 1.213, h + rise, z + sz * 1.213]
    b.rod(color, crown, mid, 0.067, 0.291, 4)
    b.rod(color, mid, [crown[0] + sx * 2.713, h + rise - 0.931, z + sz * 2.713], 0.29, 0.016, 4)
    for (let k = 0; k < 3; k++) {
      b.rod(color, [mid[0] + 0.305 * sx * k, mid[1] - k * 0.19, mid[2] + sz * 0.305 * k],
        [mid[0] + 0.365 * sx * k + sz * 0.348, mid[1] - 0.792 - k * 0.117, mid[2] + sz * 0.365 * k + sx * 0.373], 0.166, 0, 3)
    }
  }
}

function city(kit: Kit, root: T.Group, b: Parts, variant: number) {
  for (const s of sides) {
    const n = (variant + (s === 1 ? 2 : 0)) % 4
    const color = s === 1 ? pink : cyan
    const z = n % 2 ? 3.6 : -2.42
    tower(kit, root, b, s * (17 + (n % 2) * 6), z, 7.4 + n, [34, 29, 23, 46][n], n)
    b.box('#282b53', [s * 6.05, -0.33, 0], [3.5, 0.604, length])
    b.box('#434b75', [s * 6.985, -0.047, 0], [0.247, 0.155, length])
    b.box(color, [s * 6.966, 0.037, 0], [0.08, 0.015, length])
    b.box(shadow, [s * 4.397, 0.28, 0], [0.391, 0.667, length])
    b.box(color, [s * 4.18, 0.431, 0], [0.081, 0.077, length])
    b.box(metal, [s * 4.341, 0.801, 0], [0.18, 0.113, length])
    b.box(white, [s * 4.341, 0.856, 0], [0.16, 0.038, length])
    for (let i = -8; i < 10; i += 4) {
      b.box(metal, [s * 4.32, 0.535, i], [0.361, 0.674, 0.34])
      b.box(color, [s * 4.126, 0.509, i], [0.021, 0.318, 0.279])
      b.box('#131c43', [s * 6.05, -0.021, i - 0.745], [3.5, 0.032, 0.063])
    }
    if (s < 0) {
      b.box(metal, [-8.787, 1.88, 0], [3.124, 0.743, length])
      b.box(cyan, [-7.203, 2.009, 0], [0.092, 0.105, length])
      b.box(shadow, [-8.787, -2.671, 0], [1.415, 9, 1.844])
    }
    if (n !== 1) {
      palm(b, 6.339 * s, -4.2, 4.38 + 0.75 * n)
      b.cyl('#17214b/#404671', [s * 6.504, 0.14, -4.2], 0.609, 0.546, 0.34)
      b.cyl('#100e32', [s * 6.504, 0.312, -4.2], 0.524, 0.524, 0.029)
    }
    const lampX = s * 4.914
    const atZ = n % 2 === 0 ? 4.99 : 0
    b.box(metal, [lampX, 2.62, atZ], [0.134, 5.3, 0.229])
    b.box(color, [lampX - s * 0.069, 2.783, atZ + 0.066], [0.03, 4.648, 0.115])
    b.box(metal, [s * 4.273, 5.451, atZ], [1.796, 0.172, 0.272], 0, [0, 0, -s * 0.321])
    b.box(white, [s * 3.771, 5.522, atZ], [0.753, 0.109, 0.203], 0, [0, 0, -s * 0.321])
    if (n === 1 || n === 2) {
      const label = ['SKYLINK', 'CHENNAI', 'NOVA', 'MARINA'][variant]
      b.box(metal, [s * 8.806, 2.261, 5.441], [0.378, 6.772, 0.431])
      billboard(kit, root, b, [s * 8.806, 6.456, 5.441], -s * 0.718, 6.862, label, s < 0 ? '#1560ed' : '#f23b84')
    }
  }
}

function station(kit: Kit, root: T.Group, b: Parts, variant: number) {
  b.box('#263458', [0, 7.56, 0], [23.99, 0.552, length])
  for (const s of sides) {
    b.box('#445174', [s * 7.164, 0.235, 0], [6.02, 0.834, length])
    b.box('#adbbd4', [s * 7.164, 0.669, 0], [6.02, 0.073, length])
    b.box('*#ffbf41', [s * 4.474, 0.713, 0], [0.257, 0.016, length])
    b.box(cyan, [s * 4.14, 0.446, 0], [0.032, 0.102, length])
    b.box('#172445/#627c9c', [s * 11.616, 3.21, 0], [0.237, 8.394, length])
    b.box('#1364ac', [s * 11.462, 3.284, 0], [0.184, 1.126, length])
    b.box('#19213a', [s * 2.739, 7.133, 0], [0.792, 0.591, length])
    b.box(cyan, [s * 2.739, 6.819, 0], [0.102, 0.068, length])
    for (let z = -8; z < 10; z += 5) {
      b.box(metal, [0, 7.117, z], [22.932, 0.43, 0.526])
      b.box(white, [s * 1.249, 6.829, z], [2.283, 0.149, 0.276])
      b.box(white, [s * 6.743, 6.733, z], [3.414, 0.177, 0.292])
      b.box('#1a2f57/#57759c', [s * 5.964, 3.806, z], [0.847, 6.717, 0.672])
      b.box('#1d4383', [s * 5.964, 2.832, z], [0.883, 2.802, 0.715])
      b.box('*#1e9df9', [s * 5.512, 3.115, z], [0.045, 3.299, 0.13])
      b.box('#92abc5', [s * 5.964, 1.149, z], [1.032, 0.915, 0.882])
      b.box('#5b759c', [s * 7.24, 0.708, z], [4.725, 0.014, 0.11])
      b.box('#0b1135', [s * 5.964, 3.164, z + 0.354], [0.658, 0.878, 0.068])
      for (let i = 0; i < 4; i++) b.box(i === 0 ? cyan : '#92abc5', [s * 5.964, 3.397 - i * 0.177, z + 0.394], [0.477 - 0.018 * i, 0.071, 0.04])
    }
    b.box(metal, [s * 5.239, 5.657, 0], [0.081, 2.285, 0.113])
    billboard(kit, root, b, [s * 5.61, 4.522, 0], -0.24 * s, 3.614, s < 0 ? 'CENTRAL' : 'MARINA', s < 0 ? '#006cba' : '#8636bc')
    if (s < 0 || variant === 1) {
      billboard(kit, root, b, [s * 10.838, 2.926, -1.037], -1.46 * s, 9.943,
        ['HYPER', 'CINECITY', 'EXPRESS', 'PULSE'][variant], '#ed405e')
      b.box('#3b5d98', [s * 7.931, 1.158, -0.33], [0.919, 0.196, 4.148])
      b.box('#194485', [s * 8.358, 1.581, -0.33], [0.171, 0.862, 4.148])
      for (const d of sides) b.box(shadow, [s * 7.937, 0.955, d * 1.55 - 0.33], [0.639, 0.475, 0.334])
    }
  }
  if (variant % 2 === 0) {
    b.box('#222648', [0, 5.897, 2], [4.992, 1.165, 0.521])
    kit.decal(root, sign(kit, 'M  CHENNAI'), [0, 5.897, 2.272], 4.891, 1.097)
  }
}

function tunnel(b: Parts, variant: number) {
  const neon = variant % 2 === 0 ? pink : violet
  const beam = (a: number[], d: number[], color: string, depth: number, size: number, z: number) => {
    const x = d[0] - a[0], y = d[1] - a[1]
    b.box(color, [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2, z], [Math.hypot(x, y) + 0.1, size, depth], 0, [0, 0, Math.atan2(y, x)])
  }
  for (const s of sides) {
    const points = [[s * 3.978, -0.587], [s * 5.794, 1.903], [s * 5.794, 4.8], [s * 3.609, 7.239], [0, 7.665]]
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], d = points[i]
      beam(a, d, i === 2 ? '#131433' : '#22143b', length, 0.231, 0)
      for (let z = -8; z <= 8; z += 5) {
        beam(a, d, '#302a53', 0.619, 0.594, z)
        beam(a, d, z === 2 ? cyan : neon, 0.166, 0.623, z)
      }
    }
    for (let y = 2.307; y < 4.7; y += 1.073) {
      b.box('#232047', [s * 5.462, y, 0], [0.364, 0.451, length])
      b.box(y < 3 ? cyan : neon, [s * 5.244, y, 0], [0.138, 0.106, length])
    }
    b.box(neon, [s * 4.239, 0.48, 0], [0.119, 0.159, length])
    b.box(cyan, [s * 2.288, 6.969, 0], [0.109, 0.102, length])
    for (let i = 0; i < 5; i++) {
      const z = -0.362 + i * 0.591
      b.box(white, [s * 4.798, 2.946, z], [0.079, 0.696, 0.183], 0, [0.687, 0, 0])
      b.box(white, [s * 4.798, 3.496, z], [0.079, 0.696, 0.183], 0, [-0.687, 0, 0])
    }
  }
}

function crane(b: Parts, x: number, h: number, z: number) {
  for (const s of sides) {
    b.box(gold, [x + s * 0.798, h / 2 - 3.5, z], [0.271, h + 8.8, 0.286])
    b.box(gold, [x, h + s * 0.734, z], [20.29, 0.252, 0.323])
    b.rod(shadow, [x + s * 9.113, h + 0.728, z], [x, h + 4.994, z], 0.067)
    b.rod(gold, [x + s * 0.798, h + 0.661, z], [x, h + 5, z], 0.094)
  }
  for (let j = 0; j < 12; j++) {
    b.box(gold, [x, h - j * 1.487, z], [2.138, 0.189, 0.181], 0, [0, 0, j % 2 ? 0.758 : -0.758])
    b.box(gold, [x - 9.021 + j * 1.667, h, z], [2.134, 0.173, 0.193], 0, [0, 0, j % 2 ? 0.758 : -0.758])
  }
  b.box(metal, [x + 0.887, h - 1.342, z], [2.254, 1.636, 1.361])
  b.box('#465ba2', [x + 0.887, h - 1.22, z + 0.694], [2.12, 0.91, 0.046])
  const cable = x - Math.sign(x) * 7
  b.rod(shadow, [cable, h, z], [cable, h - 5.8, z], 0.052)
  b.box(gold, [cable, h - 6.16, z], [0.576, 0.766, 0.364])
  b.ball('*#ff2c40', [x, h + 5, z], [0.206, 0.202, 0.19], undefined, 0)
}

function rooftops(kit: Kit, root: T.Group, b: Parts, variant: number) {
  for (const s of sides) {
    const n = (variant + (s === 1 ? 2 : 0)) % 4
    tower(kit, root, b, s * (17 + 2 * n), -2, 9.9, 13 + n * 3, n)
    if (n === 1) crane(b, s * 14, 12.2, 0)
    b.box(metal, [s * 5.187, -0.413, 0], [2.065, 0.787, length])
    for (let j = 0; j <= 1; j++) b.box(j ? gold : metal, [s * 4.345, 0.521 + 0.485 * j, 0], [0.107, 0.103, length])
    for (let z = -8; z < 10; z += 4) {
      b.box(gold, [s * 4.345, 0.537, z], [0.154, 1.219, 0.165])
      b.cyl('*#ff673b', [s * 4.345, 1.217, z], 0.079, 0.126, 0.209, undefined, 8)
    }
    if (n === 2 || n === 0) {
      for (let i = 0; i < 4; i++) {
        b.box(metal, [s * 6.074, 2.224, i * 3 - 7], [0.206, 5.427, 0.208])
        b.box(gold, [s * 6.074, 0.315 + i * 1.473, -2.5], [0.226, 0.149, 9.663])
        if (i) b.rod(steelColor, [s * 6.074, 0, i * 3 - 7], [s * 6.074, 4.693, i * 3 - 10], 0.087)
        b.cyl('#702e15/#e15a28', [s * 5.235, 0.822, 4.453 + i * 1.29], 0.336, 0.336, 1.643, undefined, 10)
        b.cyl(white, [s * 5.235, 0.793, 4.453 + i * 1.29], 0.345, 0.345, 0.218, undefined, 10)
      }
      billboard(kit, root, b, [s * 5.828, 2.993, -4], -s * 1.093, 5.863, 'SKYLINE', '#e2510d')
    }
  }
}
const steelColor = '#717b98'

// 'board' starts a village; the gantries mark leaving and returning to the city.
type Marker = '' | 'board' | 'to-village' | 'to-city'

function marker(index: number): Marker {
  const zone = zoneAt(index * length)
  if (isVillage(zone) && zoneAt((index - 1) * length) !== zone) return 'board'
  const next = zoneAt((index + 1) * length)
  if (!isVillage(zone) && isVillage(next)) return 'to-village'
  if (isVillage(zone) && !isVillage(next)) return 'to-city'
  return ''
}

function chunk(kit: Kit, zone: number, variant: number, mark: Marker) {
  const root = new T.Group(), b = new Parts(kit, root)
  kit.decal(root, ground(kit, zone), [0, 0, 0], 9, length + 0.013, [-PI / 2, 0, 0])
  if (zone === 0) city(kit, root, b, variant)
  if (zone === 1) station(kit, root, b, variant)
  if (zone === 2) tunnel(b, variant)
  if (zone === 3) rooftops(kit, root, b, variant)
  if (isVillage(zone)) {
    villageSection(kit, root, b, zone - cityZones, variant)
    if (mark === 'board') villageEntry(kit, root, b, zone - cityZones)
  }
  if (mark === 'to-village' || mark === 'to-city') routeGantry(kit, root, b, mark === 'to-city')
  b.finish()
  return root
}

export class Scenery {
  readonly root = new T.Group()
  private kit: Kit
  private sections = new Map<string, T.Group[]>()
  private trains: T.Group[]
  private used = new Map<string, number>()
  private rotors: T.Object3D[] = []

  constructor(kit: Kit) {
    this.kit = kit
    const express = vehicle(kit, 'train')
    this.trains = [express, express.clone(), express.clone()]
    this.root.add(...this.trains)
  }

  private add(section: T.Group) {
    this.root.add(section)
    section.traverse(part => { if (part.name === 'rotor') this.rotors.push(part) })
  }

  update(distance: number, reverse: boolean, far: number) {
    const current = Math.floor(distance / length)
    const count = Math.ceil(far / length)
    this.sections.forEach(list => list.forEach(g => { g.visible = false }))
    this.used.clear()
    // Recycle the same few themed sections around the origin at any distance.
    for (let offset = -1; offset <= count; offset++) {
      const index = current + (reverse ? -offset : offset)
      const zone = zoneAt(index * length)
      const variant = (index % 4 + 4) % 4
      const mark = marker(index)
      const key = `${zone}:${variant}:${mark}`
      let versions = this.sections.get(key)
      if (!versions) {
        versions = [chunk(this.kit, zone, variant, mark)]
        this.sections.set(key, versions)
        this.add(versions[0])
      }
      const id = this.used.get(key) ?? 0
      this.used.set(key, id + 1)
      if (id >= versions.length) {
        versions.push(versions[0].clone())
        this.add(versions[id])
      }
      const section = versions[id]
      section.visible = true
      section.position.z = distance - (index + 0.5) * length
    }
    for (const rotor of this.rotors) rotor.rotation.z = distance * 0.07
    const zone = zoneAt(distance)
    const front = 49 - (distance * 2.1 + 38) % 141
    this.trains.forEach((car, i) => {
      const z = front - i * 12.27
      car.position.set(zone === 0 ? -8.81 : 8.473, zone === 0 ? 2.251 : 0.712, z)
      car.visible = (zone === 0 || zone === 1) && zoneAt(distance - z + 5) === zone && z > -far
    })
  }
}
