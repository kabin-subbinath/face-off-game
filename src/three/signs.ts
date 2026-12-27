import type * as T from 'three'
import { Kit, PI } from './kit'

export const tamilFont = '"Noto Sans Tamil", sans-serif'
const english = '"Barlow Condensed", Impact, sans-serif'
type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void

// Canvas text does not re-render when a web font arrives, so repaint once it has.
function lettered(kit: Kit, key: string, w: number, h: number, sample: string, draw: Draw): T.Texture {
  let fresh = false
  const texture = kit.texture(key, w, h, (c) => { fresh = true; draw(c, w, h) })
  if (fresh && document.fonts) {
    void Promise.all([
      document.fonts.load(`700 64px ${tamilFont}`, sample),
      document.fonts.load(`800 64px ${english}`),
    ]).then(() => {
      const c = (texture.image as HTMLCanvasElement).getContext('2d')!
      c.clearRect(0, 0, w, h)
      draw(c, w, h)
      texture.needsUpdate = true
    })
  }
  return texture
}

function text(c: CanvasRenderingContext2D, value: string, font: string, color: string, x: number, y: number, width: number) {
  c.font = font
  c.fillStyle = color
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(value, x, y, width)
}

// Tamil Nadu place-name board: black lettering on retroreflective yellow.
export function placeBoard(kit: Kit, tamil: string, name: string) {
  return lettered(kit, 'place-' + name, 768, 384, tamil, (c, w, h) => {
    const paint = c.createLinearGradient(0, 0, w, h)
    paint.addColorStop(0, '#ffd836')
    paint.addColorStop(0.55, '#fbc514')
    paint.addColorStop(1, '#eaae06')
    c.fillStyle = paint
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#15130f'
    c.lineWidth = 12
    c.strokeRect(16, 16, w - 32, h - 32)
    text(c, tamil, `700 112px ${tamilFont}`, '#15130f', w / 2, 122, w - 90)
    c.fillStyle = '#15130f'
    c.fillRect(64, 196, w - 128, 7)
    text(c, name.toUpperCase(), `800 128px ${english}`, '#15130f', w / 2, 286, w - 80)
    // Rivets and road dust.
    for (const x of [40, w - 40]) for (const y of [40, h - 40]) {
      c.fillStyle = '#7b6420'
      c.beginPath()
      c.arc(x, y, 6, 0, 2 * PI)
      c.fill()
    }
    for (let i = 0; i < 500; i++) {
      c.fillStyle = '#7a4a1812'
      c.fillRect((i * 137.5) % w, h - ((i * 29.3) % 60), 5, 3)
    }
  })
}

export function shopSign(kit: Kit, tamil: string, name: string, background: string, color = '#fff') {
  return lettered(kit, 'shop-' + name, 512, 192, tamil, (c, w, h) => {
    c.fillStyle = background
    c.fillRect(0, 0, w, h)
    c.strokeStyle = color
    c.lineWidth = 6
    c.strokeRect(9, 9, w - 18, h - 18)
    text(c, tamil, `700 66px ${tamilFont}`, color, w / 2, 66, w - 44)
    text(c, name, `800 58px ${english}`, color, w / 2, 141, w - 44)
  })
}

// Green overhead highway sign.
export function highwaySign(kit: Kit, key: string, tamil: string, name: string) {
  return lettered(kit, 'highway-' + key, 1024, 256, tamil, (c, w, h) => {
    c.fillStyle = '#06683c'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#f4fff8'
    c.lineWidth = 8
    c.strokeRect(12, 12, w - 24, h - 24)
    c.fillStyle = '#f4fff8'
    c.fillRect(36, 54, 130, 70)
    text(c, 'NH 44', `800 52px ${english}`, '#06683c', 101, 91, 118)
    text(c, tamil, `700 70px ${tamilFont}`, '#f4fff8', w / 2 + 70, 86, w - 260)
    text(c, `${name}  ↑`, `800 82px ${english}`, '#f4fff8', w / 2, 183, w - 80)
  })
}
