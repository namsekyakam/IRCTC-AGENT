import type { Solid, Vec } from './solid'

const { cos, sin, PI } = Math

/** Turns an outline of [radius, height] pairs around a vertical axis: domes, bells, finials, urns. */
export function turned(s: Solid, col: number, x: number, y: number, outline: [number, number][], sides = 14) {
  const ring = ([r, z]: [number, number]): Vec[] =>
    Array.from({ length: sides }, (_, i): Vec => [
      x + r * cos((i * 2 * PI) / sides),
      y + r * sin((i * 2 * PI) / sides),
      z,
    ])
  for (let i = 1; i < outline.length; i++) s.strip(ring(outline[i - 1]), ring(outline[i]), col)
}
/** A dome that stands on height `z`. `bulge` above zero swells it like an onion. */
export function dome(s: Solid, col: number, x: number, y: number, z: number, r: number, h: number, bulge = 0, sides = 16) {
  const steps = 7
  turned(
    s,
    col,
    x,
    y,
    Array.from({ length: steps + 1 }, (_, i): [number, number] => {
      const t = i / steps
      const round = cos((t * PI) / 2)
      return [Math.max(0.02, r * (round + bulge * sin(t * PI) * (1 - t))), z + h * sin((t * PI) / 2) * (1 - bulge * 0.1) + bulge * 0.1 * h * t]
    }),
    sides,
  )
}
export function finial(s: Solid, x: number, y: number, z: number, h: number, col = 0xe9b949) {
  turned(s, col, x, y, [[h * 0.03, z], [h * 0.14, z + h * 0.22], [h * 0.05, z + h * 0.42], [h * 0.09, z + h * 0.58], [0.01, z + h]], 7)
}
/** A small open pavilion on pillars with a dome, the chhatri of Mughal and Rajput roofs. */
export function pavilion(s: Solid, stone: number, cap: number, x: number, y: number, z: number, r: number, h: number) {
  for (let i = 0; i < 6; i++)
    s.column(stone, x + r * 0.82 * cos((i * PI) / 3), y + r * 0.82 * sin((i * PI) / 3), z, r * 0.12, h * 0.48, r * 0.12, 5)
  s.column(stone, x, y, z + h * 0.48, r * 1.12, h * 0.07, r * 1.02, 10)
  dome(s, cap, x, y, z + h * 0.55, r * 0.86, h * 0.36, 0.25, 10)
  finial(s, x, y, z + h * 0.9, h * 0.2)
}
/**
 * A pointed or round arch let into a wall. The wall faces along `side` on the `axis`; `at` runs along it.
 */
export function arch(
  s: Solid,
  col: number,
  axis: 'x' | 'y',
  side: number,
  face: number,
  at: number,
  z: number,
  w: number,
  h: number,
  pointed = true,
) {
  const p = (u: number, v: number): Vec => (axis === 'y' ? [at + u, side * face, z + v] : [side * face, at + u, z + v])
  const spring = h - w * (pointed ? 0.62 : 0.5)
  s.face(col, p(-w / 2, 0), p(w / 2, 0), p(w / 2, spring), p(-w / 2, spring), 0.8)
  const crown = pointed
    ? [p(-w / 2, spring), p(-w * 0.36, spring + (h - spring) * 0.62), p(0, h), p(w * 0.36, spring + (h - spring) * 0.62), p(w / 2, spring)]
    : Array.from({ length: 7 }, (_, i) => p((-w / 2) * cos((i * PI) / 6), spring + (w / 2) * sin((i * PI) / 6)))
  const base = p(0, spring)
  for (let i = 1; i < crown.length; i++) s.face(col, base, crown[i - 1], crown[i], undefined, 0.8)
}
/** A row of lit windows along a wall. */
export function windows(s: Solid, axis: 'x' | 'y', face: number, from: number, to: number, z: number, n: number, w: number, h: number, col = 0x35516b) {
  for (const side of [-1, 1])
    for (let i = 0; i < n; i++)
      arch(s, s.night && (i * 7 + (side > 0 ? 3 : 0)) % 5 < 3 ? -0xffc26a : col, axis, side, face, from + ((i + 0.5) * (to - from)) / n, z, w, h, false)
}
