import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export type Point = [number, number, number]
export type Painter = (ctx: CanvasRenderingContext2D, w: number, h: number) => void
export const PI = Math.PI
export const sides = [-1, 1] as const
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const smooth = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n))
const origin: Point = [0, 0, 0]
const one: Point = [1, 1, 1]
const cube = new T.BoxGeometry()
const spheres = [new T.SphereGeometry(1, 8, 6), new T.SphereGeometry(1, 16, 10), new T.SphereGeometry(1, 28, 18)]

export function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const child = new T.Group()
  parent.add(child)
  child.position.set(x, y, z)
  return child
}

// One kit per WebGL context. Geometry and texture ownership stays here even
// when a track chunk or a collectible is temporarily outside the scene.
export class Kit {
  private geometries = new Set<T.BufferGeometry>()
  private materials = new Set<T.Material>()
  private textures = new Map<string, T.Texture>()
  private decals = new Map<string, T.MeshBasicMaterial>()
  readonly world = this.material(new T.MeshPhongMaterial({ vertexColors: true, shininess: 26, specular: 0x20243c }))
  readonly actor = this.material(new T.MeshPhongMaterial({ vertexColors: true, shininess: 24, specular: 0x353346 }))
  readonly fabric = this.material(this.actor.clone())
  readonly neon = this.material(new T.MeshBasicMaterial({ vertexColors: true }))
  readonly plane = this.geometry(new T.PlaneGeometry())

  constructor() {
    // A two-tone rim keeps dark hair and jackets readable against the skyline.
    this.actor.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.0);
        outgoingLight += mix(vec3(.05,.43,.95),vec3(.92,.25,.12),normal.x*.5+.5) * edge * .68;
        #include <opaque_fragment>
      `)
    }
    const fabric = this.texture('twill', 128, 128, (ctx, w, h) => {
      const thread = ctx.createImageData(w, h)
      for (let i = 0; i < w * h; i++) {
        const stripe = (i + Math.floor(i / w) * 2) % 4
        const light = 255 - Math.random() * 13 - (stripe === 0 ? 18 : 0)
        thread.data.set([light, light, light, 255], i * 4)
      }
      ctx.putImageData(thread, 0, 0)
    })
    fabric.wrapS = fabric.wrapT = T.RepeatWrapping
    this.fabric.map = fabric
    this.fabric.onBeforeCompile = this.actor.onBeforeCompile
    this.fabric.shininess = 16
  }

  geometry<G extends T.BufferGeometry>(geo: G): G { this.geometries.add(geo); return geo }
  material<M extends T.Material>(mat: M): M { this.materials.add(mat); return mat }

  image(url: string) {
    const existing = this.textures.get(url)
    if (existing) return existing
    const texture = new T.TextureLoader().load(url)
    texture.colorSpace = T.SRGBColorSpace
    this.textures.set(url, texture)
    return texture
  }

  texture(key: string, w: number, h: number, paint: Painter) {
    const existing = this.textures.get(key)
    if (existing) return existing
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    paint(canvas.getContext('2d')!, w, h)
    const texture = new T.CanvasTexture(canvas)
    texture.colorSpace = T.SRGBColorSpace
    texture.anisotropy = 4
    this.textures.set(key, texture)
    return texture
  }

  decal(parent: T.Object3D, map: T.Texture, p: Point, w: number, h: number, rot: Point = origin, blend: 'solid' | 'alpha' | 'add' = 'solid') {
    const key = map.uuid + blend
    let mat = this.decals.get(key)
    if (!mat) {
      mat = this.material(new T.MeshBasicMaterial({ map, transparent: blend !== 'solid',
        depthWrite: blend === 'solid', blending: blend === 'add' ? T.AdditiveBlending : T.NormalBlending }))
      this.decals.set(key, mat)
    }
    const mesh = new T.Mesh(this.plane, mat)
    mesh.position.set(...p)
    mesh.scale.set(w, h, 1)
    mesh.rotation.set(...rot)
    parent.add(mesh)
    return mesh
  }

  glow(color: string, shadow = false) {
    return this.texture(`glow${color}${shadow}`, 96, 96, (ctx, w) => {
      const r = w / 2
      const grad = ctx.createRadialGradient(r, r, 0, r, r, r)
      grad.addColorStop(0, color + (shadow ? 'dd' : 'ff'))
      grad.addColorStop(0.45, color + (shadow ? '96' : '60'))
      grad.addColorStop(1, color + '00')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, w, w)
    })
  }

  dispose() {
    this.geometries.forEach(g => g.dispose())
    this.materials.forEach(m => m.dispose())
    this.textures.forEach(t => t.dispose())
  }
}

function batch() { return { points: [] as number[], normals: [] as number[], colors: [] as number[], indices: [] as number[] } }

// Bake fixed parts into indexed vertex-color batches, not a draw call per
// detail. A leading '*' marks unlit neon, '/' gives a bottom-to-top gradient.
export class Parts {
  private lit = batch()
  private glow = batch()
  private kit: Kit
  private parent: T.Object3D
  private actor: boolean | 'fabric'
  constructor(kit: Kit, parent: T.Object3D, actor: boolean | 'fabric' = false) {
    this.kit = kit
    this.parent = parent
    this.actor = actor
  }

  add(geo: T.BufferGeometry, tint: string, p: Point = origin, rot: Point | T.Quaternion = origin, scale: Point = one) {
    const unlit = tint.startsWith('*')
    const out = unlit ? this.glow : this.lit
    const [c1, c2] = (unlit ? tint.slice(1) : tint).split('/')
    const lo = new T.Color(c1)
    const hi = c2 ? new T.Color(c2) : lo
    if (c2 && !geo.boundingBox) geo.computeBoundingBox()
    const minY = geo.boundingBox?.min.y || 0
    const height = (geo.boundingBox?.max.y ?? 0) - minY || 1
    const q = rot instanceof T.Quaternion ? rot : new T.Quaternion().setFromEuler(new T.Euler(...rot))
    const mat = new T.Matrix4().compose(new T.Vector3(...p), q, new T.Vector3(...scale))
    const normals = new T.Matrix3().getNormalMatrix(mat)
    const pos = geo.getAttribute('position'), normal = geo.getAttribute('normal')
    const index = out.points.length / 3
    const v = new T.Vector3()
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mat)
      out.points.push(v.x, v.y, v.z)
      v.fromBufferAttribute(normal, i).applyNormalMatrix(normals)
      out.normals.push(v.x, v.y, v.z)
      const t = c2 ? (pos.getY(i) - minY) / height : 0
      out.colors.push(lo.r + (hi.r - lo.r) * t, lo.g + (hi.g - lo.g) * t, lo.b + (hi.b - lo.b) * t)
    }
    if (geo.index) {
      for (const i of geo.index.array) out.indices.push(index + i)
    } else for (let i = 0; i < pos.count; i++) out.indices.push(index + i)
    return this
  }

  box(c: string, p: Point, size: Point, radius = 0, rot: Point = origin) {
    return radius ? this.add(new RoundedBoxGeometry(...size, 1, radius), c, p, rot) : this.add(cube, c, p, rot, size)
  }

  ball(c: string, p: Point, radii: Point, rot: Point = origin, quality = 1) {
    return this.add(spheres[quality], c, p, rot, radii)
  }

  cyl(c: string, p: Point, top: number, base: number, length: number, rot: Point = origin, n = 14) {
    return this.add(new T.CylinderGeometry(top, base, length, n), c, p, rot)
  }

  rod(c: string, a: Point, b: Point, r: number, r2 = r, n = 10) {
    const from = new T.Vector3(...a), to = new T.Vector3(...b)
    const dir = to.clone().sub(from)
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.clone().normalize())
    return this.add(new T.CylinderGeometry(r2, r, dir.length(), n), c, from.lerp(to, 0.5).toArray(), q)
  }

  pipe(c: string, path: Point[], r: number, closed = false, segments = path.length * 3) {
    const curve = new T.CatmullRomCurve3(path.map(v => new T.Vector3(...v)), closed)
    return this.add(new T.TubeGeometry(curve, segments, r, 6, closed), c)
  }

  lock(c: string, path: Point[], r: number) {
    const curve = new T.CatmullRomCurve3(path.map(v => new T.Vector3(...v)))
    const segments = path.length * 4
    const geo = new T.TubeGeometry(curve, segments, r, 9, false)
    const pos = geo.attributes.position, normal = geo.attributes.normal
    const v = new T.Vector3()
    for (let i = 0; i <= segments; i++) {
      const t = i / segments
      const center = curve.getPointAt(t)
      const tangent = curve.getTangentAt(t)
      const width = Math.sin(PI * t) ** 0.48
      for (let k = 0; k <= 9; k++) {
        const j = i * 10 + k
        v.fromBufferAttribute(pos, j).sub(center).multiplyScalar(width).add(center)
        pos.setXYZ(j, v.x, v.y, v.z)
        v.fromBufferAttribute(normal, j).addScaledVector(tangent, (t * 2 - 1) * (1 - width) * 1.3).normalize()
        normal.setXYZ(j, v.x, v.y, v.z)
      }
    }
    return this.add(geo, c)
  }

  // Elliptical, independently offset cross-sections for sculpted silhouettes.
  form(c: string, rings: [number, number, number, number?][], p: Point = origin, n = 18) {
    const vertices: number[] = [], indices: number[] = []
    rings.forEach(([y, rx, rz, z = 0], row) => {
      for (let i = 0; i < n; i++) {
        const a = i / n * PI * 2
        vertices.push(Math.sin(a) * rx, y, z + Math.cos(a) * rz)
        if (!row) continue
        const k = row * n + i, j = row * n + ((i + 1) % n)
        indices.push(k - n, j - n, k, k, j - n, j)
      }
    })
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    return this.add(geo, c, p)
  }

  finish() {
    for (const b of [this.lit, this.glow]) {
      if (!b.indices.length) continue
      const geo = this.kit.geometry(new T.BufferGeometry())
      geo.setAttribute('position', new T.Float32BufferAttribute(b.points, 3))
      geo.setAttribute('normal', new T.Float32BufferAttribute(b.normals, 3))
      geo.setAttribute('color', new T.Float32BufferAttribute(b.colors, 3))
      geo.setIndex(b.indices)
      const mat = b === this.glow ? this.kit.neon : this.actor === 'fabric' ? this.kit.fabric : this.actor ? this.kit.actor : this.kit.world
      if (mat === this.kit.fabric) {
        const uv = new Float32Array(b.points.length / 3 * 2)
        for (let i = 0, j = 0; i < b.points.length; i += 3) {
          uv[j++] = b.points[i] + 0.72 * b.points[i + 2]
          uv[j++] = b.points[i + 1] + 0.21 * b.points[i + 2]
        }
        geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
      }
      this.parent.add(new T.Mesh(geo, mat))
    }
    return this.parent
  }
}