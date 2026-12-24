// Rebuilds the live train map's data from a checkout of TrainRadar (its data files are open:
// timetable and delay records CC BY 4.0, stations and tracks ODbL, land outline public domain).
//
//   git clone --depth 1 https://github.com/CodeSarthak/trainradar /tmp/trainradar
//   node frontend/scripts/build-railmap.mjs /tmp/trainradar
//
// Writes backend/app/data/railmap/*.json.br and frontend/src/railmap/snapshot.json.
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { brotliCompressSync, constants, gunzipSync } from 'node:zlib'
import { compact } from '../src/railmap/core/transfer.ts'

const source = process.argv[2]
if (!source) throw Error('Give the path of a TrainRadar checkout')
const data = path.join(source, 'public/data')
const root = path.join(import.meta.dirname, '../..')
const out = path.join(root, 'backend/app/data/railmap')
const read = (f) => JSON.parse(gunzipSync(fs.readFileSync(path.join(data, f))))
const hash = createHash('sha256')
function write(name, value) {
  const raw = Buffer.from(JSON.stringify(value).replace(/\bJuncion\b/g, 'Junction')) // a spelling slip in the source
  hash.update(raw)
  const packed = brotliCompressSync(raw, {
    params: {
      [constants.BROTLI_PARAM_QUALITY]: 11,
      [constants.BROTLI_PARAM_LGWIN]: 24,
      [constants.BROTLI_PARAM_SIZE_HINT]: raw.length,
    },
  })
  fs.writeFileSync(path.join(out, name + '.json.br'), packed)
  if (!name.startsWith('history-')) console.log(name, Math.round(packed.length / 1024) + ' KB')
  return raw.length
}

// Tracks use the encoded polyline format, in units of 1e-5 degrees (about a metre).
function decode(text) {
  const points = []
  let i = 0
  let x = 0
  let y = 0
  const next = () => {
    let bits = 0
    let shift = 0
    let c
    do {
      c = text.charCodeAt(i++) - 63
      bits |= (c & 31) << shift
      shift += 5
    } while (c >= 32)
    return bits & 1 ? -(bits + 1) / 2 : bits / 2
  }
  while (i < text.length) points.push([(x += next()), (y += next())])
  return points
}
function encode(points) {
  let text = ''
  let x = 0
  let y = 0
  const put = (v) => {
    v = v < 0 ? -v * 2 - 1 : v * 2
    while (v >= 32) {
      text += String.fromCharCode(((v & 31) | 32) + 63)
      v >>>= 5
    }
    text += String.fromCharCode(v + 63)
  }
  for (const [a, b] of points) {
    put(a - x)
    put(b - y)
    x = a
    y = b
  }
  return text
}
/** Drops points that are within `tolerance` of the line without them. */
function simplify(points, tolerance) {
  if (points.length < 3) return points
  const keep = new Uint8Array(points.length)
  keep[0] = keep[points.length - 1] = 1
  const todo = [[0, points.length - 1]]
  while (todo.length) {
    const [a, b] = todo.pop()
    const [ax, ay] = points[a]
    const dx = points[b][0] - ax
    const dy = points[b][1] - ay
    const size = dx * dx + dy * dy
    let most = tolerance * tolerance
    let at = -1
    for (let i = a + 1; i < b; i++) {
      const px = points[i][0] - ax
      const py = points[i][1] - ay
      const u = size ? Math.max(0, Math.min(1, (px * dx + py * dy) / size)) : 0
      const d = (px - u * dx) ** 2 + (py - u * dy) ** 2
      if (d > most) {
        most = d
        at = i
      }
    }
    if (at > 0) {
      keep[at] = 1
      todo.push([a, at], [at, b])
    }
  }
  return points.filter((_, i) => keep[i])
}

/** The whole network as a light sketch for the country view: parallel tracks merged on a 1 km grid. */
function sketch(lines) {
  const GRID = 1000
  const links = new Map()
  const join = (a, b) => (links.get(a) ?? links.set(a, new Set()).get(a)).add(b)
  for (const line of lines) {
    let last
    for (let i = 0; i < line.length; i++) {
      const from = line[Math.max(0, i - 1)]
      const steps = Math.max(1, Math.ceil(Math.hypot(line[i][0] - from[0], line[i][1] - from[1]) / GRID))
      for (let s = 1; s <= steps; s++) {
        const x = Math.round((from[0] + ((line[i][0] - from[0]) * s) / steps) / GRID)
        const y = Math.round((from[1] + ((line[i][1] - from[1]) * s) / steps) / GRID)
        const cell = x * 100000 + y
        if (last !== undefined && cell !== last) {
          join(last, cell)
          join(cell, last)
        }
        last = cell
      }
    }
  }
  const used = new Set()
  const key = (a, b) => (a < b ? a + '_' + b : b + '_' + a)
  const paths = []
  const walk = (a, b) => {
    const chain = [a, b]
    used.add(key(a, b))
    while (links.get(chain.at(-1)).size === 2) {
      const next = [...links.get(chain.at(-1))].find((c) => c !== chain.at(-2))
      if (used.has(key(chain.at(-1), next))) break
      used.add(key(chain.at(-1), next))
      chain.push(next)
    }
    paths.push(chain.map((c) => [Math.floor(c / 100000), c % 100000]))
  }
  for (const [a, set] of links) if (set.size !== 2) for (const b of set) if (!used.has(key(a, b))) walk(a, b)
  for (const [a, set] of links) for (const b of set) if (!used.has(key(a, b))) walk(a, b)
  return paths.map((p) => encode(simplify(p, 0.9)))
}

/** Land around India only, from Natural Earth. It shows until the street map has loaded. */
function land() {
  const [west, south, east, north] = [55, -5, 110, 45]
  const cut = (ring, inside, meet) => {
    const res = []
    for (let i = 0; i < ring.length; i++) {
      const a = ring[(i + ring.length - 1) % ring.length]
      const b = ring[i]
      if (inside(b)) {
        if (!inside(a)) res.push(meet(a, b))
        res.push(b)
      } else if (inside(a)) res.push(meet(a, b))
    }
    return res
  }
  const atX = (x) => (a, b) => [x, a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])]
  const atY = (y) => (a, b) => [a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]), y]
  const clip = (ring) => {
    let r = cut(ring, (p) => p[0] >= west, atX(west))
    r = cut(r, (p) => p[0] <= east, atX(east))
    r = cut(r, (p) => p[1] >= south, atY(south))
    return cut(r, (p) => p[1] <= north, atY(north))
  }
  const json = JSON.parse(fs.readFileSync(path.join(data, 'land.geojson')))
  const shapes = (json.features ?? [json]).map((f) => f.geometry ?? f)
  const polygons = shapes.flatMap((g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []))
  return polygons
    .map((rings) =>
      rings
        .map((ring) => simplify(clip(ring).map(([x, y]) => [Math.round(x * 100), Math.round(y * 100)]), 1))
        .filter((r) => r.length > 3)
        .map((r) => encode([...r, r[0]])),
    )
    .filter((r) => r.length)
}

fs.rmSync(out, { recursive: true, force: true })
fs.mkdirSync(out, { recursive: true })
const network = read('services.bin')
const { routes, lines, flags } = read('alignments.bin')
const tracks = lines.map((l) => simplify(decode(l), 10))
let bytes = write('overview', { rails: sketch(tracks), land: land() })
bytes += write('services', compact(network))
bytes += write('tracks', { routes, lines: tracks.map(encode), flags })
for (const f of fs.readdirSync(path.join(data, 'history'))) write('history-' + f.slice(0, 2), read('history/' + f))
const snapshot = {
  version: hash.digest('hex').slice(0, 12),
  asof: network.asof,
  since: network.since,
  /** Unpacked size of the three main files, for the loading bar. */
  bytes,
}
fs.writeFileSync(path.join(root, 'frontend/src/railmap/snapshot.json'), JSON.stringify(snapshot, null, 2) + '\n')
console.log(snapshot)
