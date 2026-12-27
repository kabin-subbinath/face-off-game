import * as T from 'three'
import { Kit, PI, Parts } from './kit'
import { RunnerModel } from './runner'
import type { Player } from '../game/session'

export function createRenderer(canvas: HTMLCanvasElement, detailed: boolean) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: detailed, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, detailed ? 1.65 : 1))
  renderer.setClearColor(0, 0)
  renderer.autoClear = false
  renderer.setScissorTest(true)
  return renderer
}

export function lighting(scene: T.Scene) {
  const sky = new T.HemisphereLight(0xfff2ff, 0x8977d2, 1.56)
  const sun = new T.DirectionalLight(0xffe1c4, 2.08)
  sun.position.set(-2.5, 4.5, 4.6)
  const rim = new T.DirectionalLight(0x6caeff, 2.42)
  rim.position.set(2.42, 2, -3)
  scene.add(sky, sun, rim)
  return { sky, sun, rim }
}

export class Studio {
  private kit = new Kit()
  private renderer: T.WebGLRenderer
  private camera = new T.PerspectiveCamera(35, 1, 0.1, 20)
  private scene = new T.Scene()
  private models: RunnerModel[]
  private stage: T.Group
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = createRenderer(canvas, true)
    lighting(this.scene)
    this.models = [new RunnerModel(this.kit, 1), new RunnerModel(this.kit, 2)]
    this.stage = new T.Group()
    const b = new Parts(this.kit, this.stage)
    b.cyl('#222043', [0, -0.072, 0], 0.892, 0.984, 0.144, undefined, 48)
    b.cyl('*#53ebff', [0, -0.029, 0], 0.92, 0.933, 0.026, undefined, 48)
    b.finish()
    this.kit.decal(this.stage, this.kit.glow('#050729', true), [0, 0.007, 0], 1.45, 1.08, [-PI / 2, 0, 0], 'alpha')
    this.scene.add(this.models[0].root, this.models[1].root, this.stage)
    this.camera.position.set(0, 1.43, 4.97)
    this.camera.lookAt(0, 1.151, 0)
  }

  render(time: number, selected?: Player) {
    const { renderer, camera, models } = this
    const canvas = renderer.domElement
    const width = canvas.clientWidth, height = canvas.clientHeight
    if (!width || !height) return
    if (canvas.width !== Math.floor(width * renderer.getPixelRatio()) || canvas.height !== Math.floor(height * renderer.getPixelRatio())) {
      renderer.setSize(width, height, false)
    }
    const half = Math.floor(width / 2)
    camera.aspect = half / height
    camera.fov = Math.max(35, Math.atan(0.197 / camera.aspect) * 360 / PI)
    camera.updateProjectionMatrix()
    models.forEach((model, index) => {
      const active = !selected || selected === model.player
      model.root.visible = true
      models[1 - index].root.visible = false
      this.stage.scale.setScalar(active ? 0.91 : 0.74)
      model.root.rotation.y = (index === 0 ? 0.225 : -0.245) + (active ? 0.183 : 0.061) * Math.sin(time * 1.32)
      model.animate('idle', time + index * 0.64)
      renderer.setViewport(half * index, 0, half, height)
      renderer.setScissor(half * index, 0, half, height)
      renderer.clear()
      renderer.render(this.scene, camera)
    })
  }

  dispose() {
    this.kit.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}