import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load, read } from './data.mjs'
import { numbered } from '../../src/railmap/core/catalog.ts'
import { route, km, positionAt, trackFlags } from '../../src/railmap/core/geometry.ts'
import { alongside, rightOfTrack } from '../../src/railmap/core/alongside.ts'
import {
  landmarks,
  exampleTrains,
  viewingLead,
  firstView,
} from '../../src/railmap/core/places.ts'
import { chapters, rideChapter, trackside } from '../../src/railmap/core/sights.ts'
import { MIN, today } from '../../src/railmap/core/time.ts'
import { tracksidePhotos, placeAlbum, photos } from '../../src/railmap/core/photos.ts'
import waters from '../../src/railmap/core/waters.json' with { type: 'json' }

load()
const katra = numbered.get('22440')
const trip = route(katra),
  points = chapters(katra)
const day = today(Date.parse('2026-12-16T14:55:00+05:30'))

test('geographic sides reverse on the return working and the actual landmark is in range', () => {
  const there = alongside(trip).views
  const back = alongside(route(numbered.get('22439'))).views
  const clock = there.find((v) => v.item.id === 'ghanta-ghar')
  assert(clock && !clock.right)
  assert(Math.abs(clock.distance - 193) < 5)
  for (const site of there) {
    assert.equal(site.right, rightOfTrack(trip, site.at, site.item.point))
    const reverse = back.find((v) => v.item.id === site.item.id)
    assert(reverse && reverse.right !== site.right)
    const d = km(positionAt(trip, site.at), site.item.point) * 1000
    assert(Math.abs(site.distance - d) < 3)
    assert(site.distance < site.item.range)
    assert.equal(trackFlags(trip, site.at) & 2, 0)
    assert.equal(trackside(katra, site.at)?.view?.item, site.item)
    const chapter = points.find((s) => s.view === site)
    const { enter, at } = rideChapter({ train: katra, times: katra.times, day }, chapter)
    assert(enter < at && at - enter <= 22000)
  }
})

test('tunnels hide nearby sights, and crossings require mapped rail bridges', () => {
  const fort = landmarks.find((p) => p.id === 'bahu')
  assert(km(positionAt(trip, 75.644), fort.point) < 0.2)
  assert(trackFlags(trip, 75.644) & 2)
  assert.equal(trackside(katra, 75.644).kind, 'tunnel')
  assert(!points.some((s) => s.view?.item.id === 'bahu'))
  const over = points.filter((s) => s.water)
  assert(over.some((s) => s.water === 'Sutlej'))
  assert(over.some((s) => s.water === 'Tawi'))
  for (const p of over) {
    assert.equal(p.kind, 'bridge')
    assert(p.end > p.at)
    assert(trackFlags(trip, (p.at + p.end) / 2) & 1)
    assert(Object.hasOwn(waters, p.water))
  }
})

test('nearby stations are passes and never become extra timetable calls', () => {
  const calls = points.filter((s) => s.kind === 'station')
  const pass = points.filter((s) => s.kind === 'pass')
  assert.deepEqual(
    calls.map((s) => s.code),
    katra.stops.map((s) => s[0]),
  )
  assert(pass.length > 60)
  for (const p of pass) {
    assert.equal(p.index, undefined)
    assert(calls.every((s) => Math.abs(s.at - p.at) > 0.38))
    assert(!(trackFlags(trip, p.at) & 2))
    const when = rideChapter({ train: katra, times: katra.times, day }, p)
    assert(Number.isFinite(when.at) && when.enter <= when.at && when.at - when.enter < MIN)
  }
  const first = pass.find((p) => p.code === 'CRWL')
  assert.equal(trackside(katra, first.at, points)?.kind, 'pass')
  assert.equal(trackside(katra, 0, points).code, 'SVDK')
  const missing = { ...trip, legs: trip.legs.map((l) => ({ ...l, match: false })) }
  const sketch = alongside(missing)
  assert.equal(sketch.stations.length, katra.stops.length)
  assert.equal(sketch.waters.length, 0)
  assert.equal(sketch.views.length, 0)
})

test('sample links use the correct train and side for the current timetable', () => {
  assert(Object.keys(exampleTrains).length >= 23)
  for (const [id, number] of Object.entries(exampleTrains)) {
    const train = numbered.get(number)
    const view = alongside(route(train)).views.find((p) => p.item.id === id)
    assert(view, number + ' ' + id)
    assert.equal(trackside(train, Math.max(0, view.at - viewingLead(id)))?.view?.item.id, id)
    const image = tracksidePhotos[id]
    if (!image) continue
    assert(photos[image]?.license)
    assert.equal(placeAlbum(id)[0]?.id, image)
  }
})

test('platform geometry is a compact, documented geographic database', () => {
  const atlas = read('platforms')
  let stationCount = 0,
    bridges = 0
  assert(Object.keys(atlas).length > 3000)
  for (const [code, [lon, lat, shapes]] of Object.entries(atlas)) {
    assert(lon >= 67 && lon <= 99 && lat >= 6 && lat <= 38, code)
    if (shapes.some(([shape]) => shape === 'platform' || shape === 'line')) stationCount++
    for (const [role, ...xy] of shapes) {
      assert(['platform', 'line', 'canopy', 'hall', 'footway'].includes(role), role)
      if (role === 'footway') bridges++
      assert(xy.length % 2 === 0 && xy.length >= (role === 'footway' ? 4 : 6))
      assert(
        xy.every((v) => Number.isInteger(v) && Math.abs(v) <= 30000),
        code,
      )
    }
  }
  assert(stationCount >= 3000)
  assert(bridges > 1100)
})

