import { getApiBaseUrl } from '../services/api'
import { installNetwork, installReader, type Network } from './core/catalog'
import { installRails, type Rails } from './core/geometry'
import { expand, type LoadPhase, type Packed } from './core/transfer'
import snapshot from './snapshot.json'

export { snapshot }

/** Reads one map file. `onBytes` hears how much has arrived, for the loading bar. */
async function readFile<T>(name: string, onBytes?: (n: number) => void, reload = false): Promise<T> {
  const url = `${getApiBaseUrl()}/api/railmap/${snapshot.version}/${name}.json`
  for (let attempt = 0; ; attempt++) {
    let got = 0
    const abort = new AbortController()
    // Give up on a stalled download, not on a slow one that is still arriving.
    let timer = 0
    const alive = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => abort.abort(), 20000)
    }
    try {
      alive()
      const res = await fetch(url, { cache: attempt || reload ? 'reload' : 'default', signal: abort.signal })
      if (!res.ok || !res.body) throw new Error('The map data did not load.')
      const count = new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, out) {
          alive()
          got += chunk.byteLength
          onBytes?.(chunk.byteLength)
          out.enqueue(chunk)
        },
      })
      return (await new Response(res.body.pipeThrough(count)).json()) as T
    } catch (e) {
      onBytes?.(-got)
      if (attempt >= 2) throw e
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)))
    } finally {
      window.clearTimeout(timer)
    }
  }
}
installReader((path, retry) => readFile(path.replace(/\//g, '-'), undefined, retry > 0))

export type Loading = { phase?: LoadPhase; percent: number; failed?: boolean }
// Kept outside the page, so leaving the map and coming back shows it at once.
let state: Loading = { percent: 0 }
let running = false
const watchers = new Set<() => void>()
function report(next: Partial<Loading>) {
  state = { ...state, ...next }
  watchers.forEach((w) => w())
}
export const loadingState = () => state
export function watchLoading(listener: () => void) {
  watchers.add(listener)
  return () => {
    watchers.delete(listener)
  }
}

/** A light country view first, then the full timetable, then the detailed tracks. */
export async function loadRailmap() {
  if (running || state.phase === 'ready') return
  running = true
  let arrived = 0
  const count = (n: number) => {
    arrived += n
    const percent = Math.max(0, Math.min(99, Math.floor((100 * arrived) / snapshot.bytes)))
    if (percent !== state.percent) report({ percent })
  }
  report({ percent: 0, failed: false })
  let full = false
  const first = readFile<Network>('start')
    .then((data) => {
      if (full || state.phase) return
      installNetwork(data)
      report({ phase: 'preview' })
    })
    .catch(() => {})
  const tracks = readFile<Rails>('tracks', count).catch(() => undefined)
  try {
    const packed = await readFile<Packed>('services', count)
    full = true
    installNetwork(expand(packed))
    report({ phase: 'timetable' })
    const rails = await tracks
    installRails(rails)
    report({ phase: rails ? 'ready' : 'no-rails', percent: 100 })
  } catch {
    await first
    report(state.phase ? { phase: 'offline' } : { failed: true })
  } finally {
    running = false
  }
}
