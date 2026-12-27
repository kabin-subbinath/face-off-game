import * as T from 'three'
import { countdown, slideDuration } from '../game/session'
import type { Runner, Session, Player } from '../game/session'
import { isVillage, sectionAt, zoneAt } from '../game/course'
import { OpponentView } from './opponent'
import { Kit, clamp, PI, smooth } from './kit'
import { createRenderer, lighting } from './studio'
import { RunnerModel } from './runner'
import { Monster } from './monster'
import { Scenery } from './scenery'
import { ItemView } from './items'
import { viewport } from './viewport'

type Mood = { fog: number; rim: number; sky: number; dust: number; near: number; sun: number; bounce: number }
const city = { near: 15, sun: 2.086, bounce: 0x8977d2 }
const rural = { near: 27, sun: 2.2, bounce: 0x9a9c62 }
const palette: Mood[] = [
  { fog: 0xfda28e, rim: 0xff8773, sky: 0xfff4ff, dust: 0xffbc5e, ...city },
  { fog: 0x547aad, rim: 0x47ccff, sky: 0xc8e5ff, dust: 0x84d6ff, ...city, near: 7 },
  { fog: 0x3c267e, rim: 0xff38cc, sky: 0xc1b3ff, dust: 0xea67ff, ...city, near: 7, sun: 1.33 },
  { fog: 0xe59878, rim: 0xffb360, sky: 0xffe7c4, dust: 0xff6a24, ...city },
  { fog: 0xbcd9ee, rim: 0xffd59a, sky: 0xeaf6ff, dust: 0xffe9b0, ...rural }, // Kavalkinaru
  { fog: 0xc2d4e2, rim: 0xffc48a, sky: 0xf2f8ff, dust: 0xffc58a, ...rural }, // Panagudi
  { fog: 0xaad8e4, rim: 0x9fe8ff, sky: 0xe6fbff, dust: 0xc9f7ff, ...rural }, // Pambankulam
  { fog: 0xe6d2b0, rim: 0xffb877, sky: 0xfff3dc, dust: 0xffd08a, ...rural }, // Kalanthapanai
  { fog: 0xc1e3cc, rim: 0xd8ff9a, sky: 0xf1fff0, dust: 0xe4ffb0, ...rural }, // Vadalivillai
  { fog: 0xc6d8f0, rim: 0xffc2a0, sky: 0xf4f7ff, dust: 0xffe0c0, ...rural }, // Vallioor
  { fog: 0xf3c58e, rim: 0xff9a55, sky: 0xffedd6, dust: 0xffc466, ...rural, sun: 2.05 }, // Tirunelveli
]

// Where a distance sits between two neighbouring areas, for soft transitions.
function blendAt(d: number) {
  const { zone, start, end } = sectionAt(d)
  const span = 56
  if (d > end - span / 2) return { from: zone, to: zoneAt(end), t: (d - end + span / 2) / span }
  if (start > 0 && d < start + span / 2) return { from: zoneAt(start - 1), to: zone, t: (d - start + span / 2) / span }
  return { from: zone, to: zone, t: 0 }
}

// A second sky painted over the first while crossing from city to countryside.
function skyFade(kit: Kit, map: T.Texture) {
  const material = kit.material(new T.ShaderMaterial({
    uniforms: { map: { value: map }, repeat: { value: new T.Vector2(1, 1) }, offset: { value: new T.Vector2() }, opacity: { value: 0 } },
    vertexShader: `uniform vec2 repeat; uniform vec2 offset; varying vec2 vUv;
      void main() { vUv = uv * repeat + offset; gl_Position = vec4(position.xy, 1., 1.); }`,
    fragmentShader: `uniform sampler2D map; uniform float opacity; varying vec2 vUv;
      void main() {
        gl_FragColor = vec4(texture2D(map, vUv).rgb, opacity);
        #include <colorspace_fragment>
      }`,
    depthTest: false, depthWrite: false,
    blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor,
  }))
  const mesh = new T.Mesh(kit.geometry(new T.PlaneGeometry(2, 2)), material)
  mesh.frustumCulled = false
  mesh.renderOrder = -1
  return mesh
}

function bubble(kit: Kit) {
  const material = kit.material(new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { tint: { value: new T.Color(0x39ddff) }, pulse: { value: 0 } },
    vertexShader: `varying float edge; varying float lat;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position,1.);
        edge = 1. - max(0., dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
        lat = position.y;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float edge; varying float lat; uniform vec3 tint; uniform float pulse;
      void main() {
        float wave = pow(.5+.5*sin(14.*lat+4.*pulse),8.);
        gl_FragColor = vec4(tint, .04 + .11*wave + 1.1*pow(edge,2.3));
        #include <colorspace_fragment>
      }`,
  }))
  return new T.Mesh(kit.geometry(new T.SphereGeometry(1, 32, 24)), material)
}

class Particles {
  mist: T.Points<T.BufferGeometry, T.PointsMaterial>
  sparks: T.Points<T.BufferGeometry, T.PointsMaterial>
  streaks: T.LineSegments<T.BufferGeometry, T.LineBasicMaterial>
  constructor(kit: Kit, scene: T.Scene) {
    const points: number[] = [], lines: number[] = [], flash: number[] = []
    for (let i = 0; i < 165; i++) {
      const side = (i % 2 ? 1 : -1)
      const x = side * (1.26 + Math.random() * 6.47), y = Math.random() * 6.69
      const z = 5 - 37 * Math.random()
      points.push(x, y, z)
      if (i < 57) lines.push(x, y, z, x, y, z + Math.random() * 2.386)
      if (i < 17) flash.push(Math.sin(2.386 * i), Math.cos(2.386 * i), Math.sin(4.273 * i))
    }
    const geometry = (list: number[]) => {
      const geo = kit.geometry(new T.BufferGeometry())
      geo.setAttribute('position', new T.Float32BufferAttribute(list, 3))
      return geo
    }
    this.mist = new T.Points(geometry(points), kit.material(new T.PointsMaterial({
      transparent: true, color: 0xffbc5e, size: 0.051, opacity: 0.9, depthWrite: false, blending: T.AdditiveBlending,
    })))
    this.streaks = new T.LineSegments(geometry(lines), kit.material(new T.LineBasicMaterial({
      transparent: true, opacity: 0.47, color: 0x79efff, depthWrite: false, blending: T.AdditiveBlending,
    })))
    this.sparks = new T.Points(geometry(flash), kit.material(new T.PointsMaterial({
      transparent: true, color: 0xffdc58, size: 0.095, depthWrite: false, blending: T.AdditiveBlending,
    })))
    scene.add(this.mist, this.sparks, this.streaks)
  }

  update(r: Runner, d: number, time: number, zone: number) {
    this.mist.material.color.setHex(palette[zone].dust)
    this.mist.position.y = Math.sin(time * 0.687) * 0.51
    this.mist.position.z = d % 14.56
    this.streaks.visible = r.timers.boost > 0 || r.timers.slow > 0
    this.streaks.position.z = d % 15.85
    this.streaks.material.color.setHex(r.timers.boost ? 0xffb340 : 0x32e6c2)
    const flash = Math.max(r.coinFlash / 0.19, r.smashFlash / 0.35, (r.powerFlash - 0.8) / 0.4)
    this.sparks.visible = flash > 0
    this.sparks.material.opacity = flash
    this.sparks.material.color.setHex(r.smashFlash ? 0xffffff : r.powerFlash > 0.8 ? 0x82f2ff : 0xffdc58)
    this.sparks.rotation.y = time * 3.393
    this.sparks.position.set(r.x, r.y + 1.12, 0)
    this.sparks.scale.setScalar((1.285 - flash) * (r.smashFlash ? 2 : 0.722))
  }
}

export class RaceView {
  private kit = new Kit()
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(56, 1, 0.1, 130)
  private lights = lighting(this.scene)
  private scenery = new Scenery(this.kit)
  private items = new ItemView(this.kit)
  private models = new Map<Player, RunnerModel>()
  private monster = new Monster(this.kit)
  private shield = bubble(this.kit)
  private backdrop = this.kit.image('/art/skyline.webp')
  private countryside = this.kit.image('/art/village.webp')
  private fade = skyFade(this.kit, this.countryside)
  private tint = new T.Color()
  private opponent?: OpponentView
  private fog = new T.Fog(0xfda28e, 16, 95)
  private particles = new Particles(this.kit, this.scene)
  private shadow = this.kit.decal(this.scene, this.kit.glow('#08081b', true), [0, 0.029, 0], 1.892, 1.188, [-PI / 2, 0, 0], 'alpha')
  private giantShadow = this.kit.decal(this.scene, this.kit.glow('#05051c', true), [0, 0.024, 0], 8, 6, [-PI / 2, 0, 0], 'alpha')
  private detailed: boolean
  private elapsed = 0
  private frames = 0

  constructor(canvas: HTMLCanvasElement, detailed: boolean) {
    this.detailed = detailed
    this.renderer = createRenderer(canvas, detailed)
    this.renderer.setClearColor(0x292357, 1)
    this.backdrop.wrapT = this.countryside.wrapT = T.MirroredRepeatWrapping
    this.scene.fog = this.fog
    this.scene.add(this.items.root, this.scenery.root, this.monster.root, this.shield, this.fade)
  }

  render(match: Session, frameTime: number) {
    const { renderer } = this
    const width = renderer.domElement.clientWidth, height = renderer.domElement.clientHeight
    if (!width || !height) return
    this.elapsed += frameTime
    this.frames++
    if (this.elapsed > 2.5) {
      const fps = this.frames / this.elapsed
      if (fps < 34 && renderer.getPixelRatio() > 0.81) {
        renderer.setPixelRatio(Math.max(0.8, renderer.getPixelRatio() * 0.82))
      }
      this.elapsed = this.frames = 0
    }
    const canvas = renderer.domElement
    const ratio = renderer.getPixelRatio()
    if (canvas.width !== Math.floor(width * ratio) || canvas.height !== Math.floor(height * ratio)) {
      renderer.setSize(width, height, false)
    }
    const split = match.runners.length === 2
    match.runners.forEach((runner, i) => {
      const { x, top, w, h } = viewport(width, height, i, split)
      const y = height - h - top
      renderer.setScissor(x, y, w, h)
      renderer.setViewport(x, y, w, h)
      renderer.clear()
      this.draw(match, runner, w / h)
    })
  }

  private draw(match: Session, r: Runner, aspect: number) {
    const { camera, renderer, scene, monster, items, lights, backdrop, shield, models, shadow } = this
    const { clock, phase } = match
    const ready = phase === 'countdown'
    const finish = phase === 'finish' || phase === 'results'
    const time = ready ? clock : clock + countdown
    const reverse = (ready && clock < countdown * 2 / 3) || finish
    let model = models.get(r.player)
    if (!model) {
      model = new RunnerModel(this.kit, r.player)
      models.set(r.player, model)
      scene.add(model.root)
    }
    models.forEach(current => { current.root.visible = current.player === r.player })
    const narrow = clamp((1 - aspect) * 1.923)
    const d = ready ? (clock - countdown) * 12 : r.distance
    const zone = zoneAt(d)
    const { from, to, t } = blendAt(d)
    const a = palette[from], z = palette[to]
    const mix = (x: number, y: number) => x + (y - x) * t
    const colour = (out: T.Color, x: number, y: number) => out.setHex(x).lerp(this.tint.setHex(y), t)
    const countryside = mix(isVillage(from) ? 1 : 0, isVillage(to) ? 1 : 0)
    const far = this.detailed ? 94 : 73
    // The open countryside has clearer air, so it is drawn a little further.
    const reach = far + (countryside > 0 ? 14 : 0)
    colour(this.fog.color, a.fog, z.fog)
    this.fog.far = reach
    this.fog.near = mix(a.near, z.near)
    colour(lights.sky.color, a.sky, z.sky)
    colour(lights.sky.groundColor, a.bounce, z.bounce)
    if (reverse) lights.rim.color.setHex(0x6496ff)
    else colour(lights.rim.color, a.rim, z.rim)
    lights.sun.intensity = mix(a.sun, z.sun) + Math.sin(d * 0.548) * 0.129 * (1 - countryside)
    this.scenery.update(d, reverse, reach)
    items.root.visible = !reverse
    if (!reverse) items.update(r, time, far)
    this.particles.update(r, d, time, zone)

    const y = finish ? r.y * (1 - smooth(clock * 3.6)) : r.y
    model.root.position.set(r.x, y, 0)
    model.root.rotation.y = PI + (reverse ? 0.143 : -r.lean * 0.27)
    if (finish) model.animate(r.dead ? 'fall' : 'win', clock)
    else if (r.slide) model.animate('slide', r.stride, 1 - r.slide / slideDuration, r.lean)
    else if (r.jump) model.animate('jump', r.stride, r.jump, r.lean)
    else model.animate('run', ready ? clock * 13.3 : r.stride, 0, r.lean)
    shadow.position.set(r.x, 0.026, finish && r.dead ? -0.669 : 0)
    shadow.scale.set(1.99 - 0.21 * y, (r.slide || finish) ? 2.663 : 1.484, 1)
    shield.visible = !(finish || ready) && !!(r.timers.shield || r.immune || r.timers.boost)
    if (shield.visible) {
      shield.material.uniforms.tint.value.setHex(r.timers.boost ? 0xff9b18 : 0x39ddff)
      shield.material.uniforms.pulse.value = time
      shield.position.set(r.x, y + (r.slide ? 0.611 : 1.222), 0)
      shield.scale.set(1.006, r.slide ? 0.823 : 1.401, r.slide ? 1.616 : 1.123)
    }

    camera.aspect = aspect
    monster.root.visible = reverse && (ready || r.dead)
    this.giantShadow.visible = monster.root.visible
    if (reverse) {
      const capture = finish && r.dead
      const shake = capture ? (1 - smooth(clock * 2.3)) * 0.112 : 0
      const z = finish ? (capture ? -5.699 : -4.543) : -4.791 - 0.789 * smooth(clock / 1.81)
      const x = finish ? 1.154 * (r.x > 0 ? -1 : 1) : -1.461 + clock * 0.795
      camera.fov = (capture ? 53 : finish ? 47 : 51) + narrow * 12
      camera.position.set(r.x + x + shake * Math.sin(clock * 114), (capture ? 2.279 : 1.396) + shake * Math.cos(clock * 96), z)
      camera.lookAt(r.x, capture ? 1.475 : finish ? 1.41 : 1.765, 0)
      if (monster.root.visible) {
        monster.root.scale.setScalar(capture ? 1.156 : 1.35)
        monster.root.position.set(r.x - (capture ? 0.264 : 0.59), 0, capture ? 5.968 - 3.145 * smooth(clock * 0.86) : 5.793 - 0.53 * clock)
        this.giantShadow.position.set(monster.root.position.x, 0.024, monster.root.position.z)
        monster.root.rotation.y = PI
        monster.animate(time)
      }
    } else {
      const extra = Math.min(r.timers.boost, 1)
      camera.fov = 56 + narrow * 10 + extra * 5 + (ready ? smooth((countdown - clock) * 1.14) * 7.1 : 0)
      camera.position.set(r.x * (0.6 + 0.085 * narrow), 5.055 + narrow * 0.85 + y * 0.216, 6.907 + narrow * 1.47)
      camera.rotation.set(-0.242 + narrow * 0.041, 0, r.lean * -0.022)
    }
    camera.updateProjectionMatrix()
    if (match.rival) {
      this.opponent ??= new OpponentView(scene, match.rival.player)
      this.opponent.update(r, match.rival, { time, ready, finish, reverse, far, rivalName: match.rivalName })
    }
    const rx = Math.min(1, 0.766 * aspect + 0.103)
    const ry = clamp(rx * 1.777 / aspect, 0.81, reverse ? 1.064 : 1.26)
    const skyX = clamp((1 - rx) / 2 - 0.014 + r.x * 0.006, 0, 1 - rx)
    const skyY = 0.465 - (reverse ? 0.517 : 0.786 - narrow * 0.058) * ry
    backdrop.repeat.set(rx, ry)
    backdrop.offset.set(skyX, skyY)
    // The village painting has a slightly higher horizon than the city one.
    const { countryside: rural, fade } = this
    rural.repeat.set(rx, ry)
    rural.offset.set(skyX, skyY + 0.05)
    const sky = countryside >= 1 ? rural : backdrop
    scene.background = sky.image ? sky : null
    fade.visible = countryside > 0 && countryside < 1 && !!rural.image
    if (fade.visible) {
      const u = fade.material.uniforms
      u.repeat.value.copy(rural.repeat)
      u.offset.value.copy(rural.offset)
      u.opacity.value = countryside
    }
    renderer.render(scene, camera)
  }

  dispose() {
    this.items.dispose()
    this.opponent?.dispose()
    this.kit.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}