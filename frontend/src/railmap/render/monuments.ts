import type { Landmark } from '../core/places'
import { arch, dome, finial, pavilion, turned, windows } from './shapes'
import { lighthouse } from './props'
import type { Solid, Vec } from './solid'

/**
 * Landmarks seen from the train, drawn here for Safarnama. They are simple likenesses made from the
 * building's real footprint and height: x runs along its long side, y across it, z up from the ground.
 */
type Draw = (s: Solid, site: Landmark) => void
const { cos, sin, PI, max } = Math
const marble = 0xf5f1e8,
  red = 0xb4553a,
  sand = 0xd8b98a,
  cream = 0xefe3c4,
  gold = 0xe9b949,
  shade = 0x57453e
const corners: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]]

/** Battlements around a rectangle. */
function crenels(s: Solid, col: number, w: number, d: number, z: number, step: number, h: number) {
  for (const [len, across, axis] of [[w, d, 'x'], [d, w, 'y']] as const) {
    const n = Math.floor(len / step)
    for (let i = 0; i <= n; i++) {
      const u = -len / 2 + (i * len) / n
      for (const side of [-1, 1]) {
        const v = (side * across) / 2
        if (axis === 'x') s.box(col, u, v, z + h / 2, step * 0.5, 0.9, h)
        else s.box(col, v, u, z + h / 2, 0.9, step * 0.5, h)
      }
    }
  }
}
function minaret(s: Solid, col: number, x: number, y: number, z: number, r: number, h: number, cap = col) {
  turned(s, col, x, y, [[r, z], [r * 0.72, z + h * 0.84]], 12)
  for (const t of [0.3, 0.58, 0.84]) turned(s, col, x, y, [[r * 0.8, z + h * t - r * 0.5], [r * 1.35, z + h * t], [r * 1.35, z + h * t + r * 0.24], [r * 0.7, z + h * t + r * 0.24]], 12)
  pavilion(s, col, cap, x, y, z + h * 0.85, r * 0.92, h * 0.15)
}
/** A Mughal tomb: a plinth, a block with great arches on all sides, a dome and corner pavilions. */
function tomb(s: Solid, o: { size: number; plinth: number; plinthSize: number; body: number; dome: number; drum: number; wall: number; trim: number; cap: number; bulge: number }) {
  const { size, plinth, body, wall, trim } = o
  s.box(trim, 0, 0, plinth / 2 - 0.5, o.plinthSize, o.plinthSize, plinth + 1)
  for (const axis of ['x', 'y'] as const)
    for (const side of [-1, 1]) {
      const n = Math.round(o.plinthSize / 6)
      for (let i = 0; i < n; i++) arch(s, shade, axis, side, o.plinthSize / 2 + 0.05, -o.plinthSize / 2 + ((i + 0.5) * o.plinthSize) / n, 0.4, 3, plinth * 0.7)
    }
  s.box(wall, 0, 0, plinth + body / 2, size, size, body)
  for (const axis of ['x', 'y'] as const)
    for (const side of [-1, 1]) {
      const bay = size * 0.36
      if (axis === 'x') s.box(wall, (side * size) / 2, 0, plinth + body * 0.58, size * 0.05, bay * 1.25, body * 1.16)
      else s.box(wall, 0, (side * size) / 2, plinth + body * 0.58, bay * 1.25, size * 0.05, body * 1.16)
      arch(s, trim, axis, side, size * 0.525 + 0.05, 0, plinth, bay * 1.05, body * 1.06)
      arch(s, shade, axis, side, size * 0.525 + 0.12, 0, plinth, bay * 0.86, body * 0.92)
      for (const u of [-0.35, 0.35]) {
        arch(s, shade, axis, side, size / 2 + 0.06, u * size, plinth + 0.3, size * 0.13, body * 0.42)
        arch(s, shade, axis, side, size / 2 + 0.06, u * size, plinth + body * 0.5, size * 0.13, body * 0.42)
      }
    }
  const roof = plinth + body
  const r = o.dome * 0.5
  s.column(wall, 0, 0, roof, r * 0.94, o.drum, r * 0.94, 20)
  dome(s, o.cap, 0, 0, roof + o.drum, r, r * 1.5, o.bulge, 22)
  finial(s, 0, 0, roof + o.drum + r * 1.45, r * 0.55)
  for (const [x, y] of corners) pavilion(s, wall, o.cap, x * size * 0.33, y * size * 0.33, roof, size * 0.08, size * 0.24)
}
function garden(s: Solid, w: number, d: number, y: number) {
  s.box(0x7fae62, 0, y, -0.1, w, d, 0.5)
  s.box(0xe6dcc8, 0, y, 0.18, 9, d, 0.14)
  s.box(0x6fb6cf, 0, y, 0.27, 5, d * 0.92, 0.1)
  s.box(0xe6dcc8, 0, y, 0.2, w, 7, 0.14)
  for (let i = 0; i < 12; i++)
    for (const side of [-1, 1]) {
      const at = y - d * 0.45 + (i * d * 0.9) / 11
      turned(s, 0x3b7350, side * 9, at, [[0.9, 0.2], [1.2, 1.6], [0.8, 5], [0.05, 7]], 6)
    }
}
const taj: Draw = (s) => {
  garden(s, 220, 230, -170)
  s.box(red, 0, 0, -0.4, 180, 98, 1.6)
  tomb(s, { size: 57, plinth: 6, plinthSize: 95, body: 25, dome: 27, drum: 7, wall: marble, trim: 0xe9e1d1, cap: 0xfbf8f1, bulge: 0.34 })
  for (const [x, y] of corners) minaret(s, marble, x * 45, y * 45, 5, 2.7, 42)
}
const humayun: Draw = (s) => {
  garden(s, 150, 60, -85)
  tomb(s, { size: 50, plinth: 7, plinthSize: 92, body: 20, dome: 21, drum: 5, wall: red, trim: 0xe9d9bd, cap: marble, bulge: 0.2 })
}
const itimad: Draw = (s) => {
  s.box(red, 0, 0, 0.3, 46, 46, 1.6)
  s.box(marble, 0, 0, 4.2, 21, 21, 6.6)
  for (const axis of ['x', 'y'] as const) for (const side of [-1, 1]) for (const u of [-6.3, 0, 6.3]) arch(s, 0x8c6a4d, axis, side, 10.55, u, 1.1, 3.6, 5.2)
  s.box(0xe3d3b4, 0, 0, 7.6, 22.6, 22.6, 0.4)
  s.box(marble, 0, 0, 9.4, 9, 9, 3.4)
  s.box(marble, 0, 0, 11.3, 11, 11, 0.4)
  dome(s, 0xefe5d0, 0, 0, 11.5, 4.8, 3, 0, 12)
  for (const [x, y] of corners) {
    s.column(marble, x * 10.4, y * 10.4, 0.8, 2, 11, 1.8, 8)
    pavilion(s, marble, marble, x * 10.4, y * 10.4, 11.8, 1.9, 5)
  }
}
const gumbaz: Draw = (s) => {
  s.box(0xb49e80, 0, 0, 0.4, 62, 62, 1.8)
  s.box(0xa58f74, 0, 0, 16, 48, 48, 30)
  for (const axis of ['x', 'y'] as const)
    for (const side of [-1, 1]) {
      for (const u of [-14.5, 0, 14.5]) arch(s, u ? 0x8f7a62 : shade, axis, side, 24.08, u, 1.4, 11, 22)
      for (let i = -9; i <= 9; i++) arch(s, shade, axis, side, 24.1, i * 2.4, 27, 1.5, 2.6)
    }
  s.box(0xb7a184, 0, 0, 31, 50, 50, 1.2)
  crenels(s, 0xb7a184, 49, 49, 31.5, 3, 1.6)
  for (const [x, y] of corners) {
    turned(s, 0xb09a7d, x * 25, y * 25, [[4.6, 0], [4.3, 33]], 8)
    for (let k = 1; k < 7; k++) turned(s, 0xc2ad8e, x * 25, y * 25, [[4.7, k * 4.6], [5.1, k * 4.6 + 0.4], [4.6, k * 4.6 + 0.8]], 8)
    dome(s, 0x9c8a74, x * 25, y * 25, 33, 4.5, 6, 0.24, 10)
  }
  s.column(0xa58f74, 0, 0, 31, 21.4, 3, 21.4, 24)
  dome(s, 0x94826c, 0, 0, 34, 21.6, 16.8, 0, 28)
}
/** A long fort: walls that follow its footprint, round bastions, a gate and buildings inside. */
const fort =
  (wall: number, inside: number): Draw =>
  (s, { width: w, depth: d, height: h }) => {
    const t = 7
    const top = h * 0.72
    for (const side of [-1, 1]) {
      s.box(wall, 0, (side * (d - t)) / 2, top / 2 - 1, w, t, top + 2)
      s.box(wall, (side * (w - t)) / 2, 0, top / 2 - 1, t, d, top + 2)
    }
    crenels(s, wall, w, d, top, max(6, w / 70), 1.8)
    const ring: [number, number][] = [...corners]
    for (const u of [-0.5, 0, 0.5]) ring.push([u, -1], [u, 1], [-1, u], [1, u])
    for (const [x, y] of ring) {
      const r = x && y && Math.abs(x) === 1 && Math.abs(y) === 1 ? h * 0.5 : h * 0.36
      s.column(wall, (x * w) / 2, (y * d) / 2, -1, r, top + 3, r * 0.92, 14)
      pavilion(s, wall, marble, (x * w) / 2, (y * d) / 2, top + 2, r * 0.5, h * 0.4)
    }
    for (const side of [-1, 1]) {
      // The gatehouse on the long sides
      for (const v of [-1, 1]) {
        s.column(wall, side * (w / 2 + 4), v * 11, -1, 6.5, h + 1, 6, 10)
        pavilion(s, wall, marble, side * (w / 2 + 4), v * 11, h, 4.4, h * 0.34)
      }
      s.box(wall, side * (w / 2 + 2), 0, h * 0.46, 8, 20, h * 0.96)
      arch(s, shade, 'x', side, w / 2 + 6.1, 0, 0, 8, h * 0.66)
      for (let i = -3; i <= 3; i++) pavilion(s, marble, marble, side * (w / 2 + 2), i * 2.6, h * 0.94, 1.1, 3.6)
    }
    // Lawns, the long walk between the gates, and trees along it
    s.box(0x7fa65c, 0, 0, 0.9, w - t * 2, d - t * 2, 4)
    s.box(0xd9c3a0, 0, 0, 1, w - t * 2, 13, 4)
    s.box(0xd9c3a0, w * 0.02, 0, 1.02, 11, d - t * 3, 4)
    for (let i = 0; i < 64; i++) {
      const x = (((i * 0.618) % 1) - 0.5) * (w - 50)
      const y = (((i * 0.4142 + 0.2) % 1) - 0.5) * (d - 50)
      if (Math.abs(y) < 14 || Math.abs(x - w * 0.02) < 14) continue
      const k = 0.8 + ((i * 0.37) % 1) * 0.5
      s.column(0x6d5138, x, y, 0, 0.6 * k, 4.6 * k, 0.4 * k, 5)
      dome(s, i % 3 ? 0x4c8a4a : 0x5f9a4e, x, y, 3.4 * k, 4.4 * k, 5.4 * k, 0.12, 8)
    }
    for (let i = 0; i < 6; i++) {
      const x = -w * 0.36 + i * w * 0.145
      if (Math.abs(x - w * 0.02) < 24) continue
      for (const y of [-0.38, 0.38]) {
        s.box(inside, x, y * d, h * 0.17, w * 0.1, 11, h * 0.36)
        s.box(wall, x, y * d, h * 0.36, w * 0.104, 12.6, 0.8)
      }
    }
    for (const [x, y, a, b] of [[-0.2, 0.15, 0.13, 0.09], [0.16, -0.2, 0.16, 0.07], [0.12, 0.2, 0.09, 0.1], [-0.16, -0.22, 0.1, 0.08]]) {
      const [bx, by, bw, bd] = [x * w, y * d, max(9, a * w), max(9, b * w)]
      s.box(inside, bx, by, h * 0.28, bw, bd, h * 0.6)
      s.box(0xf4ead6, bx, by, h * 0.59, bw + 1.6, bd + 1.6, 0.6)
      for (const [cx, cy] of corners) pavilion(s, marble, marble, bx + (cx * bw) / 2.3, by + (cy * bd) / 2.3, h * 0.6, 2.2, 5)
    }
  }
const lotus: Draw = (s) => {
  for (let i = 0; i < 9; i++) {
    const a = ((i + 0.5) * 2 * PI) / 9
    turned(s, 0x63b4cd, 44 * cos(a), 44 * sin(a), [[9, 0.1], [9, 0.35], [0.1, 0.36]], 10)
  }
  s.column(0xe6ddcb, 0, 0, -0.6, 34, 2, 31, 27)
  // Three rings of nine petals, opening outward at the foot and closing at the top.
  const petal = (a: number, width: number, points: [number, number][], tone: number) => {
    const side = [-sin(a), cos(a)]
    const at = (k: number, off: number): Vec => {
      const [r, z] = points[k]
      const w = width * [1, 1.1, 0.95, 0.6, 0][k] * off
      const dip = Math.abs(off) * width * 0.34
      return [cos(a) * (r - dip) + side[0] * w, sin(a) * (r - dip) + side[1] * w, z]
    }
    for (let k = 1; k < points.length; k++)
      for (const o of [-1, 1]) s.face(tone, at(k - 1, 0), at(k - 1, o), at(k, o), at(k, 0), 0.86 + 0.2 * Math.abs(cos(a - 0.7 + o * 0.3)))
  }
  for (let i = 0; i < 9; i++) {
    const a = (i * 2 * PI) / 9
    petal(a, 9, [[27, 1], [31, 5], [33, 10], [34, 14], [35, 17]], 0xf2eee4)
    petal(a + PI / 9, 8, [[23, 1], [25, 9], [23, 17], [18, 23], [13, 27]], marble)
    petal(a, 5.6, [[15, 6], [16.5, 17], [14, 26], [9, 32], [3.4, 35]], 0xfffdf6)
  }
}
const stupa =
  (white: boolean): Draw =>
  (s, { width: w }) => {
    const r = w * 0.46
    const stone = white ? marble : 0xc8a77e
    const body = white ? 0xfaf7ef : 0xb8946b
    s.column(stone, 0, 0, -0.8, r * 1.16, r * 0.26 + 0.8, r * 1.12, 28)
    s.column(body, 0, 0, r * 0.26, r * 0.98, r * 0.1, r * 0.96, 28)
    dome(s, body, 0, 0, r * 0.34, r * 0.94, r * 0.82, 0, 28)
    s.box(stone, 0, 0, r * 1.2, r * 0.36, r * 0.36, r * 0.16)
    const top = r * 1.28
    s.column(stone, 0, 0, top, r * 0.03, r * 0.42, r * 0.02, 6)
    for (let i = 0; i < 3; i++) s.column(white ? gold : stone, 0, 0, top + r * (0.1 + i * 0.12), r * (0.16 - i * 0.04), r * 0.03, r * (0.15 - i * 0.04), 12)
    if (white) {
      for (let i = 0; i < 8; i++) turned(s, 0x8fb9c7, r * 1.02 * cos((i * PI) / 4), r * 1.02 * sin((i * PI) / 4), [[r * 0.07, r * 0.3], [r * 0.06, r * 0.6], [0.05, r * 0.7]], 6)
      return
    }
    // The railing and the four carved gateways
    for (let i = 0; i < 44; i++) {
      const a = (i * 2 * PI) / 44
      if (Math.abs(((a + PI / 4) % (PI / 2)) - PI / 4) < 0.09) continue
      s.box(stone, r * 1.36 * cos(a), r * 1.36 * sin(a), 1.5, 0.45, 0.45, 3)
    }
    turned(s, stone, 0, 0, [[r * 1.36, 2.7], [r * 1.37, 3.1], [r * 1.34, 3.1]], 44)
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2
      const [cx, cy] = [cos(a), sin(a)]
      const at = (v: number, z: number): Vec => [cx * r * 1.44 - cy * v, cy * r * 1.44 + cx * v, z]
      for (const v of [-1.9, 1.9]) s.beam(sand, at(v, 0), at(v, 8.8), 0.75)
      for (const z of [5.6, 7.1, 8.6]) s.beam(sand, at(-3.4, z), at(3.4, z), 0.7, 0.55)
    }
  }
const akshardham: Draw = (s) => {
  const pink = 0xd39a7e
  s.box(0x64a9c0, 0, 0, 0, 104, 92, 0.6)
  s.box(pink, 0, 0, 2, 84, 72, 5)
  for (const [w, h, z] of [[62, 11, 10], [50, 4, 17]]) s.box(0xe3b69c, 0, 0, z, w, w * 0.84, h)
  for (const axis of ['x', 'y'] as const) for (const side of [-1, 1]) for (let i = -4; i <= 4; i++) arch(s, 0x8f5d49, axis, side, axis === 'x' ? 31.1 : 26.1, i * 5.2, 4.8, 3, 8)
  const spire = (x: number, y: number, z: number, r: number, h: number) => {
    turned(s, 0xe8c4ab, x, y, [[r, z], [r * 0.96, z + h * 0.24], [r * 0.76, z + h * 0.5], [r * 0.4, z + h * 0.76], [r * 0.16, z + h * 0.86], [r * 0.32, z + h * 0.88], [r * 0.32, z + h * 0.91], [0.1, z + h * 0.94]], 12)
    finial(s, x, y, z + h * 0.92, h * 0.12)
  }
  spire(0, 0, 18, 11, 25)
  for (const [x, y] of [[-20, 0], [20, 0], [0, -16], [0, 16]] as const) {
    s.column(0xe8c4ab, x, y, 18, 6.4, 2.4, 6.2, 16)
    dome(s, 0xe8c4ab, x, y, 20.4, 6.4, 6, 0, 16)
    finial(s, x, y, 26, 3)
  }
  for (const [x, y] of corners) spire(x * 21, y * 17, 17, 4.6, 12)
}
const gurdwara: Draw = (s) => {
  s.box(0x69b3c9, -34, 0, 0, 22, 34, 0.4)
  s.box(0xe9e1d2, 0, 0, 0.6, 58, 44, 1.8)
  s.box(marble, 0, 0, 7, 34, 26, 11)
  windows(s, 'y', 13.05, -16, 16, 2.4, 7, 2.6, 6.4, 0x51758a)
  windows(s, 'x', 17.05, -12, 12, 2.4, 5, 2.6, 6.4, 0x51758a)
  s.box(0xf7f3ea, 0, 0, 12.9, 36, 28, 0.9)
  s.column(marble, 0, 0, 13, 6.6, 2.6, 6.4, 16)
  dome(s, gold, 0, 0, 15.6, 6.8, 6, 0.4, 18)
  finial(s, 0, 0, 21.4, 3.4)
  for (const [x, y] of corners) {
    s.column(marble, x * 16, y * 12, 0, 1.8, 14, 1.7, 8)
    pavilion(s, marble, gold, x * 16, y * 12, 14, 2.4, 5)
  }
  s.column(0xe27a28, 24, 14, 1, 0.3, 21, 0.2, 7)
  s.face(0xe88a2e, [24, 14, 22], [24, 14, 19.6], [28, 14, 20.8])
}
const gate: Draw = (s) => {
  s.box(0x9c8a72, 0, 0, 5, 17, 9, 10.6)
  for (const side of [-1, 1]) {
    s.box(red, 0, side * 4.55, 5.4, 9, 0.4, 11.4)
    arch(s, shade, 'y', side, 4.8, 0, 0, 5.4, 8.6)
    for (const x of [-6.6, 6.6]) arch(s, shade, 'y', side, 4.56, x, 1, 2.1, 4)
  }
  crenels(s, 0xa8967d, 17, 9, 10.3, 1.7, 1.2)
  for (const [x, y] of corners) pavilion(s, 0xa8967d, 0x8c7b66, x * 7.4, y * 3.6, 10.4, 1, 2.8)
}
/** Four towering gateways, a wall, halls and the temple tank. */
const meenakshi: Draw = (s, { width: w, depth: d, height: h }) => {
  for (const side of [-1, 1]) {
    s.box(0xc65a43, 0, (side * d) / 2, 3.4, w, 2.4, 7.4)
    s.box(0xc65a43, (side * w) / 2, 0, 3.4, 2.4, d, 7.4)
  }
  s.box(0xd9bd97, 0, 8, 3.6, w * 0.6, d * 0.52, 7.2)
  s.box(0x5fae9c, -w * 0.18, -d * 0.33, 0.6, 50, 34, 0.5)
  for (let i = 0; i < 4; i++) s.box(0xe2cda9, -w * 0.18, -d * 0.33, 0.3 - i * 0.2, 53 + i * 2, 37 + i * 2, 0.5)
  const colours = [0x4fa3a5, 0xe08b43, 0xd35f6d, 0x6f8fc9, 0xe5b94c, 0x67a96b]
  const tower = (x: number, y: number, turn: boolean, height: number) => {
    const [a, b] = [height * 0.52, height * 0.3]
    const put = (col: number, u: number, v: number, z: number, l: number, m: number, k: number) => (turn ? s.box(col, x + v, y + u, z, m, l, k) : s.box(col, x + u, y + v, z, l, m, k))
    put(0xcfae83, 0, 0, height * 0.08, a, b, height * 0.17)
    const n = 9
    for (let i = 0; i < n; i++) {
      const t = i / n
      const [l, m] = [a * (0.96 - t * 0.44), b * (0.94 - t * 0.56)]
      const z = height * (0.17 + t * 0.7)
      put(colours[i % 6], 0, 0, z + height * 0.03, l, m, height * 0.055)
      put(0xf0dcae, 0, 0, z + height * 0.066, l * 1.03, m * 1.06, height * 0.016)
      const figures = 8
      for (let j = 0; j < figures; j++)
        for (const side of [-1, 1]) put(colours[(i * 3 + j) % 6], (-0.44 + (j * 0.88) / (figures - 1)) * l, side * m * 0.51, z + height * 0.032, l * 0.06, m * 0.05, height * 0.044)
    }
    put(0xe3c37d, 0, 0, height * 0.9, a * 0.5, b * 0.3, height * 0.08)
    for (let j = 0; j < 7; j++) {
      const u = (j - 3) * a * 0.075
      finial(s, turn ? x : x + u, turn ? y + u : y, height * 0.93, height * 0.08)
    }
  }
  tower(0, d / 2, false, h)
  tower(0, -d / 2, false, h)
  tower(w / 2, 0, true, h * 0.96)
  tower(-w / 2, 0, true, h * 0.96)
  tower(w * 0.2, 14, true, h * 0.5)
  tower(-w * 0.2, 14, true, h * 0.46)
  for (const x of [-16, 14]) {
    s.box(gold, x, 14, 9.6, 9, 9, 5)
    dome(s, gold, x, 14, 12, 5, 4.6, 0.1, 10)
  }
}
const clockTower: Draw = (s, { height: h }) => {
  s.box(0xcdb492, 0, 0, 1, 13, 13, 3)
  s.box(red, 0, 0, h * 0.36, 7, 7, h * 0.66)
  for (const z of [h * 0.24, h * 0.44, h * 0.62]) s.box(cream, 0, 0, z, 7.7, 7.7, 0.6)
  for (const axis of ['x', 'y'] as const)
    for (const side of [-1, 1]) {
      arch(s, shade, axis, side, 3.56, 0, 2.6, 2.6, 4.6)
      arch(s, 0x5d7486, axis, side, 3.56, 0, h * 0.28, 1.7, 3.6)
      const p = (u: number, v: number, f = 3.62): Vec => (axis === 'x' ? [side * f, u, h * 0.53 + v] : [u, side * f, h * 0.53 + v])
      for (let i = 0; i < 12; i++) s.face(s.night ? -0xfff0c0 : 0xfffcef, p(0, 0), p(2.1 * cos((i * PI) / 6), 2.1 * sin((i * PI) / 6)), p(2.1 * cos(((i + 1) * PI) / 6), 2.1 * sin(((i + 1) * PI) / 6)), undefined, 1.1)
      s.beam(0x2b2f38, p(0, 0, 3.7), p(0, 1.6, 3.7), 0.16)
      s.beam(0x2b2f38, p(0, 0, 3.7), p(1.1, 0.4, 3.7), 0.2)
    }
  pavilion(s, cream, red, 0, 0, h * 0.7, 3.3, h * 0.25)
}
const minar: Draw = (s, { height: h }) => {
  s.box(0xe8dfca, 0, 0, 2, 10, 10, 5)
  turned(s, 0xf4eeda, 0, 0, [[2.6, 4], [1.9, h * 0.86]], 16)
  for (const t of [0.66, 0.84]) turned(s, 0xe0d4ba, 0, 0, [[2, h * t - 0.8], [3.3, h * t], [3.3, h * t + 0.5], [2, h * t + 0.5]], 16)
  s.column(0xf4eeda, 0, 0, h * 0.86, 1.8, 2.6, 1.7, 14)
  dome(s, 0xb9cbb9, 0, 0, h * 0.86 + 2.6, 1.9, 2.4, 0.1, 14)
  finial(s, 0, 0, h * 0.96, h * 0.05)
}
const beacon: Draw = (s) => lighthouse(s)
const beaconSquare: Draw = (s, { height: h }) => {
  // Chennai's lighthouse is a slim three-sided modern tower.
  const ring = (r: number, z: number): Vec[] => [0, 1, 2].map((i): Vec => [r * cos((i * 2 * PI) / 3), r * sin((i * 2 * PI) / 3), z])
  s.box(0xe8e2d3, 0, 0, 1.6, 22, 18, 4)
  const n = 7
  for (let i = 0; i < n; i++) s.strip(ring(5, 3 + (i * (h - 10)) / n), ring(5, 3 + ((i + 1) * (h - 10)) / n), i % 2 ? 0xf6f1e6 : 0xc8473a)
  s.column(0xf6f1e6, 0, 0, h - 7, 6.4, 1.4, 6.4, 18)
  turned(s, s.night ? -0xffe29a : 0x93c4d3, 0, 0, [[4, h - 5.6], [4, h - 1.6]], 14)
  dome(s, 0xc8473a, 0, 0, h - 1.6, 4.4, 2.6, 0, 14)
}
const stadium: Draw = (s, { width: w, depth: d, height: h, id }) => {
  const n = 36
  const at = (i: number, k: number, z: number): Vec => [(w / 2) * k * cos((i * 2 * PI) / n), (d / 2) * k * sin((i * 2 * PI) / n), z]
  const [low, high] = [h * 0.16, h * 0.62]
  const seat = id === 'eden' ? [0x3b78b8, 0x5b96cf] : id === 'wankhede' ? [0x2f6cb3, 0xe8873a] : [0x3f9a62, 0xe6bd48]
  for (let i = 0; i < n; i++) {
    const j = i + 1
    s.face(i % 2 ? 0x83bb5c : 0x76ae53, at(i, 0.001, 0.4), at(i, 0.62, 0.4), at(j, 0.62, 0.4))
    s.face(0xd8d2c4, at(i, 0.62, 0.4), at(j, 0.62, 0.4), at(j, 0.64, low), at(i, 0.64, low))
    s.face(seat[Math.floor(i / 3) % 2], at(i, 0.64, low), at(j, 0.64, low), at(j, 0.8, high * 0.6), at(i, 0.8, high * 0.6))
    s.face(seat[(Math.floor(i / 3) + 1) % 2], at(i, 0.8, high * 0.76), at(j, 0.8, high * 0.76), at(j, 0.97, high), at(i, 0.97, high))
    s.face(0xe7e0d0, at(i, 1, -1), at(j, 1, -1), at(j, 0.97, high), at(i, 0.97, high), 0.72 + 0.24 * cos((i / n) * 2 * PI - 0.8))
    if (i % 2 === 0) s.beam(0xbfb8a9, at(i, 1.01, 0), at(i, 1, high + 2), 1.1)
    if (h > 20) {
      s.face(0xf2f1ec, at(i, 1.02, high + 3), at(j, 1.02, high + 3), at(j, 0.78, h * 0.86), at(i, 0.78, h * 0.86), 1.03)
      if (i % 3 === 0) s.beam(0x8b949b, at(i, 1, high), at(i, 0.79, h * 0.85), 0.5)
    }
  }
  s.box(0xd9b27a, 0, 0, 0.5, 3.4, 21, 0.1)
  if (h <= 20 || id === 'eden')
    for (const [x, y] of corners) {
      const [px, py] = [x * w * 0.42, y * d * 0.42]
      s.column(0x9aa3aa, px, py, 0, 0.9, h * 1.15, 0.5, 6)
      s.box(s.night ? -0xfff4cc : 0xe8edef, px * 0.98, py * 0.98, h * 1.2, 7, 7, 4.4)
    }
}
/** Howrah Bridge: a cantilever truss on two great towers, with the road hung below. */
const howrahBridge: Draw = (s, { width: w }) => {
  const steel = 0x8c9aa6
  const deck = 12
  const [tower, half] = [229, w / 2]
  const top = (x: number) => {
    const u = Math.abs(x)
    if (u >= tower) return 86 - ((u - tower) / (half - tower)) * 66
    const t = u / tower
    return 34 + 52 * t ** 2.2
  }
  const lower = (x: number) => {
    const u = Math.abs(x)
    return u >= tower ? 20 : 20 + 6 * (1 - u / tower)
  }
  const step = half / 21
  s.box(0x5d666e, 0, 0, deck, w, 22, 1)
  s.box(0x7e8a93, 0, 0, deck - 1.4, w, 24, 1)
  for (const y of [-12, 12]) {
    for (let i = -21; i < 21; i++) {
      const [a, b] = [i * step, (i + 1) * step]
      s.beam(steel, [a, y, top(a)], [b, y, top(b)], 1.7)
      s.beam(steel, [a, y, lower(a)], [b, y, lower(b)], 1.4)
      s.beam(steel, [a, y, top(a)], [a, y, lower(a)], 0.9)
      s.beam(steel, [i % 2 ? a : b, y, top(i % 2 ? a : b)], [i % 2 ? b : a, y, lower(i % 2 ? b : a)], 0.8)
      s.beam(0x74818c, [a, y, lower(a)], [a, y, deck], 0.45)
    }
    for (const x of [-tower, tower])
      for (const off of [-9, 9]) s.beam(steel, [x + off, y, -4], [x, y, 88], 2.4)
  }
  for (let i = -21; i <= 21; i += 3) s.beam(steel, [i * step, -12, top(i * step)], [i * step, 12, top(i * step)], 0.8)
  for (const x of [-tower, tower]) {
    s.box(0xb7ae9c, x, 0, -4, 32, 38, 13)
    s.beam(steel, [x, -12, 88], [x, 12, 88], 2)
    s.beam(steel, [x, -12, 46], [x, 12, 86], 1.1)
    s.beam(steel, [x, 12, 46], [x, -12, 86], 1.1)
  }
}
const palace: Draw = (s, { width: w, depth: d, height: h }) => {
  const stone = 0xc7b28d
  s.box(0x7fae62, 0, -d, -0.1, w * 1.5, d * 0.9, 0.6)
  s.box(stone, 0, 0, h * 0.24, w * 0.86, d * 0.6, h * 0.5)
  s.box(0xb9a37e, w * 0.1, d * 0.1, h * 0.36, w * 0.4, d * 0.5, h * 0.7)
  windows(s, 'y', d * 0.3 + 0.06, -w * 0.4, w * 0.4, 1.4, 11, 2.2, 4)
  windows(s, 'y', d * 0.3 + 0.06, -w * 0.4, w * 0.4, 6.8, 11, 2, 3.4)
  crenels(s, stone, w * 0.86, d * 0.6, h * 0.49, 2.4, 1.2)
  crenels(s, 0xb9a37e, w * 0.4, d * 0.5, h * 0.7, 2.4, 1.2)
  for (const [x, y, r, k] of [[-0.43, -0.3, 4.4, 0.9], [0.43, -0.3, 4.4, 0.86], [-0.09, -0.31, 5, 1], [0.09, -0.31, 5, 1], [-0.43, 0.3, 4, 0.74], [0.43, 0.3, 4, 0.74]]) {
    s.column(stone, x * w, y * d, -1, r, h * k + 1, r * 0.96, 8)
    turned(s, 0xdac7a4, x * w, y * d, [[r, h * k - 0.6], [r * 1.16, h * k], [r * 1.16, h * k + 1.6], [r * 0.7, h * k + 1.6]], 8)
  }
  arch(s, shade, 'y', -1, d * 0.3 + 0.4, 0, 0, 6, 8.6)
}
/** Station buildings: a long block with arcades, given its own colours and skyline. */
type Hall = { wall: number; trim: number; roof?: number; domes?: number[]; towers?: number[]; tower?: number; cap?: number; clock?: boolean; modern?: boolean }
const hall =
  ({ wall, trim, roof = 0xb9b3a4, domes = [], towers = [], tower = 1, cap = wall, clock, modern }: Hall): Draw =>
  (s, { width: w, depth: d, height: h }) => {
    const body = modern ? h * 0.8 : h * (domes.length || towers.length ? 0.5 : 0.78)
    s.box(wall, 0, 0, body / 2 - 0.8, w, d, body + 1.6)
    s.box(roof, 0, 0, body + 0.4, w + 1.6, d + 1.6, 0.9)
    const n = Math.max(6, Math.round(w / 7))
    if (modern) {
      windows(s, 'y', d / 2 + 0.05, -w * 0.47, w * 0.47, body * 0.5, n, (w / n) * 0.7, body * 0.34, 0x4f86a3)
      s.box(trim, 0, 0, body * 0.42, w * 1.02, d + 11, 0.9)
      for (const side of [-1, 1]) for (let i = 0; i <= 8; i++) s.column(trim, -w / 2 + (i * w) / 8, side * (d / 2 + 4.6), 0, 0.4, body * 0.42, 0.4, 7)
      s.box(trim, 0, 0, body + 1.6, w * 0.34, d * 1.16, body * 0.44)
      s.box(s.night ? -0xffcf7c : 0xf7f3e8, 0, 0, body + 1.6, w * 0.26, d * 1.18, body * 0.13)
    } else {
      windows(s, 'y', d / 2 + 0.05, -w * 0.49, w * 0.49, 0.6, n, (w / n) * 0.62, body * 0.5, shade)
      windows(s, 'y', d / 2 + 0.05, -w * 0.49, w * 0.49, body * 0.62, n * 2, (w / n) * 0.26, body * 0.26)
      s.box(trim, 0, 0, body * 0.57, w + 0.7, d + 0.7, 0.6)
      s.box(wall, 0, 0, body * 0.62, w * 0.16, d * 1.18, body * 1.24)
      s.box(trim, 0, 0, body * 1.25, w * 0.17, d * 1.24, 0.7)
      for (const side of [-1, 1]) arch(s, shade, 'y', side, d * 0.59 + 0.1, 0, 0, w * 0.07, body * 0.94)
    }
    for (const x of domes) {
      const r = Math.min(d * 0.3, h * 0.2)
      s.column(wall, x * w, 0, body, r, h * 0.13, r * 0.96, 14)
      dome(s, cap, x * w, 0, body + h * 0.13, r, r * 1.15, 0.12, 16)
      finial(s, x * w, 0, body + h * 0.13 + r * 1.1, h * 0.14)
    }
    for (const x of towers) {
      const r = Math.min(d * 0.24, w * 0.05)
      const t = h * tower * 0.86
      s.box(wall, x * w, 0, t / 2, r * 2, r * 2, t)
      s.box(trim, x * w, 0, t * 0.66, r * 2.2, r * 2.2, 0.6)
      if (clock)
        for (const axis of ['x', 'y'] as const)
          for (const side of [-1, 1]) {
            const p = (u: number, v: number): Vec => (axis === 'x' ? [x * w + side * (r + 0.08), u, t * 0.82 + v] : [x * w + u, side * (r + 0.08), t * 0.82 + v])
            for (let i = 0; i < 10; i++) s.face(s.night ? -0xfff0c0 : 0xfffcef, p(0, 0), p(r * 0.62 * cos((i * PI) / 5), r * 0.62 * sin((i * PI) / 5)), p(r * 0.62 * cos(((i + 1) * PI) / 5), r * 0.62 * sin(((i + 1) * PI) / 5)), undefined, 1.1)
          }
      turned(s, cap, x * w, 0, [[r * 1.3, t], [r * 0.9, t + h * 0.05], [0.1, t + h * 0.16]], 8)
    }
  }

const drawings: Record<string, Draw> = {
  katra: hall({ wall: 0xe4d6bd, trim: 0xc48a5a, modern: true }),
  jammu: hall({ wall: 0xe9d9b8, trim: 0xb7643f, domes: [-0.4, 0.4], cap: 0xd99c5c }),
  delhi: hall({ wall: 0xd9dcdc, trim: 0xb9452f, modern: true }),
  'old-delhi': hall({ wall: 0xb14e37, trim: 0xf0e3cb, towers: [-0.34, -0.1, 0.1, 0.34], cap: 0xf0e3cb }),
  charbagh: hall({ wall: 0xbd5a3f, trim: 0xf4ead4, domes: [-0.44, -0.32, -0.2, -0.08, 0.08, 0.2, 0.32, 0.44], cap: 0xf4ead4 }),
  chennai: hall({ wall: 0xb0402f, trim: 0xf6efe0, towers: [-0.4, 0, 0.4], cap: 0x8b5a46, clock: true }),
  mumbai: hall({ wall: 0xc9a878, trim: 0x9a7350, domes: [0], towers: [-0.42, -0.22, 0.22, 0.42], tower: 0.76, cap: 0x8f8b80 }),
  howrah: hall({ wall: 0xb0523b, trim: 0xf0dfc3, towers: [-0.36, -0.12, 0.12, 0.36], cap: 0xe3cba6, clock: true }),
  bengaluru: hall({ wall: 0xe9e2d1, trim: 0x47789c, modern: true }),
  secunderabad: hall({ wall: 0xf0ebdc, trim: 0x8fa4ae, domes: [-0.36, 0, 0.36], cap: 0xe4ddca }),
  bahu: fort(0xb99a72, 0xd8c29c),
  'ghanta-ghar': clockTower,
  gurdwara,
  gate,
  fort: fort(0xb14a35, 0xe9d6b8),
  humayun,
  lotus,
  akshardham,
  taj,
  // Drawn a little smaller, so its corner stays clear of the railway beside it.
  agra: (s, site) => fort(0xb5573d, 0xe6d3b4)(s, { ...site, width: site.width * 0.76, depth: site.depth * 0.8 }),
  itimad,
  'howrah-bridge': howrahBridge,
  eden: stadium,
  minar,
  wankhede: stadium,
  sanchi: stupa(false),
  patna: stupa(true),
  palace,
  gumbaz,
  meenakshi,
  alleppey: beacon,
  nagapattinam: beacon,
  'madras-light': beaconSquare,
  kochi: stadium,
}
export function monument(s: Solid, site: Landmark) {
  drawings[site.id]?.(s, site)
  return s.mesh()
}
