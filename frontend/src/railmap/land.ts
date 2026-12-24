import rings from './land.json'
import type { MultiPolygon } from 'geojson'
import { clamp } from './core/geometry'

// Land without any borders (Natural Earth, public domain).
export const unit = Math.PI / 180
export const ordinate = (lat: number) => Math.asinh(Math.tan(clamp(lat, -84, 84) * unit)) / unit
export const latitude = (v: number) => Math.atan(Math.sinh(v * unit)) / unit
let coast: Path2D | undefined
export function coastline() {
  if (coast) return coast
  coast = new Path2D()
  for (const part of rings) {
    coast.moveTo(part[0], part[1])
    for (let j = 2; j < part.length; j += 2) coast.lineTo(part[j], part[j + 1])
  }
  return coast
}
export function land(): MultiPolygon {
  return {
    type: 'MultiPolygon',
    coordinates: rings.map((row) => {
      const ring: number[][] = []
      for (let i = 0; i < row.length; i += 2)
        ring.push([row[i] / 100 + 80, latitude(row[i + 1] / 100 + 24)])
      return [ring]
    }),
  }
}
