import * as T from 'three'
import { Kit, Parts, group, sides } from './kit'
import type { Point } from './kit'

const armor = '#180f29/#50305d'
const dark = '#10091f/#291634'
const pink = '*#ff36a5'
const teeth = '#b89086/#fff2da'

export class Monster {
  readonly root = new T.Group()
  private body = group(this.root)
  private head = group(this.body, 0, 0.72, 0.814)
  private jaw = group(this.head, 0, -0.36, 0.47)
  private arms: T.Group[] = []
  private legs: T.Group[] = []

  constructor(kit: Kit) {
    const b = new Parts(kit, this.body, true)
    b.ball(dark, [0, 0, 0], [1.64, 1.7, 1.06], [0.34, 0, 0])
    b.ball(armor, [0, 0.6, -0.32], [1.96, 1.51, 1.13])
    const h = new Parts(kit, this.head, true)
    const j = new Parts(kit, this.jaw, true)
    h.ball(armor, [0, 0.23, 0], [0.92, 0.958, 0.769])
    h.ball(dark, [0, -0.167, 0.521], [0.679, 0.471, 0.358])
    h.ball('#090312', [0, -0.479, 0.611], [0.57, 0.393, 0.28])
    j.ball(armor, [0, -0.428, 0.033], [0.638, 0.32, 0.38])
    j.ball('#b02254', [0, -0.342, 0.228], [0.464, 0.143, 0.171])
    for (const s of sides) {
      b.ball(armor, [0.681 * s, 0.32, 0.692], [0.88, 0.572, 0.502], [0, 0, 0.18 * s])
      b.ball(dark, [1.61 * s, 0.74, -0.16], [0.946, 0.94, 0.967])
      for (let i = 0; i < 3; i++) b.ball(armor, [s * 0.357, -0.315 - i * 0.369, 0.681 - i * 0.18], [0.437, 0.276, 0.37])
      for (let i = 0; i < 6; i++) {
        const tip: Point = [s * (1.01 + 0.376 * i), 2.39 + 0.37 * Math.sin(i * 1.77) - i * 0.158, -0.44 + 0.34 * Math.cos(i * 1.55)]
        const start: Point = [s * (0.695 + 0.267 * i), 0.915, -0.345]
        b.rod('#341145/#ff50ed', start, tip, 0.39, 0, 5)
        b.rod(pink, [start[0] + s * 0.15, 1.273, start[2] + 0.291], tip, 0.055, 0.001, 4)
      }
      const arm = group(this.body, s * 1.774, 0.616)
      const a = new Parts(kit, arm, true)
      a.ball(armor, [0, -0.556, 0.052], [0.762, 1.093, 0.782])
      a.ball(dark, [0, -1.503, 0.397], [0.654, 1.059, 0.654], [-0.43, 0, 0])
      a.ball(armor, [0, -2.161, 0.767], [0.72, 0.554, 0.628])
      for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * 0.318
        a.ball(armor, [x, -2.35, 1.11], [0.207, 0.361, 0.331])
        a.rod('#abc1db', [x, -2.36, 1.308], [x, -2.735, 1.523], 0.148, 0.007)
        a.rod('#431658/#d832d7', [0, -1.88 + i * 0.425, 0.386], [s * (0.92 + i * 0.057), -1.772 + i * 0.516, 0.17], 0.31, 0, 6)
      }
      a.finish()
      this.arms.push(arm)
      const leg = group(this.body, s * 0.658, -0.859, -0.312)
      const l = new Parts(kit, leg, true)
      l.ball(dark, [0, -0.692, 0], [0.543, 0.959, 0.618])
      l.ball(armor, [0, -1.194, 0.188], [0.529, 0.407, 0.707])
      l.finish()
      this.legs.push(leg)

      h.ball(dark, [0.394 * s, 0.306, 0.52], [0.451, 0.28, 0.274], [0, 0, s * 0.362])
      h.ball(pink, [0.335 * s, 0.267, 0.759], [0.262, 0.102, 0.064], [0, 0, s * 0.41])
      h.ball('*#fff0fc', [0.308 * s, 0.252, 0.806], [0.169, 0.056, 0.049], [0, 0, s * 0.41])
      h.ball(armor, [0.382 * s, 0.504, 0.649], [0.491, 0.16, 0.214], [0, 0, s * 0.411])
      h.ball('#070512', [0.123 * s, 0.018, 0.848], [0.093, 0.056, 0.049], [0, 0, s * 0.33])
      for (let i = 0; i < 3; i++) {
        h.rod('#361442/#d460ff', [s * i * 0.292, 0.795 - 0.045 * i, -0.076], [s * i * 0.489, 1.627 - 0.145 * i, -0.189], 0.273, 0, 5)
        h.rod(armor, [s * 0.582, 0.154 - i * 0.225, 0.24], [s * 0.945, -0.247 - 0.243 * i, 0.175], 0.341, 0.001, 5)
      }
      for (let i = 0; i < 4; i++) {
        const x = s * (i + 0.5) * 0.14
        const z = 0.828 - x * x * 0.384
        h.rod(teeth, [x, -0.218, z], [x * 0.957, i === 3 ? -0.584 : -0.409, z + 0.047], i === 3 ? 0.118 : 0.073, 0.008)
        j.rod(teeth, [x, -0.388, z - 0.472], [x, i === 3 ? -0.131 : -0.241, z - 0.444], 0.078, 0.001)
      }
      kit.decal(this.head, kit.glow('#fd0083'), [s * 0.351, 0.26, 0.899], 0.874, 0.583, undefined, 'add')
    }
    b.finish()
    h.finish()
    j.finish()
  }

  animate(t: number) {
    this.body.position.y = 2.412 + 0.165 * Math.sin(t * 12)
    this.body.rotation.y = Math.cos(t * 6) * 0.091
    this.head.rotation.x = 0.142 + 0.093 * Math.sin(t * 12 + 0.8)
    this.jaw.position.y = -0.405 + 0.126 * Math.cos(t * 7)
    this.arms.forEach((arm, i) => {
      arm.rotation.x = Math.sin(t * 6 + i * Math.PI) * 0.88
      this.legs[i].rotation.x = -arm.rotation.x
    })
  }
}