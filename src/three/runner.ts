import * as T from 'three'
import { Kit, Parts, group, sides, PI, smooth, clamp } from './kit'
import type { Point } from './kit'
import type { Player } from '../game/session'

const hair = '#0a0715/#21192b'
const curl = '#110b18/#292035'
const ink = '#0b0b19'
const gold = '#ffbc4c'
const ice = '*#77faff'
const white = '#cedbee/#ffffff'
const pant = '#111326/#252943'

function sunglasses(b: Parts, s: number) {
  const frame = (x: number, y: number, z = 0): Point => [s * (0.167 + x), y, 0.349 - 0.32 * x + z]
  b.ball('*#ac3d50/#160f31', frame(0, 0.002), [0.165, 0.137, 0.032], [0, s * 0.309, s * 0.095], 2)
  const path: Point[] = []
  for (let j = 0; j < 18; j++) {
    const a = j / 18 * PI * 2
    const x = Math.cos(a) * 0.154
    path.push(frame(x, Math.sin(a) * 0.134 + x * 0.1, 0.008))
  }
  b.pipe(gold, path, 0.0095, true, 30)
  b.pipe('*#ffd5a4', [frame(-0.128, 0.068, 0.021), frame(-0.08, 0.11, 0.017), frame(0, 0.135, 0.012), frame(0.09, 0.116, 0.009)], 0.0035)
  b.rod('*#be7d8e', frame(0.044, 0.102, 0.022), frame(-0.058, 0.036, 0.034), 0.003, 0.01)
  b.rod('*#ffaa97', frame(0.084, 0.09, 0.019), frame(0.001, 0.037, 0.035), 0.002, 0.004)
  b.pipe(gold, [frame(0.146, 0.05), [s * 0.355, 0.066, 0.21], [s * 0.378, 0.004, -0.039]], 0.009)
  b.ball(white, frame(0.145, 0.05, 0.008), [0.013, 0.013, 0.013])
}

function face(kit: Kit, head: T.Group, one: boolean, eyes: T.Group) {
  const b = new Parts(kit, head, true)
  const skin = one ? '#995433/#d68756' : '#713721/#ae6440'
  const mid = one ? '#bb704b' : '#955234'
  const faceWidth = one ? 0.352 : 0.355
  b.form(skin, [
    [-0.352, 0.012, 0.02, 0.095], [-0.339, 0.098, 0.118, 0.117],
    [-0.30, 0.173, 0.19, 0.075], [-0.238, one ? 0.229 : 0.251, 0.231, 0.059],
    [-0.153, 0.302, 0.277, 0.034], [-0.065, 0.344, 0.302, 0.018],
    [0.068, faceWidth, 0.325], [0.185, 0.348, 0.316, -0.005],
    [0.292, 0.288, 0.27, -0.018], [0.359, 0.185, 0.167, -0.023], [0.389, 0.008, 0.008],
  ], [0, 0, 0], 36)

  const eyesBatch = new Parts(kit, eyes, true)
  for (const s of sides) {
    const ear: Point = [s * 0.342, -0.054, 0]
    b.ball(skin, ear, [0.068, 0.1, 0.063], [0, s * 0.4, -s * 0.19])
    b.ball('#743021', [s * 0.362, -0.049, 0.047], [0.033, 0.062, 0.014], [0, 0, -s * 0.26])
    b.ball(mid, [s * 0.35, -0.066, 0.057], [0.021, 0.031, 0.018])
    if (one) {
      b.ball(white, [s * 0.356, -0.127, 0.051], [0.031, 0.031, 0.029])
      b.ball(ice, [s * 0.356, -0.116, 0.073], [0.015, 0.013, 0.011])
      sunglasses(b, s)
    } else {
      const angle: Point = [0, 0.39 * s, 0.07 * s]
      const orb: Point = [s * 0.146, 0, 0.286]
      eyesBatch.ball(white, orb, [0.104, 0.075, 0.037], angle, 2)
      eyesBatch.ball(ink, [s * 0.137, -0.001, 0.325], [0.056, 0.063, 0.02], angle)
      eyesBatch.ball('#a05128/#2b1117', [s * 0.136, -0.005, 0.333], [0.05, 0.056, 0.015], angle)
      eyesBatch.ball(ink, [s * 0.134, 0.002, 0.344], [0.034, 0.044, 0.009], angle)
      eyesBatch.ball('*#ffffff', [s * 0.129 - 0.016, 0.023, 0.355], [0.015, 0.015, 0.009])
      eyesBatch.pipe(ink, [[s * 0.051, 0, 0.323], [s * 0.114, 0.067, 0.32], [s * 0.187, 0.071, 0.292], [s * 0.245, 0.019, 0.248]], 0.009)
      eyesBatch.pipe('#673022', [[s * 0.069, -0.036, 0.32], [s * 0.16, -0.074, 0.293], [s * 0.234, -0.025, 0.245]], 0.005)
    }
    const eyebrow: Point[] = [[0.047 * s, 0.116, 0.322], [0.131 * s, one ? 0.165 : 0.139, 0.306], [0.204 * s, 0.168, 0.259], [0.262 * s, 0.148, 0.212]]
    b.lock(hair, [[s * 0.03, 0.113, 0.315], ...eyebrow, [s * 0.297, 0.117, 0.148]], one ? 0.021 : 0.031)
    b.ball(mid, [s * 0.042, -0.094, 0.327], [0.03, 0.023, 0.024])
    b.ball('#78301b', [s * 0.033, -0.102, 0.347], [0.013, 0.005, 0.008])
  }
  eyesBatch.finish()
  b.ball(skin, [0, -0.04, 0.316], [0.045, 0.08, 0.044])
  b.ball(skin, [0, -0.078, 0.348], [0.05, 0.036, 0.04])
  const smile: Point[] = [[-0.123, -0.163, 0.276], [-0.072, -0.19, 0.297], [0.011, -0.193, 0.304], [0.086, -0.18, 0.294], [0.132, -0.149, 0.276]]
  b.lock(one ? '#a83143' : '#713024', smile, one ? 0.022 : 0.017)
  b.lock('#3d1522', smile.map(([x, y, z]) => [x, y + 0.003, z + 0.01]), 0.012)
  b.lock(white, smile.map(([x, y, z]) => [x * 0.78, y + 0.006, z + 0.02]), 0.009)
  b.ball(one ? '#d94c59' : '#ab5950', [0.005, -0.213, 0.294], [0.067, 0.013, 0.015])
  if (one) {
    b.pipe(gold, [[-0.068, 0.101, 0.398], [0, 0.105, 0.41], [0.068, 0.101, 0.398]], 0.007)
    b.pipe(gold, [[-0.031, 0.045, 0.396], [0, 0.053, 0.404], [0.031, 0.045, 0.396]], 0.009)
  } else {
    for (const s of sides) {
      b.lock('#27111f', [[-s * 0.023, -0.149, 0.313], [0.062 * s, -0.14, 0.307], [0.102 * s, -0.144, 0.294], [s * 0.148, -0.179, 0.272]], 0.016)
      b.lock('#301e20', [[s * 0.018, -0.329, 0.224], [s * 0.14, -0.299, 0.192], [s * 0.234, -0.242, 0.103], [s * 0.29, -0.157, 0.046]], 0.021)
    }
    b.ball(hair, [0, -0.324, 0.209], [0.127, 0.049, 0.069])
    b.lock(ink, [[0, -0.241, 0.28], [0, -0.281, 0.264], [0, -0.349, 0.211]], 0.029)
  }
  b.finish()
}

function hairstyle(kit: Kit, head: T.Group, pony: T.Group, one: boolean) {
  const b = new Parts(kit, head, true)
  b.ball(hair, [0, 0.088, -0.08], [0.378, 0.4, 0.343], [0, 0, 0], 2)
  for (let i = -4; i <= 4; i++) {
    const x = i / 4
    const z = -0.412 + 0.14 * x * x
    const swept: Point[] = one
      ? [[0.284 * x, -0.205, z + 0.143], [0.316 * x, -0.041, z + 0.017], [0.257 * x, 0.114, z], [0.112 * x, 0.337, -0.28]]
      : [[0.293 * x, -0.136, z + 0.097], [0.302 * x, 0.106, z + 0.025], [0.256 * x - 0.045, 0.253, z + 0.063], [0.265 * x + 0.056, 0.386, -0.186]]
    b.lock(i % 2 ? hair : curl, swept, one ? 0.018 : 0.085 - x * x * 0.036)
  }
  for (const s of sides) {
    b.ball(hair, [0.305 * s, 0.136, 0.005], [0.071, 0.17, 0.19], [-0.21, s * 0.1, -s * 0.17])
    b.rod(hair, [s * 0.34, -0.064, 0.089], [s * 0.322, 0.175, 0.113], 0.013, 0.058)
  }
  if (one) {
    b.ball(hair, [0, 0.246, -0.015], [0.371, 0.234, 0.317])
    for (let i = -6; i <= 6; i++) {
      const x = i / 6
      const h = 0.249 - x * x * 0.127
      const z = 0.234 - x * x * 0.138
      b.lock(i % 2 ? curl : hair, [[x * 0.309, h - 0.051, z], [x * 0.31, h + 0.052, z + 0.009], [x * 0.277, 0.404 - 0.102 * x * x, 0.031], [x * 0.108, 0.387, -0.254]], 0.068)
    }
    b.lock(curl, [[-0.129, 0.295, 0.24], [-0.223, 0.206, 0.247], [-0.31, 0.173, 0.166], [-0.317, 0.061, 0.195], [-0.354, -0.008, 0.122]], 0.017)
    const puff = new Parts(kit, pony, true)
    puff.ball(hair, [0, -0.039, -0.232], [0.227, 0.286, 0.215])
    for (let i = 0; i < 26; i++) {
      const t = i * 2.39996
      const y = 1 - i * 2 / 25
      const r = Math.sqrt(1 - y * y)
      const x = Math.sin(t) * r * 0.188
      const z = -0.215 + Math.cos(t) * r * 0.178
      const size = 0.089 + (0.5 + 0.5 * Math.cos(4 * t)) * 0.044
      puff.ball(i % 3 === 0 ? curl : hair, [x, y * 0.248 - 0.038, z], [size, size * 1.18, size], [0, 0, t], 0)
      if (i % 2 === 0) puff.pipe(curl, [[x - 0.06, y * 0.26, z], [x, y * 0.26 + 0.04, z - size], [x + 0.065, y * 0.26 - 0.041, z - size], [x, y * 0.26 - 0.107, z - size], [x - 0.045, y * 0.26 - 0.045, z - size]], 0.021)
    }
    puff.cyl(gold, [0, 0.012, -0.018], 0.149, 0.145, 0.083, [PI / 2, 0, 0], 24)
    puff.finish()
  } else {
    b.ball(hair, [0, 0.307, 0.036], [0.432, 0.218, 0.347], [0, 0, -0.142])
    for (let i = 0; i < 16; i++) {
      const a = i * 2.39996, h = 0.31 + 0.085 * Math.sin(i * 6.8)
      b.ball(i % 3 ? hair : curl, [0.266 * Math.sin(a), h, 0.203 * Math.cos(a) - 0.031], [0.165, 0.147, 0.174], [a, 0, -0.63])
    }
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.095
      const base = 0.262 - Math.abs(x) * 0.116 + 0.035 * Math.sin(i * 1.3)
      b.lock(i % 2 ? hair : curl, [[x - 0.031, base - 0.088, 0.296 - x * x], [x - 0.09, base + 0.045, 0.333 - x * x], [x + 0.082, base + 0.149, 0.259 - x * x], [x + 0.116, 0.487 - x * x * 1.26, 0.027]], 0.095)
      b.lock(i % 2 ? curl : hair, [[x - 0.075, base + 0.005, 0.267 - x * x], [x - 0.136, base + 0.091, 0.337 - x * x], [x, base + 0.173, 0.266 - x * x], [x + 0.011, 0.576 - x * x * 1.26, 0.031]], 0.059)
    }
    b.lock(hair, [[0.15, 0.405, 0.26], [0.016, 0.346, 0.387], [-0.089, 0.291, 0.379], [-0.036, 0.217, 0.339], [-0.06, 0.137, 0.327]], 0.058)
  }
  b.finish()
}

function jacket(kit: Kit, torso: T.Group, one: boolean) {
  const b = new Parts(kit, torso, 'fabric')
  const fabric = one ? '#10101f/#28293b' : '#082891/#196bf8'
  const trim = one ? gold : white
  const side = one ? 0.243 : 0.27
  b.form(fabric, [
    [-0.006, 0.19, 0.133], [0.054, 0.225, 0.161], [0.124, 0.243, 0.179],
    [0.214, one ? 0.217 : 0.242, 0.153], [0.391, side, 0.178, 0.012],
    [0.506, side + 0.025, 0.182, 0.015], [0.572, 0.296, 0.157],
    [0.639, 0.225, 0.127], [0.68, 0.115, 0.11],
  ])
  b.cyl(one ? '#9a5331' : '#804328', [0, 0.695, 0], 0.133, 0.105, 0.288)
  b.ball('#111522', [0, 0.526, 0.131], [0.122, 0.135, 0.067])
  b.form(ink, [[0.605, 0.218, 0.165], [0.703, 0.224, 0.21], [0.714, 0.126, 0.125]])
  if (!one) {
    b.ball('#082578/#1165db', [0, 0.553, -0.148], [0.273, 0.171, 0.121])
    b.pipe(white, [[-0.253, 0.596, -0.181], [0, 0.448, -0.231], [0.253, 0.596, -0.181]], 0.012)
  }
  b.pipe('#677085', [[0, 0.09, 0.174], [0, 0.218, 0.152], [0, 0.45, 0.199]], 0.014)
  b.box(gold, [0, 0.452, 0.207], [0.03, 0.062, 0.017], 0.005)
  for (const s of sides) {
    b.pipe(fabric, [[s * 0.019, 0.43, 0.19], [0.112 * s, 0.614, 0.168], [s * 0.202, 0.684, 0.052], [s * 0.154, 0.672, -0.118]], 0.039)
    b.pipe(ice, [[s * 0.019, 0.428, 0.224], [0.119 * s, 0.616, 0.206], [s * 0.241, 0.7, 0.052], [s * 0.17, 0.694, -0.138]], 0.011)
    b.pipe('#151a31', [[s * 0.113, 0.176, 0.144], [s * 0.171, 0.222, 0.111], [s * 0.203, 0.276, 0.076]], 0.017)
    b.pipe(ice, [[s * 0.199, 0.103, -0.092], [s * 0.193, 0.26, -0.098], [s * 0.241, 0.409, -0.085], [s * 0.27, 0.51, -0.068]], 0.012)
    b.pipe(trim, [[s * 0.16, 0.454, 0.179], [s * 0.229, 0.484, 0.129], [s * 0.274, 0.501, 0.069]], 0.017)
    b.pipe(one ? '#434361' : '#326cee', [[s * 0.125, 0.12, -0.148], [s * 0.166, 0.308, -0.116], [s * 0.121, 0.456, -0.148], [s * 0.191, 0.601, -0.118]], 0.017)
    b.box(trim, [s * 0.178, 0.388, -0.126], [0.035, 0.062, 0.021], 0.004, [0, -0.36 * s, 0.32 * s])
  }
  b.form('#16172b', [[0.032, 0.231, 0.175], [0.094, 0.238, 0.18]])
  b.form(ice, [[0.091, 0.239, 0.181], [0.104, 0.242, 0.184]])
  b.box('#373c58', [0, 0.051, 0.184], [0.102, 0.065, 0.028], 0.011)
  b.box('#101422', [0, 0.304, -0.163], [0.258, 0.24, 0.071], 0.032)
  b.pipe(ice, [[-0.103, 0.329, -0.203], [-0.062, 0.381, -0.204], [0.062, 0.381, -0.204], [0.103, 0.329, -0.203], [0, 0.223, -0.206]], 0.012, true, 10)
  b.box(ice, [0, 0.327, -0.21], [0.178, 0.011, 0.01])
  b.box(one ? trim : ice, [0, 0.304, -0.208], [0.048, 0.048, 0.008], 0, [0, 0, PI / 4])
  b.finish()
}

function arm(kit: Kit, torso: T.Group, one: boolean, s: number) {
  const upper = group(torso, s * 0.299, 0.555)
  const elbow = group(upper, 0, -0.333)
  const b = new Parts(kit, upper, 'fabric')
  const fabric = one ? '#121426/#333343' : '#072b90/#2073ff'
  b.ball(fabric, [0, -0.042, 0], [0.128, 0.16, 0.148])
  b.cyl(fabric, [0, -0.201, 0], 0.119, 0.102, 0.263)
  b.cyl(one ? gold : white, [0, -0.155, 0], 0.122, 0.119, 0.042)
  b.box(ink, [0.108 * s, -0.086, 0], [0.052, 0.152, 0.132], 0.017)
  for (let i = 0; i < 2; i++) b.box(one ? gold : white, [s * 0.136, -0.065 - 0.041 * i, 0], [0.01, 0.021, 0.094], 0, [0.22, 0, 0])
  b.cyl(ice, [0, -0.249, 0], 0.116, 0.114, 0.019)
  b.finish()
  const f = new Parts(kit, elbow, true)
  f.ball(fabric, [0, -0.063, 0], [0.113, 0.175, 0.108])
  f.cyl(fabric, [0, -0.176, 0], 0.112, 0.079, 0.181)
  f.cyl('#1c1c2c', [0, -0.265, 0], 0.087, 0.083, 0.073)
  f.cyl(ice, [0, -0.237, 0], 0.094, 0.091, 0.019)
  const skin = one ? '#985132/#c58054' : '#74311b/#ae6135'
  f.ball(skin, [0, -0.364, 0.009], [0.083, 0.111, 0.089])
  for (let i = 0; i < 3; i++) f.ball(skin, [-s * 0.025, -0.404, 0.068 - i * 0.043], [0.061, 0.058, 0.033], undefined, 0)
  f.ball(skin, [-s * 0.043, -0.34, 0.061], [0.046, 0.074, 0.046], [0, 0, 0.37 * s])
  f.finish()
  return { upper, elbow }
}

function leg(kit: Kit, hips: T.Group, one: boolean, s: number) {
  const upper = group(hips, s * 0.13)
  const knee = group(upper, 0, -0.402)
  const shoe = group(knee, 0, -0.4)
  const b = new Parts(kit, upper, 'fabric')
  b.ball(pant, [0, -0.121, 0], [0.143, 0.237, 0.145])
  b.cyl(pant, [0, -0.266, 0], 0.139, 0.116, 0.261)
  b.box('#23243d', [s * 0.12, -0.231, -0.004], [0.096, 0.226, 0.198], 0.034)
  b.box('#373a4e', [s * 0.158, -0.161, -0.004], [0.048, 0.085, 0.204], 0.014)
  b.box(one ? gold : '#3186ff', [s * 0.183, -0.164, 0.033], [0.008, 0.04, 0.054])
  b.finish()
  const c = new Parts(kit, knee, 'fabric')
  c.ball(pant, [0, -0.019, 0], [0.119, 0.164, 0.122])
  c.cyl(pant, [0, -0.205, 0], 0.119, 0.077, 0.273)
  c.cyl('#181528', [0, -0.338, 0], 0.087, 0.083, 0.103)
  c.cyl(white, [0, -0.344, 0], 0.088, 0.088, 0.032)
  c.finish()
  const d = new Parts(kit, shoe, true)
  const top = one ? '#1b2237' : '#0855cf'
  d.box(ink, [0, -0.093, 0.061], [0.214, 0.064, 0.387], 0.03)
  d.box(white, [0, -0.055, 0.061], [0.227, 0.074, 0.401], 0.034)
  d.box(top, [0, 0.003, 0.068], [0.215, 0.1, 0.365], 0.048)
  d.box(top, [0, 0.046, -0.024], [0.21, 0.157, 0.211], 0.044)
  d.box(ice, [0, 0.029, -0.131], [0.152, 0.044, 0.022], 0.008)
  d.box(ice, [s * 0.107, 0.028, 0.028], [0.016, 0.029, 0.204], 0.005, [0.32, 0, 0])
  for (let i = 0; i < 3; i++) {
    d.box(white, [0, 0.088 - 0.016 * i, 0.079 + 0.031 * i], [0.123, 0.017, 0.023], 0.006)
    d.box('#3d4860', [0, -0.124, -0.049 + 0.105 * i], [0.158, 0.01, 0.029])
  }
  d.finish()
  return { upper, knee, shoe }
}

export type Pose = 'idle' | 'run' | 'jump' | 'slide' | 'fall' | 'win'

export class RunnerModel {
  readonly root = new T.Group()
  readonly player: Player
  private hips = group(this.root)
  private torso = group(this.hips)
  private head = group(this.torso, 0, 1.017, 0.017)
  private eyes = group(this.head)
  private pony = group(this.head, 0, 0.32, -0.261)
  private arms: ReturnType<typeof arm>[]
  private legs: ReturnType<typeof leg>[]

  constructor(kit: Kit, player: Player) {
    this.player = player
    const one = player === 1
    new Parts(kit, this.hips, true).ball(pant, [0, -0.016, 0], [0.246, 0.135, 0.167]).finish()
    jacket(kit, this.torso, one)
    face(kit, this.head, one, this.eyes)
    hairstyle(kit, this.head, this.pony, one)
    this.arms = sides.map(s => arm(kit, this.torso, one, s))
    this.legs = sides.map(s => leg(kit, this.hips, one, s))
    this.animate('idle', 0)
  }

  animate(pose: Pose, time: number, progress = 0, lean = 0) {
    const running = pose === 'run' || pose === 'jump' || pose === 'slide'
    const run = running ? 1 : 0
    const idle = pose === 'idle' ? 1 : 0
    const jump = pose === 'jump' ? Math.sin(PI * progress) ** 0.58 : 0
    const slide = pose === 'slide' ? smooth(progress * 8) * smooth((1 - progress) * 7) : 0
    const fall = pose === 'fall' ? smooth(time * 2.3) : 0
    const win = pose === 'win' ? smooth(time * 3) : 0
    const bounce = win * Math.abs(Math.sin(time * 5))
    const stride = Math.sin(time)
    const breath = Math.sin(time * 2.5 + this.player)
    const swing = run * (1 - slide) * (1 - jump)
    const bodyY = 0.922 + 0.082 * stride * stride * swing + idle * 0.009 * breath + bounce * 0.34
    this.hips.position.set(0, bodyY - 0.663 * slide - 0.66 * fall, 0)
    this.hips.rotation.set(fall * 1.53, 0, 0.24 * lean + fall * 0.18)
    this.torso.rotation.set(0.236 * swing + 0.13 * jump - 1.132 * slide - 0.07 * win,
      0.215 * stride * swing + idle * (0.10 + breath * 0.032) + bounce * 0.13,
      -stride * 0.074 * swing + 0.04 * idle * breath)
    this.head.rotation.set(-0.18 * run + slide * 0.83 + 0.035 * breath * idle + 0.08 * win,
      -0.17 * stride * swing - idle * 0.12 + lean * 0.31, 0.055 * idle * breath - win * 0.09)
    this.eyes.scale.y = idle || win ? clamp(Math.abs((time + this.player) % 3.14 - 1.6) * 13, 0.04) : 1
    this.pony.rotation.set(run * (0.21 + Math.sin(2 * time - 0.6) * 0.23) + idle * 0.08 * breath, -swing * 0.36 * stride, 0)
    for (let i = 0; i < 2; i++) {
      const s = sides[i]
      const a = this.arms[i], l = this.legs[i]
      const phase = time + i * PI
      const wave = Math.sin(phase)
      a.upper.rotation.set((0.42 - 0.98 * wave) * swing + idle * (0.134 + breath * 0.04) + s * jump * 1.03 - slide * 0.08 - fall * 1.32 - win * 0.91, 0,
        s * (0.125 + 0.137 * swing + jump * 0.89 + slide * 0.56 + idle * (0.076 + 0.04 * breath) + win * (2.25 + bounce * 0.37) + fall * 0.33))
      a.elbow.rotation.set(-1.20 * swing - 0.29 * idle - 0.91 * jump - slide * 0.54 - 0.56 * win - 0.21 * fall, 0, -s * idle * 0.12)
      l.upper.rotation.set((-0.19 + 0.799 * wave) * swing - idle * (0.093 + s * 0.118) - (0.87 + 0.75 * s) * jump - (1.62 + s * 0.13) * slide - 0.35 * bounce,
        s * (0.06 + 0.088 * idle), s * (0.137 * idle + 0.041 + 0.123 * win + 0.086 * jump + 0.103 * fall))
      l.knee.rotation.x = (0.191 + (1 - Math.cos(phase)) * 0.733) * swing + idle * 0.153 + (1.18 - 0.33 * s) * jump + (0.353 + s * 0.124) * slide + bounce * 0.73 + fall * 0.149
      l.shoe.rotation.x = -0.093 * idle + 0.19 * swing + 0.19 * jump + 0.23 * slide
    }
  }
}