import * as T from 'three'
import { Kit, Parts, PI, sides, group } from './kit'
import type { Point } from './kit'
import { highwaySign, placeBoard, shopSign } from './signs'
import { villages } from '../game/course'

// South Tirunelveli countryside, built in the same 20 m sections as the city.
// Local +z points back toward the runner; the road spans x = -4.5..4.5.

type Side = -1 | 1

const concrete = '#8e8a82/#bdb8ad'
const trunk = '#4e3524/#80603f'
const leafA = '#1f6b2a/#4fae3f'
const leafB = '#2a7a22/#73bd3a'
const soil = '#8c4e2b'
const tile = '#8f3320/#c9582f'
const steel = '#6d7480/#b9c0ca'
const walls = ['#e9d9a6', '#77b7d6', '#eea2a0', '#f4f1e6', '#8fcf9d', '#f0bc62']
const length = 20

function ground(b: Parts, s: Side) {
  b.box('#b5683d', [s * 5.02, -0.075, 0], [1.05, 0.1, length])
  b.box('#4f8f33', [s * 24.9, -0.16, 0], [38.8, 0.1, length])
  // Paddy plots separated by mud bunds.
  const plots: [number, number, string][] = [[5.6, 10.9, '#6fae35'], [11.2, 18.8, '#86bf3c'], [19.1, 29.6, '#5a9b31']]
  for (const [from, to, tint] of plots) {
    b.box(tint, [s * (from + to) / 2, -0.11, 0], [to - from, 0.08, length - 0.3])
    b.box(soil, [s * (to + 0.15), -0.05, 0], [0.26, 0.12, length])
  }
  b.box(soil, [s * 17.5, -0.05, -9.9], [24, 0.12, 0.24])
}

function paddy(b: Parts, s: Side) {
  const tuft = new T.ConeGeometry(0.17, 0.5, 4)
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 13; i++) {
      const x = s * (6.3 + row * 0.95 + 0.17 * Math.sin(i * 7.1 + row))
      const z = -9.3 + i * 1.5 + 0.3 * Math.sin(row * 5.7 + i)
      b.add(tuft, (i + row) % 3 ? '#4c8f24/#b6e25a' : '#3f7f1f/#d6e66c', [x, 0.13, z], [0, i, 0.12 * Math.sin(i + row)])
    }
  }
}

function coconut(b: Parts, x: number, z: number, h: number) {
  const lean = Math.sign(x) * 0.7
  const mid: Point = [x + lean * 0.3, h * 0.55, z]
  const top: Point = [x + lean, h, z]
  b.rod(trunk, [x, -0.2, z], mid, 0.24, 0.17, 7).rod(trunk, mid, top, 0.17, 0.12, 7)
  for (let i = 0; i < 9; i++) {
    const a = i * 0.698 + x
    const sx = Math.sin(a), sz = Math.cos(a)
    const elbow: Point = [top[0] + sx * 1.25, h + 0.55 + 0.3 * Math.sin(i * 2.3), z + sz * 1.25]
    const tip: Point = [top[0] + sx * 2.65, h - 0.55 - 0.35 * (i % 3), z + sz * 2.65]
    b.rod(i % 2 ? leafA : leafB, top, elbow, 0.07, 0.32, 4)
    b.rod(i % 2 ? leafA : leafB, elbow, tip, 0.32, 0.02, 4)
  }
  for (let i = 0; i < 4; i++) {
    b.ball('#5b6e1e/#b7a53a', [top[0] + Math.sin(i * 1.7) * 0.25, h - 0.28, z + Math.cos(i * 1.7) * 0.25], [0.19, 0.23, 0.19], undefined, 0)
  }
}

// Palmyra: the tall, straight fan palm of the Tirunelveli plains.
function palmyra(b: Parts, x: number, z: number, h: number) {
  b.rod('#2e2620/#5d4a39', [x, -0.2, z], [x, h, z], 0.3, 0.19, 8)
  for (let i = 1; i < 6; i++) b.cyl('#241d18', [x, h * i / 6.4, z], 0.27 - i * 0.012, 0.27 - i * 0.012, 0.09, undefined, 8)
  const fan = new T.ConeGeometry(0.62, 1.55, 7)
  const up = new T.Vector3(0, 1, 0)
  for (let i = 0; i < 16; i++) {
    const a = i * 2.399, lift = -0.55 + (i % 4) * 0.48
    const dir = new T.Vector3(Math.sin(a) * Math.cos(lift), Math.sin(lift), Math.cos(a) * Math.cos(lift))
    // Apex points back to the crown, giving each leaf a flat round fan.
    const turn = new T.Quaternion().setFromUnitVectors(up, dir.clone().negate())
    b.add(fan, i % 2 ? '#24572d/#4f8f45' : '#335f25/#769c3d', [x + dir.x * 1.05, h + 0.2 + dir.y * 1.05, z + dir.z * 1.05], turn, [1, 1, 0.16])
  }
  b.ball('#2d4a22', [x, h + 0.15, z], [0.48, 0.55, 0.48], undefined, 0)
  for (let i = 0; i < 3; i++) b.ball('#1d1424', [x + Math.sin(i * 2.1) * 0.3, h - 0.3, z + Math.cos(i * 2.1) * 0.3], [0.2, 0.22, 0.2], undefined, 0)
}

function banana(b: Parts, x: number, z: number) {
  b.cyl('#587a2c/#9bb84a', [x, 0.8, z], 0.11, 0.18, 1.7, undefined, 7)
  const forward = new T.Vector3(0, 0, 1)
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + z, lift = i % 2 ? 0.95 : 0.45
    const dir = new T.Vector3(Math.sin(a) * Math.cos(lift), Math.sin(lift), Math.cos(a) * Math.cos(lift))
    const turn = new T.Quaternion().setFromUnitVectors(forward, dir)
    b.add(new T.SphereGeometry(1, 8, 6), i % 2 ? '#3f8f2b/#86c842' : '#2f7d28/#69b63a',
      [x + dir.x * 0.72, 1.65 + dir.y * 0.72, z + dir.z * 0.72], turn, [0.29, 0.055, 0.86])
  }
  b.ball('#7a9d23/#d9c944', [x + 0.17, 1.38, z + 0.12], [0.16, 0.27, 0.16], undefined, 0)
}

function bush(b: Parts, x: number, z: number, r: number) {
  b.ball('#2b6a2a/#5c9e3c', [x, r * 0.55, z], [r, r * 0.8, r], undefined, 0)
}

// Small house with a Mangalore-tile roof and a pillared thinnai facing the road.
function house(b: Parts, s: Side, x: number, z: number, wall: string) {
  const cx = s * x, front = cx - s * 1.6
  b.box('#8b6f5d', [cx - s * 0.3, 0.14, z], [3.9, 0.28, 4.4])
  b.box(wall, [cx, 1.45, z], [3.2, 2.35, 4])
  for (const half of [-1, 1]) b.box(tile, [cx + half * 0.92, 3.16, z], [2.22, 0.16, 4.5], 0, [0, 0, -half * 0.54])
  b.cyl('#7c2d1c', [cx, 3.76, z], 0.13, 0.13, 4.55, [PI / 2, 0, 0], 8)
  const gable = new T.CylinderGeometry(1.85, 1.85, 3.98, 3)
  b.add(gable, wall, [cx, 2.91, z], new T.Quaternion().setFromEuler(new T.Euler(-PI / 2, 0, 0)), [1, 1, 0.42])
  b.box('#1f5874', [front - s * 0.02, 1.05, z], [0.07, 1.6, 0.86])
  for (const dz of [-1.25, 1.25]) {
    b.box('#f6f0dc', [front - s * 0.01, 1.55, z + dz], [0.05, 0.86, 0.82])
    b.box('#274b3a', [front - s * 0.04, 1.55, z + dz], [0.04, 0.68, 0.64])
    b.box('#f6f0dc', [front - s * 0.065, 1.55, z + dz], [0.02, 0.68, 0.05])
  }
  // Porch roof on two pillars over the raised thinnai seat.
  b.box(tile, [front - s * 0.62, 2.35, z], [1.45, 0.11, 4.3], 0, [0, 0, s * 0.27])
  for (const dz of [-1.82, 1.82]) b.cyl('#f4ead2', [front - s * 1.14, 1.18, z + dz], 0.1, 0.13, 1.95, undefined, 8)
  b.box('#a9432e', [front - s * 0.45, 0.48, z - 1.2], [0.66, 0.4, 1.25])
}

function hut(b: Parts, x: number, z: number) {
  b.cyl('#b98a58/#d9ad77', [x, 0.85, z], 1.35, 1.35, 1.7, undefined, 12)
  b.cyl('#7d5a2a/#cfa558', [x, 2.45, z], 0.05, 2.05, 1.65, undefined, 12)
  b.box('#3b2414', [x - Math.sign(x) * 1.33, 0.66, z], [0.14, 1.3, 0.7])
}

// Open-fronted roadside shop. The sign turns toward the oncoming runner.
function shop(kit: Kit, root: T.Group, b: Parts, s: Side, z: number, tamil: string, name: string, color: string, goods: 'tea' | 'fruit' | 'sweets') {
  const x = s * 7.6
  b.box('#8b6f5d', [x, 0.09, z], [3, 0.18, 3.8])
  b.box('#e8dcc0', [x + s * 1.15, 1.45, z], [0.3, 2.6, 3.4])
  for (const dz of [-1.62, 1.62]) {
    b.box('#d9cba8', [x + s * 0.35, 1.45, z + dz], [1.8, 2.6, 0.18])
    b.box('#5b3a22', [x - s * 1.18, 1.3, z + dz], [0.13, 2.45, 0.13])
  }
  b.box('#3f6a8e', [x - s * 0.55, 0.66, z], [0.7, 0.98, 3])
  b.box('#c9a46a', [x - s * 0.57, 1.18, z], [0.82, 0.08, 3.12])
  for (let i = 0; i < 6; i++) {
    b.box(i % 2 ? '#f4efe2' : color, [x - s * 1.05, 2.6, z - 1.5 + i * 0.6], [1.5, 0.08, 0.6], 0, [0, 0, s * 0.24])
  }
  for (let i = 0; i < 7; i++) {
    const dz = z - 1.25 + i * 0.42
    if (goods === 'sweets') b.box(i % 2 ? '#c96a12/#f2a127' : '#8a3a10/#c26a20', [x - s * 0.58, 1.33, dz], [0.42, 0.22, 0.34], 0.04)
    else if (goods === 'fruit') b.ball(i % 2 ? '#e8871b/#ffc33b' : '#4e8b25/#a6cf45', [x - s * 0.58, 1.38, dz], [0.18, 0.18, 0.18], undefined, 0)
    else b.cyl(i % 2 ? '#c8e4ec' : '#e3b266', [x - s * 0.58, 1.4, dz], 0.11, 0.11, 0.34, undefined, 8)
  }
  if (goods !== 'sweets') for (const dz of [-1.1, 1.1]) {
    b.rod('#7b6a3b', [x - s * 1.25, 2.55, z + dz], [x - s * 1.25, 1.75, z + dz], 0.025)
    for (let i = 0; i < 5; i++) b.ball('#c9a31d/#f6df4c', [x - s * 1.25 + Math.sin(i * 2.2) * 0.1, 2.05 - i * 0.09, z + dz + Math.cos(i * 2.2) * 0.1], [0.08, 0.17, 0.08], undefined, 0)
  }
  b.box('#6c4527', [s * 5.55, 0.5, z + 1.6], [0.45, 0.1, 1.2]).box('#4a2e1a', [s * 5.55, 0.24, z + 1.6], [0.35, 0.42, 1])
  const yaw = -s * 0.92
  const at: Point = [x - s * 1.15, 3.35, z + 0.3]
  b.box('#20252b', at, [2.86, 1.14, 0.12], 0, [0, yaw, 0])
  kit.decal(root, shopSign(kit, tamil, name, color), [at[0] + Math.sin(yaw) * 0.07, at[1], at[2] + Math.cos(yaw) * 0.07], 2.72, 1.02, [0, yaw, 0])
}

function busStop(kit: Kit, root: T.Group, b: Parts, s: Side, z: number, name: string) {
  const x = s * 7
  b.box(concrete, [x, 0.12, z], [2.5, 0.24, 5])
  b.box('#e7c76b', [x + s * 0.95, 1.5, z], [0.22, 2.55, 4.6])
  b.box('#b5432f', [x - s * 0.05, 2.95, z], [2.55, 0.2, 5.1])
  for (const dz of [-2.2, 2.2]) b.cyl('#e7e2d5', [x - s * 0.95, 1.5, z + dz], 0.11, 0.11, 2.8, undefined, 8)
  b.box('#6f4a2f', [x + s * 0.55, 0.72, z], [0.6, 0.12, 3.7]).box(concrete, [x + s * 0.55, 0.42, z], [0.35, 0.5, 3.3])
  const yaw = -s * 0.85
  const at: Point = [x - s * 1.1, 3.55, z + 1.4]
  b.box('#20252b', at, [2.64, 1.02, 0.11], 0, [0, yaw, 0])
  kit.decal(root, shopSign(kit, 'பேருந்து நிறுத்தம்', name.toUpperCase() + ' BUS STOP', '#0d5ea8'),
    [at[0] + Math.sin(yaw) * 0.065, at[1], at[2] + Math.cos(yaw) * 0.065], 2.52, 0.94, [0, yaw, 0])
}

function autoRickshaw(b: Parts, x: number, z: number) {
  b.box('#e0a800/#ffd21f', [x, 0.78, z], [1.25, 0.72, 2.05], 0.16)
  b.box('#141414/#33332f', [x, 1.77, z - 0.2], [1.24, 0.26, 1.7], 0.11)
  for (const dx of [-0.57, 0.57]) for (const dz of [-0.95, 0.5]) b.box('#1b1b1b', [x + dx, 1.38, z + dz], [0.08, 0.66, 0.08])
  b.box('#1b2a38', [x, 1.36, z + 0.66], [1.02, 0.52, 0.06])
  b.ball('*#fff6c4', [x, 0.82, z + 1.05], [0.12, 0.12, 0.07], undefined, 0)
  for (const [dx, dz] of [[-0.6, -0.65], [0.6, -0.65], [0, 0.83]]) b.cyl('#151515', [x + dx, 0.32, z + dz], 0.31, 0.31, 0.17, [0, 0, PI / 2], 10)
}

function well(b: Parts, x: number, z: number) {
  b.add(new T.CylinderGeometry(1.45, 1.55, 0.9, 16, 1, true), '#8a8172/#c8bda6', [x, 0.45, z])
  b.add(new T.TorusGeometry(1.45, 0.17, 6, 20), '#b9ae97', [x, 0.92, z], [PI / 2, 0, 0])
  b.cyl('#1c4a55', [x, 0.5, z], 1.4, 1.4, 0.05, undefined, 16)
  for (const dx of [-1.45, 1.45]) b.box('#6d5138', [x + dx, 1.7, z], [0.18, 1.75, 0.18])
  b.box('#6d5138', [x, 2.6, z], [3.2, 0.16, 0.16])
  b.add(new T.TorusGeometry(0.24, 0.05, 6, 14), '#3a3a3a', [x, 2.3, z])
  b.rod('#d6c28a', [x, 2.08, z], [x, 1.1, z], 0.025)
  b.cyl(steel, [x, 1.05, z], 0.2, 0.15, 0.28, undefined, 9)
}

function pond(b: Parts, s: Side) {
  b.box('#2b7f8f/#56b9c4', [s * 11.2, -0.035, 0], [9.6, 0.09, 16])
  for (let i = 0; i < 3; i++) {
    b.box(i % 2 ? '#a89f8b' : '#c4bba5', [s * (6.55 - i * 0.28), 0.13 - i * 0.07, 0], [0.34, 0.16, 15.6 - i])
  }
  for (const z of [-8.15, 8.15]) b.box(concrete, [s * 11.2, 0.05, z], [10.2, 0.26, 0.35])
  for (let i = 0; i < 24; i++) {
    const x = s * (7.6 + (i * 2.93) % 7.6), z = -7 + (i * 4.71) % 14
    b.cyl('#2f8a3c', [x, 0.035, z], 0.36, 0.36, 0.035, undefined, 8)
    if (i % 3 === 0) b.cyl('#e4569a/#ffd0e6', [x, 0.17, z], 0.21, 0.04, 0.24, undefined, 7)
  }
}

function brickKiln(b: Parts, s: Side) {
  b.cyl('#8e3b25/#c86a43', [s * 13.5, 3.9, -4], 0.5, 0.95, 7.9, undefined, 12)
  for (const h of [6.8, 7.5]) b.cyl('#e7ddc8', [s * 13.5, h, -4], 0.6, 0.62, 0.16, undefined, 12)
  for (let i = 0; i < 4; i++) {
    b.ball('#cfd3d8/#f4f5f7', [s * (13.5 + i * 0.5), 8.4 + i * 0.75, -4 - i * 0.3], [0.45 + i * 0.19, 0.4 + i * 0.15, 0.45 + i * 0.19], undefined, 0)
  }
  b.box('#8a4029/#b35a38', [s * 10.6, 0.9, -5], [3.2, 1.8, 3.6])
  for (let row = 0; row < 3; row++) for (let i = 0; i < 6 - row; i++) {
    b.box(i % 2 ? '#b54a2a' : '#c75d37', [s * 7.4, 0.16 + row * 0.27, 0.6 + i * 0.62 + row * 0.3], [1.1, 0.24, 0.55])
  }
}

function marketStall(b: Parts, s: Side, z: number) {
  const x = s * 6.8
  b.box('#8a5c34', [x, 0.82, z], [1.4, 0.12, 2.6])
  for (const dz of [-1.15, 1.15]) b.box('#5a3b22', [x, 0.4, z + dz], [1.2, 0.76, 0.12])
  const produce = ['#d62f1f', '#3f9a2c', '#e8a317', '#7b3a8f', '#f06a16']
  for (let i = 0; i < 30; i++) {
    b.ball(produce[Math.floor(i / 6)], [x - 0.45 + (i % 3) * 0.45, 0.99, z - 1.05 + Math.floor(i / 3) * 0.23], [0.13, 0.11, 0.11], undefined, 0)
  }
  b.cyl('#4d4d4d', [x + s * 0.72, 1.5, z], 0.05, 0.05, 2.9, undefined, 6)
  b.cyl('#c9302c/#ff7a45', [x + s * 0.3, 3.05, z], 0.05, 1.9, 0.62, undefined, 10)
}

function pumpShed(b: Parts, s: Side) {
  b.box('#efe4c8', [s * 9, 1.05, -2], [2.4, 2.1, 2.6])
  b.box('#8f3b2a', [s * 9, 2.22, -2], [2.8, 0.24, 3])
  b.box('#245a7a', [s * 7.77, 0.8, -2], [0.08, 1.5, 0.8])
  b.pipe('#1f6fb2', [[s * 8.4, 0.3, -0.6], [s * 8.2, 0.9, 0.2], [s * 7.8, 0.85, 0.9]], 0.13)
  b.box('#8fe3ee', [s * 7.65, 0.45, 1.12], [0.19, 0.75, 0.19], 0.07, [0.36, 0, 0])
  b.box(concrete, [s * 7.6, 0.14, 1.9], [1.3, 0.28, 2])
  b.box('#59bfd0', [s * 7.6, 0.29, 1.9], [1, 0.03, 1.7])
}

// Stepped temple tower seen beyond the Tirunelveli streets.
function gopuram(b: Parts, x: number, z: number) {
  const tints = ['#d9863c/#f1b56a', '#b94f46/#e27c66', '#3d8f8a/#66b9b1', '#d2a23c/#f1cc68', '#8a5a9c/#b98ccb', '#c76b35/#ea9a57']
  b.box('#c9bba0/#e4d9bf', [x, 2.2, z], [6.6, 4.4, 4.2])
  b.box('#4a2c1c', [x, 1.6, z + 2.13], [1.7, 3.2, 0.08])
  for (let i = 0; i < 6; i++) {
    const w = 6.1 - i * 0.62, y = 4.95 + i * 1.12
    b.box(tints[i], [x, y, z], [w, 1.02, 3.8 - i * 0.34])
    b.box('#f3e6c4', [x, y + 0.55, z], [w + 0.34, 0.14, 4.1 - i * 0.34])
    for (let k = 0; k < 6 - Math.floor(i / 2); k++) {
      const dx = -w / 2 + 0.45 + k * (w - 0.9) / (5 - Math.floor(i / 2))
      b.box(tints[(i + k + 2) % 6], [x + dx, y, z + 1.93 - i * 0.17], [0.3, 0.62, 0.14], 0.05)
    }
  }
  b.cyl('#b94f46/#e27c66', [x, 11.95, z], 1.05, 1.15, 2.7, [0, 0, PI / 2], 12)
  for (let k = -2; k <= 2; k++) b.cyl('*#ffcb3d', [x + k * 0.52, 13.3, z], 0.02, 0.17, 0.7, undefined, 8)
}

function windmill(kit: Kit, root: T.Group, b: Parts, x: number, z: number) {
  b.cyl('#c7ced6/#ffffff', [x, 6.2, z], 0.19, 0.46, 12.6, undefined, 9)
  b.ball('#eef2f6', [x, 12.5, z + 0.25], [0.42, 0.42, 0.8], undefined, 0)
  const rotor = group(root, x, 12.5, z + 1.1)
  rotor.name = 'rotor'
  const blades = new Parts(kit, rotor)
  for (let i = 0; i < 3; i++) {
    const a = i * PI * 2 / 3
    blades.box('#e2e8ee/#ffffff', [-Math.sin(a) * 2.35, Math.cos(a) * 2.35, 0], [0.34, 4.7, 0.08], 0, [0, 0, a])
  }
  blades.ball('#d94436', [0, 0, 0.12], [0.3, 0.3, 0.3], undefined, 0)
  blades.finish()
}

function hills(b: Parts, s: Side, seed: number) {
  for (let i = 0; i < 2; i++) {
    const r = 6 + ((seed * 3 + i * 5) % 5)
    const h = 4.2 + ((seed * 7 + i * 3) % 4)
    b.cyl(i % 2 ? '#3d6b48/#6f93a0' : '#44754a/#7b9ba8', [s * (37 + i * 4), h / 2 - 0.2, -6 + i * 11], 0.7, r, h, [0, seed + i, 0], 7)
  }
}

// Poles and sagging wires. The sag matches at section edges so wires are continuous.
function powerLines(b: Parts) {
  const x = -5.85
  for (const z of [-5, 5]) {
    b.cyl(concrete, [x, 3.55, z], 0.11, 0.17, 7.2, undefined, 7)
    b.box('#4b4f55', [x, 6.75, z], [1.25, 0.1, 0.1])
    for (const dx of [-0.55, 0, 0.55]) b.cyl('#e9eef2', [x + dx, 6.89, z], 0.05, 0.07, 0.18, undefined, 6)
  }
  for (const dx of [-0.55, 0, 0.55]) {
    const sag = (z: number): Point => [x + dx, 6.96 - 0.42 * Math.abs(Math.cos(PI * z / 10)), z]
    for (let z = -10; z < 10; z += 2.5) b.rod('#22242a', sag(z), sag(z + 2.5), 0.016, 0.016, 4)
  }
}

function theme(kit: Kit, root: T.Group, b: Parts, village: number, n: number, s: Side) {
  const wall = walls[(village + n * 2 + (s > 0 ? 1 : 0)) % walls.length]
  const fields = () => { paddy(b, s); coconut(b, s * 13.5, 4.5 - n, 6 + n * 0.4) }
  const homes = () => {
    house(b, s, 8.6, -4.2, wall)
    house(b, s, 10.2, 4.6, walls[(village + n) % walls.length])
    coconut(b, s * 14.5, 0, 6.8)
    bush(b, s * 6.3, 1.1, 0.55)
  }
  switch (village) {
    case 0: // Kavalkinaru: "kinaru" is a well; wind farms line this stretch.
      if (n === 0) { well(b, s * 8, -2); coconut(b, s * 11, -6, 6.5); paddy(b, s) }
      else if (n === 1) { busStop(kit, root, b, s, 1, 'Kavalkinaru'); house(b, s, 10.4, -5.5, wall); coconut(b, s * 13, 6, 6.6) }
      else if (n === 2) { fields(); windmill(kit, root, b, s * 19, -3) }
      else { shop(kit, root, b, s, -1, 'டீ கடை', 'TEA STALL', '#0f7a52', 'tea'); coconut(b, s * 11.5, 5, 6.2) }
      if (n % 2 === 0) windmill(kit, root, b, s * 30, 6)
      break
    case 1: // Panagudi: brick and tile works at the foot of the Western Ghats.
      if (n === 0) brickKiln(b, s)
      else if (n === 1) homes()
      else if (n === 2) { marketStall(b, s, -2); marketStall(b, s, 4.5); palmyra(b, s * 12, -5, 7.5) }
      else { house(b, s, 9, 0, wall); fields() }
      hills(b, s, village + n)
      break
    case 2: // Pambankulam: "kulam" is a village pond.
      if (n === 0 || n === 2) { pond(b, s); coconut(b, s * 17.5, -4, 6.6); coconut(b, s * 18.5, 5, 7.4) }
      else if (n === 1) { fields(); for (let i = 0; i < 4; i++) coconut(b, s * (7.2 + (i % 2) * 3), -7 + i * 4.4, 5.4 + (i % 3)) }
      else homes()
      break
    case 3: // Kalanthapanai: "panai" is the palmyra palm.
      if (n === 0 || n === 2) {
        for (let i = 0; i < 5; i++) palmyra(b, s * (7 + (i * 2.7) % 8), -8 + i * 3.8, 6.4 + (i * 1.3) % 2.6)
      } else if (n === 1) { hut(b, s * 9, -3); hut(b, s * 11.5, 3.4); palmyra(b, s * 7, 6, 7.8); palmyra(b, s * 14, -7, 8.6) }
      else { shop(kit, root, b, s, -1, 'பதநீர் · நுங்கு', 'PALM REFRESHMENTS', '#8a5a14', 'fruit'); palmyra(b, s * 11, 4, 7.6); palmyra(b, s * 13, -6, 8.4) }
      for (let i = 0; i < 2; i++) palmyra(b, s * (19 + i * 5), -4 + i * 8, 8 + i)
      break
    case 4: // Vadalivillai: irrigated banana gardens and fields.
      if (n === 0 || n === 2) {
        for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) banana(b, s * (6.9 + row * 1.9), -8 + i * 3.2 + row * 0.5)
      } else if (n === 1) { pumpShed(b, s); paddy(b, s); coconut(b, s * 12, -7, 6.4) }
      else homes()
      coconut(b, s * 16, n * 2 - 3, 7)
      break
    case 5: // Vallioor: a busy market town.
      if (n === 0) {
        shop(kit, root, b, s, -5, 'மளிகை கடை', 'PROVISION STORE', '#a3231d', 'fruit')
        shop(kit, root, b, s, 3.5, 'டீ கடை', 'TEA STALL', '#0f7a52', 'tea')
      } else if (n === 1) { busStop(kit, root, b, s, -1, 'Vallioor'); autoRickshaw(b, s * 5.9, 6) }
      else if (n === 2) homes()
      else { marketStall(b, s, -4); house(b, s, 9.4, 3, wall); autoRickshaw(b, s * 5.9, -8) }
      palmyra(b, s * 15, 7 - n * 3, 7.4)
      break
    default: // Tirunelveli: the destination, known for its temple and halwa.
      if (n === 0) { shop(kit, root, b, s, -2, 'திருநெல்வேலி அல்வா', 'HALWA · SWEETS', '#9c4a0c', 'sweets'); house(b, s, 9.6, 5, wall) }
      else if (n === 1) { gopuram(b, s * 17, -3); house(b, s, 8.6, 5.5, wall); paddy(b, s) }
      else if (n === 2) homes()
      else {
        shop(kit, root, b, s, -4.5, 'பூக்கடை', 'FLOWER SHOP', '#8c1e62', 'fruit')
        autoRickshaw(b, s * 5.9, 2.5)
        house(b, s, 9.5, 5, wall)
      }
      coconut(b, s * 15.5, -8 + n * 4, 7)
  }
}

export function villageSection(kit: Kit, root: T.Group, b: Parts, village: number, variant: number) {
  powerLines(b)
  for (const s of sides) {
    const n = (variant + (s === 1 ? 2 : 0)) % 4
    ground(b, s)
    theme(kit, root, b, village, n, s)
    bush(b, s * (6.1 + (n % 3) * 0.3), -8.4 + n * 1.3, 0.34 + (n % 2) * 0.12)
    bush(b, s * 5.9, 3 + n, 0.26)
  }
}

// The roadside name board at the start of every village, plus a highway milestone.
export function villageEntry(kit: Kit, root: T.Group, b: Parts, village: number) {
  const { name, tamil } = villages[village]
  const yaw = 0.2, z = 6.8 // in front of the power pole at z = 5
  const centre: Point = [-6.15, 3.15, z]
  const offset = (across: number, y: number, out: number): Point =>
    [centre[0] + Math.cos(yaw) * across + Math.sin(yaw) * out, y, z - Math.sin(yaw) * across + Math.cos(yaw) * out]
  for (const across of [-1.55, 1.55]) {
    const post = offset(across, 0, -0.14)
    b.box(concrete, [post[0], 0.12, post[2]], [0.62, 0.24, 0.62])
    b.cyl(steel, [post[0], 2.2, post[2]], 0.105, 0.105, 4.2, undefined, 10)
    for (let i = 0; i < 4; i++) b.cyl(i % 2 ? '#f5f5f0' : '#171717', [post[0], 0.36 + i * 0.26, post[2]], 0.113, 0.113, 0.26, undefined, 10)
  }
  b.box(steel, centre, [4.56, 2.36, 0.12], 0.04, [0, yaw, 0])
  kit.decal(root, placeBoard(kit, tamil, name), offset(0, centre[1], 0.067), 4.4, 2.2, [0, yaw, 0])
  // Solar lamp lighting the board.
  b.rod(steel, offset(0, 4.25, -0.05), offset(0, 4.75, 0.42), 0.05)
  b.box('#2b3138', offset(0, 4.77, 0.48), [0.8, 0.14, 0.3], 0.04, [0, yaw, 0])
  b.box('*#fff1b8', offset(0, 4.685, 0.48), [0.68, 0.035, 0.22], 0, [0, yaw, 0])
  kit.decal(root, kit.glow('#ffe58a'), offset(0, 4.55, 0.55), 1.7, 0.7, [0, yaw, 0], 'add')
  // Yellow-capped national highway milestone on the other verge.
  b.box('#f2efe6', [5.35, 0.45, 3.5], [0.55, 0.9, 0.34], 0.05)
  b.cyl('#f4bd0d', [5.35, 0.9, 3.5], 0.275, 0.275, 0.34, [PI / 2, 0, 0], 14)
  b.box('#22201c', [5.35, 0.56, 3.68], [0.34, 0.07, 0.01]).box('#22201c', [5.35, 0.38, 3.68], [0.26, 0.05, 0.01])
  if (village === 6) welcomeArch(kit, root, b)
}

function welcomeArch(kit: Kit, root: T.Group, b: Parts) {
  for (const s of sides) {
    b.box('#c4512f/#ef8c4c', [s * 5.15, 3.5, -7], [0.7, 7, 0.7], 0.08)
    b.box('#f3d88c', [s * 5.15, 7.2, -7], [0.95, 0.36, 0.95])
    b.cyl('*#ffcb3d', [s * 5.15, 7.75, -7], 0.02, 0.3, 0.76, undefined, 8)
  }
  b.box('#8c2b1d', [0, 7.45, -7], [11, 1.7, 0.4])
  b.box('#f3d88c', [0, 8.37, -7], [11.2, 0.18, 0.55])
  kit.decal(root, shopSign(kit, 'திருநெல்வேலி உங்களை வரவேற்கிறது', 'WELCOME TO TIRUNELVELI', '#8c2b1d', '#ffe39a'), [0, 7.45, -6.79], 9.6, 1.56)
}

// Green overhead sign used where the route leaves the city and returns to it.
export function routeGantry(kit: Kit, root: T.Group, b: Parts, toCity: boolean) {
  for (const s of sides) b.cyl(steel, [s * 4.85, 3.7, -6], 0.13, 0.17, 7.6, undefined, 9)
  b.box(steel, [0, 7.55, -6.05], [9.9, 0.16, 0.16])
  b.box('#46505c', [0, 6.6, -6.05], [7.95, 2.05, 0.1])
  const sign = toCity
    ? highwaySign(kit, 'city', 'சென்னை', 'CHENNAI CITY')
    : highwaySign(kit, 'village', 'திருநெல்வேலி சாலை', 'KAVALKINARU · TIRUNELVELI')
  kit.decal(root, sign, [0, 6.6, -5.99], 7.8, 1.95)
}
