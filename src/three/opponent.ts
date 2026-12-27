import * as T from 'three'
import { countdown, slideDuration } from '../game/session'
import type { Player, Runner } from '../game/session'
import { labelFor } from '../game/names'
import { Kit, clamp, PI } from './kit'
import { RunnerModel } from './runner'

export const playerColor: Record<Player, string> = { 1: '#89f5ff', 2: '#ffda45' }
type Shot = { time: number; ready: boolean; finish: boolean; reverse: boolean; far: number; rivalName?: string }

export function nameTag(kit: Kit, player: Player, custom?: string) {
  const text = labelFor(player, custom)
  return kit.texture('tag-' + player + '-' + text, 256, 72, (c, w, h) => {
    c.fillStyle = '#0a1030e8'
    c.beginPath()
    if (c.roundRect) c.roundRect(3, 3, w - 6, h - 6, 30)
    else c.rect(3, 3, w - 6, h - 6) // Safari before 16
    c.fill()
    c.lineWidth = 5
    c.strokeStyle = playerColor[player]
    c.stroke()
    c.fillStyle = '#fff'
    let size = 42
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    do {
      c.font = `italic 900 ${size}px "Noto Sans Tamil", Barlow, sans-serif`
      size -= 2
    } while (c.measureText(text).width > w - 28 && size > 16)
    c.fillText(text, w / 2, h / 2 + 2, w - 24)
  })
}

// The other online racer, placed by the distance between the two runners.
// It uses its own materials so it can fade when it would block the camera.
export class OpponentView {
  private kit = new Kit()
  private root = new T.Group()
  private model: RunnerModel
  private tag: T.Sprite

  constructor(scene: T.Scene, player: Player) {
    this.model = new RunnerModel(this.kit, player)
    for (const material of [this.kit.actor, this.kit.fabric, this.kit.neon]) material.transparent = true
    this.tag = new T.Sprite(this.kit.material(new T.SpriteMaterial({ map: nameTag(this.kit, player), depthTest: false, fog: false })))
    this.tag.scale.set(1.7, 0.48, 1)
    this.tag.renderOrder = 5
    const ring = new T.Mesh(this.kit.geometry(new T.RingGeometry(0.62, 0.8, 28)),
      this.kit.material(new T.MeshBasicMaterial({ color: playerColor[player], transparent: true, opacity: 0.75, depthWrite: false })))
    ring.rotation.x = -PI / 2
    ring.position.y = 0.045
    this.root.add(this.model.root, this.tag, ring)
    scene.add(this.root)
  }

  private label = ''

  update(me: Runner, them: Runner, shot: Shot) {
    const tagName = labelFor(them.player, shot.rivalName)
    if (tagName !== this.label) {
      this.label = tagName
      this.tag.material.map = nameTag(this.kit, them.player, tagName)
      this.tag.material.needsUpdate = true
    }
    const gap = them.distance - me.distance
    this.root.visible = !shot.finish && gap > -5.5 && gap < shot.far - 8
    if (!this.root.visible) return
    // Run side by side instead of inside each other when sharing a lane.
    const overlap = clamp(1.4 - Math.abs(them.x - me.x) / 1.6) * clamp(1.5 - Math.abs(gap) / 3)
    const side = them.player === 1 ? -1 : 1
    this.root.position.set(them.x + side * overlap * (shot.reverse ? 1 : 1.3), 0, -gap)
    const { model } = this
    model.root.position.y = them.y
    model.root.rotation.y = PI - them.lean * 0.27
    const t = shot.ready ? shot.time : shot.time - countdown
    if (them.dead) model.animate('fall', 1)
    else if (them.slide) model.animate('slide', them.stride, 1 - them.slide / slideDuration, them.lean)
    else if (them.jump) model.animate('jump', them.stride, them.jump, them.lean)
    else model.animate('run', shot.ready ? t * 13.3 + 1.6 : them.stride, 0, them.lean)
    // Fade when trailing, so the camera never loses the local runner behind them.
    const opacity = shot.reverse ? 1 : clamp(1 + (gap + 0.6) / 2.4, 0.28, 1)
    this.kit.actor.opacity = this.kit.fabric.opacity = this.kit.neon.opacity = opacity
    this.tag.position.set(0, them.y + (them.slide ? 1.9 : 3.15), 0)
    this.tag.visible = !shot.reverse && gap > -2.5
    // Keep the tag a similar size on screen when the runner is near the camera.
    const size = clamp(1 + gap * 0.18, 0.6, 1)
    this.tag.scale.set(1.7 * size, 0.48 * size, 1)
  }

  dispose() {
    this.root.removeFromParent()
    this.kit.dispose()
  }
}
