import type { MapPick } from '../utils/navigation'
import type { Page } from './ui/controller'
import type { Pose } from './MapStage'
import type { Snap } from './core/framing'
import { readRideOptions, type RideOptions } from './core/rideLinks'
import { adventures } from './core/rides'
import { sharedDay } from './core/mystery'
import { dayString, today } from './core/time'

/** A 3D ride that is open on top of a train. A scenic ride has a slug. */
export type OpenRide = RideOptions & { slug?: string }
/** What a step in the browser's history had on screen, so back shows it as it was. */
export type Step = { page: Page; pose?: Pose; snap: Snap; scroll: number; ride?: OpenRide }

// Kept while the site is open. After a reload, a step is opened from its address instead.
export const steps = new Map<string, Step>()
/** The map steps in a row up to the current one, oldest first. */
export const trail: string[] = []

/** Follows the browser to a step: one just made after `from`, or one it went back or forward to. */
export function moveTo(key: string, from?: string) {
  const at = trail.indexOf(from ?? key)
  if (from !== undefined && at >= 0) trail.splice(at + 1, Infinity, key)
  else if (at < 0) trail.splice(0, Infinity, key)
}
export function remember(key: string, step: Step) {
  steps.delete(key)
  steps.set(key, step)
  if (steps.size > 60) steps.delete(steps.keys().next().value!)
}

/** The address of a panel. Places and typed words stay out of it: see MapPick. */
export function pickFor(page: Page, ride?: OpenRide): MapPick {
  if (ride?.slug) return { ride: ride.slug, ...look(ride) }
  switch (page.kind) {
    case 'explore':
      return {}
    case 'train':
      return {
        train: page.t.num,
        day: dayString(page.day),
        ...(ride ? { view: '3d', ...look(ride), km: ride.km?.toFixed(3), sight: ride.sight } : {}),
      }
    case 'station':
      return { station: page.code }
    case 'near':
      return { show: 'near', spot: page.p && [page.p[0], page.p[1]], label: page.label }
    case 'search':
      return { show: 'search', query: page.query }
    case 'mystery':
      return { show: 'mystery', date: page.date === undefined ? undefined : dayString(page.date) }
    case 'between':
      return { show: 'between', from: page.a, to: page.b }
    case 'rank':
      return { show: 'rank', sort: page.sort }
    default:
      return { show: page.kind }
  }
}
const look = ({ mode, angle, right }: OpenRide): MapPick => ({
  light: mode,
  camera: angle,
  side: right ? 'right' : undefined,
})

/** The panel an address asks for, when it isn't a train, a station or a ride. */
export function pageFor(pick: MapPick): Page {
  const code = (v?: string) => (v && /^[A-Z]{1,5}$/.test(v) ? v : undefined)
  switch (pick.show) {
    case 'near':
      return { kind: 'near', p: pick.spot, label: pick.label }
    case 'search':
      return { kind: 'search', query: pick.query ?? '' }
    case 'mystery':
      return { kind: 'mystery', date: sharedDay(pick.date ?? null, today(Date.now())) }
    case 'delays':
      return { kind: 'delays', index: 6 }
    case 'between':
      return { kind: 'between', a: code(pick.from), b: code(pick.to) }
    case 'rank':
      return {
        kind: 'rank',
        sort: (['distance', 'busy', 'speed', 'parcel', 'special'] as const).find((v) => v === pick.sort) ?? 'speed',
      }
    case 'saved':
    case 'passport':
    case 'india':
      return { kind: pick.show }
    default:
      return { kind: 'explore' }
  }
}
/** The 3D ride an address asks for, if any. */
export function rideFor(pick: MapPick): OpenRide | undefined {
  const params = new URLSearchParams()
  for (const k of ['light', 'camera', 'side', 'km', 'sight'] as const) if (pick[k]) params.set(k, pick[k])
  const scenic = adventures.find((v) => v.slug === pick.ride)
  if (scenic) return { ...readRideOptions(params, true), slug: scenic.slug }
  return pick.train && pick.view === '3d' ? readRideOptions(params, false) : undefined
}
