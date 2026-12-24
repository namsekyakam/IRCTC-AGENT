import { type Solid, type Vec } from './solid'
import { dome, turned } from './shapes'

/**
 * The small things along the line, drawn here for Safarnama from plain shapes. Sizes are in metres,
 * with x to the right, y along the platform and z up from where the object stands.
 */
const { cos, sin, PI } = Math
const steel = 0x3f5a73
const enamel = 0xe9ecec
const night = (s: Solid, lit: number, off: number) => (s.night ? -lit : off)

function shelter(s: Solid) {
  for (const y of [-6, 0, 6]) {
    s.box(0x9c9b93, 0, y, 0.22, 0.7, 0.7, 0.44)
    s.column(steel, 0, y, 0.4, 0.16, 4.1, 0.13, 8)
    s.column(0xe3ad38, 0, y, 1.1, 0.175, 0.5, 0.175, 8)
    for (const side of [-1, 1]) {
      s.beam(steel, [0, y, 3.4], [side * 2.5, y, 4.72], 0.12)
      s.beam(steel, [0, y, 4.42], [side * 4, y, 5.05], 0.14)
    }
  }
  // Butterfly roof: rain runs to the pillars, not on the passengers.
  for (const side of [-1, 1]) {
    s.face(0xb9412f, [0, -8, 4.58], [0, 8, 4.58], [side * 4.2, 8, 5.24], [side * 4.2, -8, 5.24], 1.03)
    s.face(0xdfd9cb, [0, -8, 4.5], [0, 8, 4.5], [side * 4.2, 8, 5.15], [side * 4.2, -8, 5.15], 0.82)
    s.beam(enamel, [side * 4.2, -8, 5.2], [side * 4.2, 8, 5.2], 0.1, 0.24)
    for (const y of [-8, 8]) s.beam(enamel, [0, y, 4.54], [side * 4.2, y, 5.2], 0.08, 0.2)
    for (const y of [-4, 4]) s.box(night(s, 0xfff0c4, 0xf8f4e4), side * 1.9, y, 4.72, 0.16, 1.7, 0.09)
  }
}
function bench(s: Solid) {
  const wood = 0x9c5a30
  for (const y of [-0.8, 0.8]) {
    s.box(0x2f3f50, 0.02, y, 0.21, 0.44, 0.07, 0.42)
    s.beam(0x2f3f50, [-0.2, y, 0.42], [-0.3, y, 0.94], 0.06)
  }
  for (const x of [-0.12, 0.06, 0.24]) s.box(wood, x, 0, 0.45, 0.15, 2.1, 0.05)
  for (const z of [0.64, 0.83]) s.box(wood, -0.26, 0, z, 0.05, 2.1, 0.14)
}
function lamp(s: Solid) {
  s.column(0x5c6a78, 0, 0, -0.1, 0.17, 0.62, 0.13, 8)
  s.column(steel, 0, 0, 0.5, 0.075, 5.5, 0.05, 7)
  turned(s, 0xe3ad38, 0, 0, [[0.02, 6.2], [0.09, 6.28], [0.01, 6.5]], 7)
  for (const side of [-1, 1]) {
    s.beam(steel, [0, 0, 5.55], [0, side * 1, 6.12], 0.055)
    s.beam(steel, [0, side * 1, 6.12], [0, side * 1.5, 6.08], 0.055)
    s.box(0x324456, 0, side * 1.36, 6.1, 0.24, 0.62, 0.08)
    s.box(night(s, 0xffe3a0, 0xf9f5df), 0, side * 1.36, 6.04, 0.18, 0.54, 0.05)
  }
}
function planter(s: Solid) {
  turned(s, 0xb4572f, 0, 0, [[0.27, 0], [0.4, 0.42], [0.46, 0.46], [0.46, 0.56], [0.38, 0.56]], 10)
  s.column(0x4b3526, 0, 0, 0.4, 0.38, 0.12, 0.36, 8)
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4
    const r = 0.16 + (i % 3) * 0.08
    const tip: Vec = [cos(a) * (r + 0.2), sin(a) * (r + 0.2), 0.95 + (i % 4) * 0.1]
    const side: Vec = [-sin(a) * 0.1, cos(a) * 0.1, 0]
    s.face(i % 2 ? 0x3e8a4c : 0x5aa553, [side[0], side[1], 0.5], [-side[0], -side[1], 0.5], tip)
    if (i % 3 === 0) s.box(0xef6f8f, tip[0] * 0.8, tip[1] * 0.8, tip[2] - 0.02, 0.12, 0.12, 0.1)
  }
}
function chai(s: Solid) {
  // A tea stall: counter, awning, urn, glasses and jars of biscuits.
  s.box(0x1f7a70, 0, 0, 0.5, 1.5, 2.9, 1)
  s.box(0xf2d58a, 0.76, 0, 0.55, 0.03, 2.6, 0.62)
  s.box(0xd9cfbb, 0.05, 0, 1.04, 1.75, 3.05, 0.08)
  s.box(0x265a63, -0.72, 0, 1.75, 0.08, 2.9, 1.5)
  for (const z of [1.5, 1.95]) s.box(0xd9cfbb, -0.55, 0, z, 0.3, 2.7, 0.05)
  for (const y of [-1.4, 1.4]) for (const x of [-0.7, 0.75]) s.column(0xeee5cf, x, y, 1.05, 0.04, 1.5, 0.04, 5)
  for (let i = 0; i < 8; i++) {
    const y = -1.75 + i * 0.44
    s.face(i % 2 ? 0xffffff : 0xe2592f, [-0.85, y, 2.86], [-0.85, y + 0.44, 2.86], [1.15, y + 0.44, 2.44], [1.15, y, 2.44], 1.04)
  }
  turned(s, 0xc9b27b, 0.1, -0.7, [[0.18, 1.08], [0.2, 1.5], [0.12, 1.6], [0.03, 1.72]], 10)
  s.box(0x5d6771, 0.1, -0.05, 1.15, 0.5, 0.5, 0.14)
  turned(s, 0xb8bec4, 0.1, -0.05, [[0.15, 1.22], [0.18, 1.36], [0.05, 1.42]], 9)
  for (let i = 0; i < 5; i++) s.column(0xc98445, 0.55, 0.42 + i * 0.17, 1.08, 0.045, 0.12, 0.055, 6)
  for (let i = 0; i < 6; i++) s.column([0xe8b04c, 0xc56a3a, 0xf0d27c][i % 3], -0.52, -1.1 + i * 0.44, 1.53, 0.12, 0.28, 0.12, 8)
  for (let i = 0; i < 7; i++) s.box([0x2f7bb8, 0xf2b632, 0xd0453a][i % 3], -0.55, -1.15 + i * 0.38, 2.09, 0.2, 0.26, 0.22)
  s.box(night(s, 0xffd98a, 0xfff5d8), 0.1, 0, 2.5, 0.12, 1.2, 0.07)
}
function footway(s: Solid) {
  // A footbridge across two tracks with a stair at each end.
  const deck = 7.4
  s.box(0x8d99a5, 0, 0, deck, 17, 2.6, 0.3)
  for (const x of [-7.6, 7.6])
    for (const y of [-1.1, 1.1]) {
      s.box(0xa7a496, x, y, 0.3, 0.8, 0.8, 0.6)
      s.beam(0x4a6b8a, [x, y, 0.5], [x, y, deck], 0.26)
    }
  for (const x of [-7.6, 7.6]) {
    s.beam(0x4a6b8a, [x, -1.1, 0.8], [x, 1.1, deck - 0.4], 0.11)
    s.beam(0x4a6b8a, [x, 1.1, 0.8], [x, -1.1, deck - 0.4], 0.11)
  }
  for (const y of [-1.25, 1.25]) {
    s.beam(0xd0d8dd, [-8.4, y, deck + 1.2], [8.4, y, deck + 1.2], 0.1)
    s.box(0x3f86a8, 0, y, deck + 0.62, 16.8, 0.04, 0.8)
    for (let i = 0; i <= 8; i++) s.beam(0x4a6b8a, [-8.4 + i * 2.1, y, deck], [-8.4 + i * 2.1, y, deck + 2.75], 0.1)
  }
  for (const y of [-1.5, 1.5]) s.face(0xb9412f, [-8.6, 0, deck + 3.1], [8.6, 0, deck + 3.1], [8.6, y, deck + 2.7], [-8.6, y, deck + 2.7], 1)
  for (const x of [-7.4, 7.4]) {
    for (let i = 0; i < 18; i++) {
      const y = 1.4 + i * 0.55
      const z = deck - (i + 1) * 0.4
      s.box(i % 2 ? 0xb9b6aa : 0xa9a69b, x, y + 0.28, z, 2, 0.6, 0.14)
    }
    for (const side of [-1, 1]) {
      s.beam(0x4a6b8a, [x + side * 1.02, 1.3, deck - 0.15], [x + side * 1.02, 11.3, 0], 0.12, 0.34)
      s.beam(0xd0d8dd, [x + side * 1.02, 1.3, deck + 1.1], [x + side * 1.02, 11.3, 1.1], 0.08)
      for (let i = 0; i < 6; i++) {
        const t = i / 5
        s.beam(0xd0d8dd, [x + side * 1.02, 1.3 + 10 * t, deck * (1 - t)], [x + side * 1.02, 1.3 + 10 * t, deck * (1 - t) + 1.1], 0.06)
      }
    }
  }
}
function tank(s: Solid) {
  // The railway town's water tower.
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4 + 0.2
    const b = a + PI / 4
    const p = (t: number, r: number, z: number): Vec => [r * cos(t), r * sin(t), z]
    s.beam(0xc9c3b2, p(a, 3.9, -1.6), p(a, 3.3, 11), 0.46)
    for (const z of [3, 6.8]) s.beam(0xbab49f, p(a, 3.72 - z * 0.04, z), p(b, 3.72 - z * 0.04, z), 0.26)
  }
  s.column(0xb3ad9b, 0, 0, -1.6, 0.7, 12.6, 0.7, 8)
  turned(s, 0xe6dfcb, 0, 0, [[1, 10.7], [4.6, 12.2], [4.8, 12.6], [4.8, 15.8], [4.95, 15.9], [4.95, 16.2], [3, 17.1], [0.5, 17.5], [0.02, 17.5]], 18)
  turned(s, 0x2f6fae, 0, 0, [[4.83, 13.5], [4.83, 14.7]], 18)
}
function auto(s: Solid) {
  // A three-wheeler in green and yellow.
  const wheel = (x: number, y: number) => {
    const ring = (dx: number, r: number): Vec[] =>
      Array.from({ length: 10 }, (_, i): Vec => [x + dx, y + r * cos((i * PI) / 5), 0.24 + r * sin((i * PI) / 5)])
    s.strip(ring(-0.06, 0.24), ring(0.06, 0.24), 0x20262d)
    s.strip(ring(0.06, 0.24), ring(0.07, 0.02), 0x8c949c)
    s.strip(ring(-0.06, 0.24), ring(-0.07, 0.02), 0x8c949c)
  }
  wheel(0, 1.02)
  wheel(-0.58, -0.8)
  wheel(0.58, -0.8)
  s.box(0x2f8a4b, 0, -0.42, 0.56, 1.3, 1.5, 0.46)
  s.beam(0x2f8a4b, [0, 0.3, 0.52], [0, 1.18, 0.56], 0.78, 0.44)
  s.box(0x25303c, 0, -0.45, 0.88, 1.1, 0.5, 0.2)
  for (const side of [-1, 1]) {
    s.beam(0x25303c, [side * 0.6, -1.1, 0.75], [side * 0.58, -1.05, 1.62], 0.07)
    s.beam(0x25303c, [side * 0.4, 1.12, 0.78], [side * 0.5, 0.72, 1.62], 0.06)
    s.box(night(s, 0xfff0bf, 0xf9f3d8), side * 0.18, 1.22, 0.62, 0.15, 0.06, 0.15)
  }
  s.face(0x7fb4c8, [-0.4, 1.12, 0.8], [0.4, 1.12, 0.8], [0.48, 0.74, 1.6], [-0.48, 0.74, 1.6])
  s.box(0xf0bf2c, 0, -0.18, 1.7, 1.3, 1.95, 0.13)
  s.face(0xf0bf2c, [-0.6, -1.16, 0.78], [0.6, -1.16, 0.78], [0.62, -1.1, 1.66], [-0.62, -1.1, 1.66], 0.85)
}
/** A round leafy crown made of a few lumps, so no tree looks like a ball on a stick. */
function crown(s: Solid, lumps: [x: number, y: number, z: number, r: number, h: number, col: number][]) {
  for (const [x, y, z, r, h, col] of lumps) turned(s, col, x, y, [[r * 0.35, z], [r * 0.95, z + h * 0.28], [r, z + h * 0.5], [r * 0.7, z + h * 0.82], [0.05, z + h]], 7)
}
function neem(s: Solid) {
  s.column(0x6b5140, 0, 0, -1.2, 0.42, 5.2, 0.22, 6)
  s.beam(0x6b5140, [0, 0, 3.2], [2.3, 0.8, 6], 0.24)
  s.beam(0x6b5140, [0, 0, 3.4], [-1.9, -1.6, 6.2], 0.22)
  s.beam(0x6b5140, [0, 0, 3.8], [-0.6, 2.1, 6.6], 0.2)
  crown(s, [
    [0, 0, 5.4, 2.9, 5.6, 0x4f8c48],
    [2.4, 0.8, 4.6, 2.1, 3.9, 0x629c4d],
    [-2.2, -1.7, 4.9, 2.2, 3.9, 0x457f45],
    [-0.8, 2.3, 5.2, 2, 3.7, 0x6aa650],
    [0.9, -2.6, 5, 1.9, 3.5, 0x558f49],
  ])
}
function cedar(s: Solid) {
  s.column(0x5b4637, 0, 0, -1.4, 0.34, 5, 0.2, 6)
  for (let i = 0; i < 6; i++) {
    const z = 1.6 + i * 2.1
    const r = 3.3 * (1 - i / 6.6)
    turned(s, i % 2 ? 0x2f6a50 : 0x3a7757, (i % 2 ? 0.14 : -0.14), 0.1, [[r, z], [r * 0.62, z + 1.1], [0.1, z + 3.4]], 9)
  }
}
function palm(s: Solid) {
  let from: Vec = [0, 0, -1]
  for (let i = 1; i <= 6; i++) {
    const t = i / 6
    const to: Vec = [1.6 * t * t, 0.2 * t, -1 + 11.4 * t]
    s.beam(i % 2 ? 0x8b7156 : 0x7c644c, from, to, 0.42 - t * 0.16)
    from = to
  }
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4
    const reach = 3.2 + (i % 3) * 0.45
    const lift = 0.9 - (i % 4) * 0.35
    const at = (t: number, w: number): Vec => [
      from[0] + cos(a) * reach * t - sin(a) * w,
      from[1] + sin(a) * reach * t + cos(a) * w,
      from[2] + lift * sin(t * PI * 0.8) * 1.6 - t * t * 2.3,
    ]
    for (let k = 0; k < 3; k++) {
      const [t, u] = [k / 3, (k + 1) / 3]
      const [w, v] = [0.42 * sin(PI * (t * 0.8 + 0.12)), 0.42 * sin(PI * (u * 0.8 + 0.12))]
      s.face(i % 2 ? 0x4c8c3f : 0x6aa345, at(t, -w), at(t, 0), at(u, 0), at(u, -v), 0.84)
      s.face(i % 2 ? 0x5a9a46 : 0x78b04d, at(t, 0), at(t, w), at(u, v), at(u, 0), 1.05)
    }
  }
  for (let i = 0; i < 4; i++) dome(s, 0x7a8f35, from[0] + 0.35 * cos(i * 1.6), from[1] + 0.35 * sin(i * 1.6), from[2] - 0.45, 0.2, 0.3, 0, 6)
}
function bush(s: Solid) {
  crown(s, [[0, 0, -0.2, 0.9, 1.5, 0x5a9450], [0.5, 0.3, -0.2, 0.6, 1.1, 0x6ba856]])
}
/** One waiting passenger. Poses and clothes make the four kinds. */
function person(s: Solid, look: { top: number; legs: number; skin: number; hair: number; long?: boolean; scarf?: number; arms?: number }) {
  const { top, legs, skin, hair, long, scarf, arms = 0 } = look
  for (const x of [-0.1, 0.1]) {
    s.column(legs, x, 0, 0.06, 0.075, 0.82, 0.095, 6)
    s.box(0x2b2f38, x, 0.05, 0.05, 0.1, 0.26, 0.09)
  }
  if (long) turned(s, top, 0, 0, [[0.27, 0.52], [0.23, 0.95], [0.24, 1.3], [0.1, 1.46]], 9)
  else turned(s, top, 0, 0, [[0.19, 0.82], [0.2, 1.05], [0.24, 1.32], [0.1, 1.46]], 9)
  s.column(skin, 0, 0, 1.42, 0.06, 0.1, 0.06, 6)
  turned(s, skin, 0, 0.01, [[0.05, 1.47], [0.11, 1.55], [0.115, 1.63], [0.07, 1.73], [0.01, 1.75]], 8)
  turned(s, hair, 0, -0.025, [[0.12, 1.6], [0.125, 1.68], [0.08, 1.76], [0.01, 1.78]], 8)
  for (const side of [-1, 1]) {
    const hand: Vec = arms ? [side * 0.13, 0.34, 1.12] : [side * 0.29, 0.05, 0.84]
    const elbow: Vec = [side * 0.29, arms ? 0.06 : 0.0, 1.1]
    s.beam(top, [side * 0.22, 0, 1.35], elbow, 0.1)
    s.beam(skin, elbow, hand, 0.07)
  }
  if (scarf) {
    s.beam(scarf, [-0.18, 0.12, 1.4], [0.2, 0.17, 0.95], 0.13, 0.05)
    s.beam(scarf, [-0.18, -0.12, 1.4], [-0.26, -0.14, 0.7], 0.13, 0.04)
  }
}
function backpack(s: Solid) {
  person(s, { top: 0x2f7fb5, legs: 0x36405a, skin: 0xa36d49, hair: 0x1e1a1a })
  s.box(0xe2742f, 0, -0.26, 1.18, 0.32, 0.2, 0.46)
  s.box(0xb9541d, 0, -0.37, 1.08, 0.24, 0.06, 0.22)
}
function luggage(s: Solid) {
  person(s, { top: 0xd9a52f, legs: 0x5b4a44, skin: 0x8d5a3a, hair: 0x241d1b })
  s.box(0x8c2f45, 0.38, 0.03, 0.36, 0.26, 0.42, 0.58)
  s.box(0xd9c9a4, 0.38, 0.03, 0.4, 0.27, 0.43, 0.05)
  s.beam(0x3f474f, [0.38, 0.03, 0.65], [0.31, 0.04, 0.9], 0.035)
}
function reader(s: Solid) {
  person(s, { top: 0x4a8a64, legs: 0x3b3f4c, skin: 0xb27c55, hair: 0x2a2322, arms: 1 })
  s.face(0xf6f2e4, [-0.24, 0.36, 1.06], [0, 0.42, 1.04], [0, 0.45, 1.36], [-0.24, 0.39, 1.38], 1.1)
  s.face(0xe9e3d0, [0, 0.42, 1.04], [0.24, 0.36, 1.06], [0.24, 0.39, 1.38], [0, 0.45, 1.36], 1)
}
function kurta(s: Solid) {
  person(s, { top: 0xc24b72, legs: 0xf0e6d2, skin: 0x9b6644, hair: 0x1f1918, long: true, scarf: 0xf1b63a })
}
function trawler(s: Solid) {
  // A fishing boat with a painted hull, a wheelhouse and a mast.
  const at = (t: number, side: number, z: number): Vec => {
    const w = 2.6 * Math.sqrt(Math.max(0, 1 - Math.max(0, t) ** 2.4)) * (t < -0.8 ? 0.86 : 1)
    return [side * w * (z < 0.6 ? 0.66 : 1), t * 7.2, z + (t > 0.3 ? (t - 0.3) * 1.7 : 0)]
  }
  const steps = [-1, -0.8, -0.3, 0.2, 0.55, 0.8, 0.94, 1]
  for (let i = 1; i < steps.length; i++) {
    const [a, b] = [steps[i - 1], steps[i]]
    for (const side of [-1, 1]) {
      s.face(0xb23a2f, at(a, side, -0.4), at(b, side, -0.4), at(b, side, 0.6), at(a, side, 0.6), 0.8)
      s.face(0x1f78a8, at(a, side, 0.6), at(b, side, 0.6), at(b, side, 1.6), at(a, side, 1.6), 0.95)
      s.beam(0xf3c747, at(a, side, 1.66), at(b, side, 1.66), 0.16)
    }
    s.face(0xb98e5e, at(a, -1, 1.35), at(b, -1, 1.35), at(b, 1, 1.35), at(a, 1, 1.35), 1)
  }
  s.face(0x1f78a8, at(-1, -1, -0.4), at(-1, 1, -0.4), at(-1, 1, 1.6), at(-1, -1, 1.6), 0.7)
  s.box(0xf4efe0, 0, -2.6, 2.6, 2.6, 3, 2.4)
  s.box(night(s, 0xffd58a, 0x2f5269), 0, -2.6, 3.05, 2.64, 2.5, 0.75)
  s.box(0xd9552f, 0, -2.6, 3.9, 3.1, 3.6, 0.18)
  s.column(0x6b5140, 0, 1, 1.4, 0.13, 7, 0.07, 6)
  s.beam(0x6b5140, [0, 1, 6], [0, -5.2, 5], 0.1)
  s.beam(0x55616b, [0, 1, 8.3], [0, 7.2, 2.9], 0.035)
  s.beam(0x55616b, [0, 1, 8.3], [0, -6.6, 1.8], 0.035)
  s.face(0xf28a30, [0, 1, 8.2], [0, 1, 7.5], [0, -0.3, 7.8])
  for (let i = 0; i < 4; i++) s.box([0x3f9b8f, 0xe8b13c][i % 2], -0.8 + (i % 2) * 1.6, 2.4 + Math.floor(i / 2) * 1.2, 1.65, 0.9, 0.8, 0.55)
}
export function lighthouse(s: Solid) {
  const [top, bands] = [21, 6]
  const r = (z: number) => 3 - (z / top) * 1.2
  s.column(0xb9b4a5, 0, 0, -1.4, 3.3, 1.9, 3.3, 14)
  for (let i = 0; i < bands; i++) {
    const [a, b] = [0.4 + (i * (top - 0.4)) / bands, 0.4 + ((i + 1) * (top - 0.4)) / bands]
    turned(s, i % 2 ? 0xc8402f : 0xf6f2e6, 0, 0, [[r(a), a], [r(b), b]], 16)
  }
  s.box(0x5a4433, 0, r(1) - 0.02, 1.5, 0.95, 0.12, 2)
  for (let i = 1; i < 4; i++) s.box(0x3b5264, 0, r(i * 5) + 0.01, i * 5, 0.55, 0.08, 0.95)
  turned(s, 0x39495a, 0, 0, [[1.9, 20.7], [2.7, 21.1], [2.7, 21.35], [1.5, 21.35]], 16)
  for (let i = 0; i < 12; i++) {
    const p = (k: number, z: number): Vec => [2.6 * cos((k * PI) / 6), 2.6 * sin((k * PI) / 6), z]
    s.beam(0xd6dce0, p(i, 21.3), p(i, 22.3), 0.06)
    s.beam(0xd6dce0, p(i, 22.3), p(i + 1, 22.3), 0.07)
  }
  turned(s, s.night ? -0xffe29a : 0xa9d3de, 0, 0, [[1.35, 21.35], [1.35, 23.7]], 10)
  s.column(-0xffeeb0, 0, 0, 22, 0.42, 1, 0.42, 8)
  turned(s, 0xc8402f, 0, 0, [[1.65, 23.7], [1.2, 24.6], [0.25, 25.3], [0.12, 25.6], [0.02, 26.3]], 12)
}

export const library = {
  shelter, bench, lamp, planter, chai, footway, tank, auto, neem, cedar, palm, bush,
  backpack, luggage, reader, kurta, trawler, lighthouse,
}
export type Asset = keyof typeof library
