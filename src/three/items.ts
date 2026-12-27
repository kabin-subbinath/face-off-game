import * as T from 'three'
import { frontOf, isObstacle, laneWidth, obstacles, powerInfo } from '../game/course'
import type { Kind, Obstacle, Power } from '../game/course'
import type { Runner } from '../game/session'
import { Kit, PI, Parts, clamp, sides } from './kit'
import { powerToken, sign } from './textures'

const navy = '#111632'
const steel = '#526381/#d8ebfc'
const glass = '*#192243/#549ac3'
const lamp = '*#fffbe5'
const orange = '#e53912/#ff8b1f'
const ice = '*#5cfaff'

function roadBlock(kit: Kit, root: T.Group, kind: 'barrier' | 'gate' | 'cones') {
  const b = new Parts(kit, root)
  if (kind === 'cones') {
    for (let i = -1; i <= 1; i++) {
      const x = i * 0.687
      b.box(navy, [x, 0.068, -0.27], [0.63, 0.136, 0.564], 0.045)
      b.box(orange, [x, 0.149, -0.27], [0.58, 0.078, 0.518], 0.025)
      b.cyl(orange, [x, 0.495, -0.27], 0.051, 0.237, 0.672)
      b.cyl(lamp, [x, 0.494, -0.27], 0.133, 0.173, 0.155)
      b.cyl(navy, [x, 0.834, -0.27], 0.039, 0.039, 0.011)
    }
  } else {
    const gate = kind === 'gate'
    const w = gate ? 2.46 : 2.18
    const y = gate ? 2.118 : 0.673
    const h = gate ? 1.575 : 0.694
    const dir = gate ? -1 : 1
    const paint = gate ? '#9a144c/#ff396c' : orange
    for (const s of sides) {
      const x = s * (w / 2 - 0.143)
      b.box(navy, [x, y / 2, -0.313], [0.181, y, 0.311], 0.04)
      b.box(paint, [x, y / 2, -0.187], [0.133, y, 0.114], 0.018)
      b.box(navy, [x, 0.084, -0.299], [0.327, 0.168, 0.598], 0.024)
      b.box('#ffcb36', [x, 0.177, -0.302], [0.297, 0.047, 0.54])
      if (gate) b.box(lamp, [x, 0.774, -0.128], [0.082, 0.738, 0.036])
    }
    b.box(navy, [0, y, -0.305], [w, h + 0.083, 0.504], 0.069)
    b.box(paint, [0, y, -0.176], [w - 0.037, h, 0.279], 0.045)
    for (const s of sides) {
      for (let j = 0; j < 3; j++) {
        b.box(lamp, [s * (w / 2 - 0.186 - j * 0.276), y, -0.034], [0.142, h * 0.92, 0.022], 0, [0, 0, s * dir * (gate ? 0.16 : 0.377)])
      }
      b.box(lamp, [s * (w * 0.5 - 0.155), y + h / 2 + 0.049, -0.229], [0.156, 0.101, 0.225], 0.036)
    }
    const scale = gate ? 1.32 : 1
    b.box(navy, [0, y, -0.046], [scale * 0.714, h - 0.034, 0.082], 0.041)
    for (const s of sides) {
      for (let j = 0; j < 2; j++) {
        b.box(gate ? '*#fff474' : ice, [s * 0.122 * scale, y + dir * (0.099 - j * 0.223) * scale, 0.003],
          [0.346 * scale, 0.112 * scale, 0.025], 0.01, [0, 0, -dir * s * 0.639])
      }
    }
  }
  b.finish()
}

export function vehicle(kit: Kit, kind: 'train' | 'truck' | 'car') {
  const root = new T.Group()
  const b = new Parts(kit, root)
  const { length: l, width: w } = obstacles[kind]
  const z = -l / 2, train = kind === 'train', car = kind === 'car'
  const h = train ? 3.23 : car ? 1.427 : 2.582
  const paint = train ? '#387cd6/#bfe2f7' : car ? '#830e40/#ff4478' : '#cd350d/#ffac32'
  const stripe = train ? ice : '*#ffdc60'
  b.box('#11142b', [0, 0.356, z], [w * 0.949, 0.496, l - 0.311], 0.118)
  if (train) {
    b.box(paint, [0, 1.785, z], [w, 2.882, l], 0.238)
    b.box('#013f98', [0, 1.395, z], [w + 0.022, 0.429, l + 0.01], 0.068)
    b.box(stripe, [0, 1.199, z], [w + 0.033, 0.105, l + 0.034], 0.044)
    b.box(steel, [0, 3.256, z], [w * 0.746, 0.191, l - 1], 0.071)
    b.box(navy, [0, 2.282, -0.118], [2.24, 1.468, 0.274], 0.126)
    b.box(glass, [0, 2.2, 0.005], [2.084, 1.102, 0.077], 0.038)
    kit.decal(root, sign(kit, 'M  CENTRAL'), [0, 2.688, 0.052], 1.223, 0.304)
    for (const s of sides) {
      for (let i = 0; i < 6; i++) {
        const door = i === 1 || i === 4
        const at = -1.33 - 1.857 * i
        if (door) b.box('#2968ac', [s * w * 0.5, 1.646, at], [0.071, 2.501, 1.728])
        b.box(navy, [s * (w / 2 + 0.036), 2.159, at], [0.052, 1.121, 1.598], 0.024)
        b.box(glass, [s * (w / 2 + 0.059), 2.159, at], [0.012, 0.997, 1.468])
        if (door) b.box('#ceddf3', [s * (w / 2 + 0.066), 1.646, at], [0.02, 2.501, 0.069])
      }
    }
  } else {
    b.box(paint, [0, car ? 0.561 : 0.899, z], [w, car ? 0.661 : 1.119, l - 0.041], 0.153)
    b.box(navy, [0, car ? 0.931 : 1.781, car ? z - 0.208 : -1.337], [w * 0.901, car ? 0.859 : 1.249, car ? 2.589 : 2.495], 0.179)
    if (car) {
      b.box(glass, [0, 1.071, -1.066], [1.695, 0.713, 0.106], 0.032, [-0.635, 0, 0])
      b.box(paint, [0, 1.362, z - 0.22], [1.828, 0.144, 2.333], 0.066)
      for (const s of sides) b.box(stripe, [s * 0.301, 0.896, -0.451], [0.129, 0.015, 0.766])
    } else {
      b.box(glass, [0, 1.794, -0.102], [1.881, 0.864, 0.069], 0.024)
      b.box(paint, [0, 2.389, -1.266], [2.22, 0.363, 2.566], 0.12)
      b.box('#52587c/#9dadc9', [0, 1.877, -4.205], [2.261, 2.457, 3.439], 0.068)
      for (let i = 0; i < 7; i++) b.box(steel, [0, 1.888, -2.707 - 0.5 * i], [2.286, 2.194, 0.121])
    }
    for (const s of sides) {
      b.box(glass, [s * (w * 0.45), car ? 1.064 : 1.749, car ? z - 0.21 : -1.322], [0.042, car ? 0.456 : 0.806, 1.935])
      b.box(paint, [s * w * 0.504, car ? 0.936 : 1.583, car ? -1.21 : -0.518], [0.241, 0.182, 0.183], 0.045)
      for (const offset of [0.838, l - 0.852]) {
        b.cyl(navy, [s * (w * 0.484 - 0.096), 0.363, -offset], 0.362, 0.362, 0.303, [0, 0, PI / 2])
        b.cyl(steel, [s * (w * 0.496 + 0.064), 0.363, -offset], 0.206, 0.206, 0.048, [0, 0, PI / 2])
      }
    }
  }
  const lightY = car ? 0.66 : 0.98
  b.box(navy, [0, lightY - 0.017, -0.079], [w * 0.935, 0.32, 0.237], 0.069)
  for (const s of sides) {
    b.box(lamp, [s * w * 0.336, lightY, 0.037], [w * 0.196, 0.124, 0.06], 0.024)
    kit.decal(root, kit.glow('#ffb73e'), [s * w * 0.336, lightY, 0.108], 1.21, 0.594, undefined, 'add')
  }
  const start = car ? 0.337 : 0.499
  b.box(steel, [0, start, -0.021], [w * 0.922, 0.127, 0.192], 0.036)
  for (let i = -1; i <= 1; i++) b.box(steel, [0, lightY + 0.075 * i, 0.045], [w * 0.374, 0.023, 0.027])
  b.box(navy, [0, start - 0.074, 0.071], [0.54, 0.166, 0.024])
  b.box(stripe, [0, start - 0.074, 0.084], [0.436, 0.088, 0.01])
  if (train) b.box(lamp, [0, h - 0.162, -0.061], [0.563, 0.106, 0.099], 0.021)
  b.finish()
  return root
}

function hazard(kit: Kit, kind: Obstacle) {
  let root = new T.Group()
  if (kind === 'car' || kind === 'train' || kind === 'truck') root = vehicle(kit, kind)
  else roadBlock(kit, root, kind)
  const { width, length } = obstacles[kind]
  kit.decal(root, kit.glow('#060718', true), [0, 0.022, -length / 2], width + 1.3, length + 1.5, [-PI / 2, 0, 0], 'alpha')
  return root
}

function pickup(kit: Kit, kind: Power) {
  const root = new T.Group()
  const tint = powerInfo[kind].color
  const b = new Parts(kit, root)
  b.cyl(tint, [0, 0, 0], 0.587, 0.587, 0.174, [PI / 2, 0, 0], 28)
  b.add(new T.TorusGeometry(0.665, 0.018, 6, 40), '*' + tint)
  b.finish()
  kit.decal(root, powerToken(kit, kind), [0, 0, 0.093], 1.153, 1.153, undefined, 'alpha')
  kit.decal(root, kit.glow(tint), [0, 0, -0.127], 2.64, 2.64, undefined, 'add')
  return root
}

function coin(kit: Kit) {
  const template = new T.Group()
  const b = new Parts(kit, template)
  b.cyl('*#e8870e', [0, 0, 0], 0.324, 0.324, 0.088, [PI / 2, 0, 0], 24)
  for (const s of sides) {
    b.add(new T.TorusGeometry(0.293, 0.043, 6, 24), '*#ffac00/#ffff99', [0, 0, s * 0.05])
    b.ball('*#ed7800/#ffe128', [0, 0, s * 0.049], [0.272, 0.272, 0.021], undefined, 0)
    b.box('*#fff793', [0, 0, s * 0.074], [0.221, 0.221, 0.014], 0, [0, 0, PI / 4])
    b.box('*#ffc600', [0, 0, s * 0.083], [0.113, 0.113, 0.012], 0, [0, 0, PI / 4])
  }
  b.finish()
  const source = template.children[0] as T.Mesh
  return new T.InstancedMesh(source.geometry, source.material, 88)
}

export class ItemView {
  private kit: Kit
  readonly root = new T.Group()
  private coins: T.InstancedMesh
  private halos: T.InstancedMesh
  private dummy = new T.Object3D()
  private groups = new Map<Kind, T.Group[]>()
  private used = new Map<Kind, number>()

  constructor(kit: Kit) {
    this.kit = kit
    this.coins = coin(kit)
    const halo = kit.material(new T.MeshBasicMaterial({ map: kit.glow('#ff9417'), transparent: true, opacity: 0.72,
      depthWrite: false, blending: T.AdditiveBlending }))
    this.halos = new T.InstancedMesh(kit.plane, halo, 88)
    for (const mesh of [this.coins, this.halos]) {
      mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      this.root.add(mesh)
    }
  }

  private next(kind: Exclude<Kind, 'coin'>) {
    let pool = this.groups.get(kind)
    if (!pool) {
      pool = [isObstacle(kind) ? hazard(this.kit, kind) : pickup(this.kit, kind)]
      this.groups.set(kind, pool)
      this.root.add(pool[0])
    }
    const used = this.used.get(kind) ?? 0
    if (used === pool.length) {
      const copy = pool[0].clone()
      pool.push(copy)
      this.root.add(copy)
    }
    this.used.set(kind, used + 1)
    pool[used].visible = true
    return pool[used]
  }

  update(runner: Runner, time: number, far: number) {
    const { dummy, coins, halos } = this
    let count = 0
    this.used.clear()
    this.groups.forEach(list => list.forEach(g => { g.visible = false }))
    for (const item of runner.track.items) {
      const front = frontOf(item, runner.distance)
      const x = laneWidth * item.lane
      if (item.taken || front > far) continue
      if (isObstacle(item.kind)) {
        if (front > -obstacles[item.kind].length - 5) this.next(item.kind).position.set(x, 0, -front)
      } else if (item.kind === 'coin') {
        if (front < -1.2) continue
        const pull = runner.timers.magnet ? clamp((12 - front) / 11) ** 2 : 0
        const y = item.height + 0.063 * Math.sin(item.at * 0.68 + time * 4)
        dummy.position.set(x + (runner.x - x) * pull, y + (runner.y + 1.14 - y) * pull, -front)
        dummy.rotation.set(-0.116, Math.sin(time * 3.55 + item.at * 0.207) * 0.988, 0)
        dummy.scale.setScalar(1)
        dummy.updateMatrix()
        coins.setMatrixAt(count, dummy.matrix)
        dummy.rotation.set(0, 0, 0)
        dummy.scale.setScalar(1.32)
        dummy.updateMatrix()
        halos.setMatrixAt(count++, dummy.matrix)
      } else if (front > -1.2) {
        const model = this.next(item.kind)
        model.position.set(x, item.height + Math.sin(time * 5.04) * 0.142, -front)
        model.rotation.set(-0.09, 0.32 * Math.cos(time * 4.03), 0.124 * Math.sin(time * 4.8))
      }
    }
    coins.count = halos.count = count
    coins.instanceMatrix.needsUpdate = halos.instanceMatrix.needsUpdate = true
  }

  dispose() { this.coins.dispose(); this.halos.dispose() }
}