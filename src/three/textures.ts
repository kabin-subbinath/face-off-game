import { Kit, PI, sides } from './kit'
import { isVillage, powerInfo } from '../game/course'
import type { Power } from '../game/course'

const gradients = [
  ['#161f43', '#404777', '#ff995c'], ['#0b172d', '#384363', '#45beff'],
  ['#0b0d29', '#211b4e', '#ab4bff'], ['#2b3046', '#575977', '#f77758'],
]

// Worn village tar road with red-soil shoulders. Same three lanes as the city.
function villageRoad(kit: Kit) {
  return kit.texture('ground-village', 576, 1280, (c, w, h) => {
    const x = (m: number) => w / 2 + m * 64
    c.fillStyle = '#a45c36'
    c.fillRect(0, 0, w, h)
    const tar = c.createLinearGradient(x(-4.05), 0, x(4.05), 0)
    tar.addColorStop(0, '#6a6663')
    tar.addColorStop(0.18, '#55565a')
    tar.addColorStop(0.5, '#5e5f63')
    tar.addColorStop(0.82, '#525358')
    tar.addColorStop(1, '#6a6663')
    c.fillStyle = tar
    c.fillRect(x(-4.05), 0, 8.1 * 64, h)
    // Dusty, ragged edges where soil has crept onto the tar.
    for (let j = 0; j < h; j += 5) {
      for (const s of sides) {
        c.fillStyle = '#a45c36' + (j % 3 ? 'd0' : '80')
        const reach = 6 + 16 * Math.abs(Math.sin(j * 0.041) * Math.sin(j * 0.013 + s))
        c.fillRect(s < 0 ? x(-4.05) : x(4.05) - reach, j, reach, 5)
      }
    }
    for (let lane = -1; lane <= 1; lane++) {
      c.fillStyle = '#2f30351c'
      for (const s of sides) c.fillRect(x(lane * 2.7 + s * 0.62) - 14, 0, 28, h)
    }
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = Math.random() > 0.5 ? '#ffffff14' : '#14121030'
      c.fillRect(Math.random() * w, Math.random() * h, 1 + 4 * Math.random(), 1 + 2 * Math.random())
    }
    for (const [px, py, pw, ph] of [[-2.9, 150, 1.5, 90], [1.7, 640, 1.9, 130], [-0.6, 1030, 1.1, 70]]) {
      c.fillStyle = '#3c3d42'
      c.fillRect(x(px), py, pw * 64, ph)
    }
    for (const s of sides) {
      c.fillStyle = '#e8b93a'
      c.fillRect(x(3.72 * s) - 4, 0, 8, h)
      c.fillStyle = '#e9e6dc'
      for (let j = 0; j < h; j += 320) c.fillRect(x(1.35 * s) - 4, j, 8, 160)
    }
    for (let i = 0; i < 700; i++) {
      c.fillStyle = i % 2 ? '#7d3f22' : '#c47e4e'
      const s = i % 4 < 2 ? -1 : 1
      c.fillRect(x(s * (4.1 + Math.random() * 0.4)) - 2, Math.random() * h, 4, 4)
    }
  })
}

export function ground(kit: Kit, zone: number) {
  if (isVillage(zone)) return villageRoad(kit)
  return kit.texture('ground' + zone, 576, 1280, (c, w, h) => {
    const [dark, light, reflection] = gradients[zone]
    const fill = c.createLinearGradient(0, 0, w, 0)
    fill.addColorStop(0, dark)
    fill.addColorStop(0.45, light)
    fill.addColorStop(0.55, light)
    fill.addColorStop(1, dark)
    c.fillStyle = fill
    c.fillRect(0, 0, w, h)
    const x = (m: number) => w / 2 + m * 64
    if (zone === 1) {
      for (let lane = -1; lane <= 1; lane++) {
        const m = x(2.7 * lane)
        c.fillStyle = '#0e1328'
        c.fillRect(m - 74, 0, 148, h)
        for (let j = 0; j < 20; j++) {
          c.fillStyle = '#252844'
          c.fillRect(m - 73, j * 64, 146, 45)
          c.fillStyle = '#444d68'
          c.fillRect(m - 73, j * 64 + 40, 146, 5)
          c.fillStyle = '#626982'
          for (const s of sides) c.fillRect(m - 3 + s * 58, j * 64 + 28, 6, 6)
        }
        for (const s of sides) {
          c.fillStyle = '#16132d'
          c.fillRect(m + s * 46 - 8, 0, 16, h)
          c.fillStyle = '#868da7'
          c.fillRect(m + s * 46 - 4, 0, 8, h)
          c.fillStyle = '#c5d0d8'
          c.fillRect(m + s * 46, 0, 2, h)
        }
      }
    } else {
      const tile = zone === 2 ? 128 : 256
      for (let j = 0; j < h; j += tile) {
        c.fillStyle = '#08061b77'
        c.fillRect(0, j, w, 2)
        c.fillStyle = '#abb5eb35'
        c.fillRect(0, j + 3, w, 2)
        if (zone === 3) {
          for (let i = 0; i < w; i += 96) {
            c.fillStyle = '#141b33'
            c.fillRect(i, j, 2, tile)
            for (const k of [8, 81]) c.fillRect(i + k, j + 9, 6, 6)
          }
        }
      }
    }
    for (let i = 0; i < 9200; i++) {
      c.fillStyle = Math.random() > 0.5 ? '#f1f5ff12' : '#130b241f'
      c.fillRect(Math.random() * w, Math.random() * h, 1 + 12 * Math.random(), 0.6 + Math.random() * 1.7)
    }
    c.globalCompositeOperation = 'lighter'
    for (let i = -1; i <= 1; i++) {
      const pos = x(i * 3.64)
      const radius = i ? 89 : 173
      const glint = i === 0 ? reflection : i === -1 ? '#309bff' : '#f73ac4'
      const grad = c.createLinearGradient(pos - radius, 0, pos + radius, 0)
      grad.addColorStop(0, glint + '00')
      grad.addColorStop(0.5, glint + (i ? '39' : '20'))
      grad.addColorStop(1, glint + '00')
      c.fillStyle = grad
      c.fillRect(0, 0, w, h)
      for (let k = 0; k < 1100; k++) {
        c.fillStyle = glint + (k % 8 ? '0c' : '21')
        const dx = Math.pow(Math.random(), 2.3) * radius * (Math.random() - 0.5) * 2
        c.fillRect(pos + dx - 8, Math.random() * h, Math.random() * 24, 1.35)
      }
    }
    c.globalCompositeOperation = 'source-over'
    for (const s of sides) {
      c.fillStyle = zone === 3 ? '#ffaf27' : '#59bdfb'
      c.fillRect(x(4 * s) - 3, 0, 6, h)
      c.fillStyle = '#fff6d2'
      c.fillRect(x(3.88 * s) - 1, 0, 2, h)
      const m = x(s * 1.35)
      if (zone === 2) {
        c.fillStyle = '#a770ff'
        c.fillRect(m - 3, 0, 6, h)
        c.fillStyle = '#e6baff'
        c.fillRect(m - 1, 0, 2, h)
      } else {
        c.fillStyle = '#12153147'
        c.fillRect(m - 5, 0, 10, h)
        for (let j = 0; j < h; j += 320) {
          c.fillStyle = zone === 3 ? '#ffcc52' : '#d2dafe'
          c.fillRect(m - 3.5, j, 7, 155)
          c.fillStyle = '#fff5a7'
          c.fillRect(m - 4, j + 233, 8, 7)
        }
      }
      for (let j = 0; j < h; j += 64) {
        c.fillStyle = zone === 3 ? '#ffb422' : '#101531'
        c.beginPath()
        const left = x(4.25 * s)
        c.moveTo(left - 9, j)
        c.lineTo(left + 9, j + 14)
        c.lineTo(left + 9, j + 39)
        c.lineTo(left - 9, j + 25)
        c.fill()
      }
    }
  })
}

export function towerWindows(kit: Kit, n: number) {
  return kit.texture('building' + n, 256, 768, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h)
    g.addColorStop(0, ['#381d62', '#232a6d', '#302253'][n])
    g.addColorStop(0.7, '#131e4e')
    g.addColorStop(1, '#6261a4')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
    const colors = ['#2854c9', '#5ea9ff', '#8ceaff', '#ffd38b', '#f872b5']
    for (let j = 0; j < h; j += 16) {
      for (let i = 0; i < w; i += 16) {
        c.fillStyle = Math.random() < 0.76 ? '#17174392' : colors[Math.floor(Math.random() * (n + 3))]
        c.fillRect(i + 2, j + 2, 11, 8)
      }
      c.fillStyle = '#0e113a'
      c.fillRect(0, j + 13, w, 3)
      if (j % 128 === 0) {
        c.fillStyle = ['#fa5eba', '#64dbf7', '#7562be'][n]
        c.fillRect(0, j + 12, w, 2)
      }
    }
    for (let i = 0; i <= w; i += 64) {
      c.fillStyle = '#191334'
      c.fillRect(i - 2, 0, 5, h)
      c.fillStyle = '#687cd7'
      c.fillRect(i + 2, 0, 1, h)
    }
  })
}

export function sign(kit: Kit, title: string, tint = '#53eefa', accent = false) {
  return kit.texture(title + tint + accent, 512, 128, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h)
    g.addColorStop(0, '#101533')
    g.addColorStop(0.55, accent ? tint : '#2b2757')
    g.addColorStop(1, '#271142')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
    c.strokeStyle = tint
    c.lineWidth = 5
    c.strokeRect(4, 4, w - 8, h - 8)
    c.fillStyle = tint
    for (let x = 0; x < 80; x += 18) {
      c.beginPath()
      c.moveTo(x, h - 9)
      c.lineTo(x + 23, h - 41)
      c.lineTo(x + 34, h - 41)
      c.lineTo(x + 11, h - 9)
      c.fill()
    }
    c.font = 'italic 900 78px Barlow, sans-serif'
    c.textAlign = 'center'
    c.shadowColor = accent ? '#161334' : tint
    c.shadowBlur = 14
    c.fillStyle = '#fff'
    c.fillText(title, w / 2, h * 0.7, w * 0.78)
    c.fillStyle = '#08072926'
    for (let j = 0; j <= h; j += 4) c.fillRect(0, j, w, 1)
  })
}

export function powerToken(kit: Kit, kind: Power) {
  return kit.texture(kind, 192, 192, c => {
    const color = powerInfo[kind].color
    c.translate(96, 96)
    const g = c.createLinearGradient(0, -90, 0, 90)
    g.addColorStop(0, color)
    g.addColorStop(1, '#141542')
    c.fillStyle = g
    c.beginPath()
    c.arc(0, 0, 92, 0, 2 * PI)
    c.fill()
    c.lineWidth = 8
    c.strokeStyle = '#fff'
    c.stroke()
    c.fillStyle = '#fff'
    c.lineJoin = 'round'
    c.lineCap = 'round'
    c.lineWidth = 13
    if (kind === 'magnet') {
      c.rotate(0.6)
      c.lineWidth = 26
      c.lineCap = 'butt'
      c.beginPath()
      c.moveTo(-39, -48)
      c.lineTo(-39, 7)
      c.arc(0, 7, 39, PI, 0, true)
      c.lineTo(39, -48)
      c.stroke()
      c.fillStyle = color
      for (const s of sides) c.fillRect(s * 39 - 14, -30, 28, 11)
    } else if (kind === 'shield') {
      c.stroke(new Path2D('M0 -55 L47 -36 V-6 Q47 34 0 58 Q-47 34 -47 -6 V-36 Z'))
      c.fill(new Path2D('M0 -32 L27 -22 V-6 Q27 20 0 34 Z'))
    } else if (kind === 'double') {
      c.font = 'italic 900 92px Barlow, sans-serif'
      c.textAlign = 'center'
      c.fillText('2x', -3, 30)
    } else if (kind === 'boost') {
      c.fill(new Path2D('M8 -65 L-48 11 H-12 L-28 67 L52 -13 H12 L38 -65 Z'))
    } else {
      c.beginPath()
      c.arc(0, 0, 54, 0, 2 * PI)
      c.stroke()
      c.stroke(new Path2D('M0 -31 V0 L23 15'))
    }
  })
}