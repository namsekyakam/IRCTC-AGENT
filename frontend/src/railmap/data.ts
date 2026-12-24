import { getApiBaseUrl } from '../services/api';
import { installNetwork } from './core/catalog.ts';
import type { Performance, Point } from './core/catalog.ts';
import { installRails } from './core/geometry.ts';
import type { Rails } from './core/geometry.ts';
import { expand } from './core/transfer.ts';
import type { Packed } from './core/transfer.ts';
import snapshot from './snapshot.json';

export { snapshot };

/** Reads one map file. `onBytes` hears how much has arrived, for the loading bar. */
async function readFile<T>(name: string, onBytes?: (n: number) => void): Promise<T> {
  const url = `${getApiBaseUrl()}/api/railmap/${snapshot.version}/${name}.json`;
  for (let attempt = 0; ; attempt++) {
    let got = 0;
    try {
      const res = await fetch(url, attempt ? { cache: 'reload' } : undefined);
      if (!res.ok || !res.body) throw new Error('The map data did not load.');
      const count = new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, out) {
          got += chunk.byteLength;
          onBytes?.(chunk.byteLength);
          out.enqueue(chunk);
        },
      });
      return (await new Response(res.body.pipeThrough(count)).json()) as T;
    } catch (e) {
      onBytes?.(-got);
      if (attempt >= 2) throw e;
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
  }
}

/** Points from the encoded polyline format, in units of 1/`scale` degrees. */
function decode(text: string, scale: number): Point[] {
  const points: Point[] = [];
  let i = 0;
  let x = 0;
  let y = 0;
  const next = () => {
    let bits = 0;
    let shift = 0;
    let c;
    do {
      c = text.charCodeAt(i++) - 63;
      bits |= (c & 31) << shift;
      shift += 5;
    } while (c >= 32);
    return bits & 1 ? -(bits + 1) / 2 : bits / 2;
  };
  while (i < text.length) points.push([(x += next()) / scale, (y += next()) / scale]);
  return points;
}

/** A light outline of the land and every railway line, drawn while the rest loads. */
export interface Overview {
  land: GeoJSON.Feature;
  rails: GeoJSON.Feature;
}

const once = <T,>(load: () => Promise<T>) => {
  let running: Promise<T> | undefined;
  return () =>
    (running ??= load().catch((e) => {
      running = undefined;
      throw e;
    }));
};

export const loadOverview = once(async (): Promise<Overview> => {
  const raw = await readFile<{ land: string[][]; rails: string[] }>('overview');
  return {
    land: {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: raw.land.map((rings) => rings.map((r) => decode(r, 100))) },
    },
    rails: {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiLineString', coordinates: raw.rails.map((r) => decode(r, 100)) },
    },
  };
});

let ready = false;
/** Whether the timetable and tracks are already in memory (they stay after leaving the map). */
export const railmapReady = () => ready;

let arrived = 0;
const watchers = new Set<(share: number) => void>();
const count = (n: number) => {
  arrived += n;
  watchers.forEach((w) => w(Math.max(0, Math.min(1, arrived / snapshot.bytes))));
};
const loadNetwork = once(async () => {
  arrived = 0;
  const [services, tracks] = await Promise.all([readFile<Packed>('services', count), readFile<Rails>('tracks', count)]);
  installNetwork(expand(services));
  installRails(tracks);
  ready = true;
});

/** Loads the timetable and tracks, once per visit. */
export async function loadRailmap(onProgress: (share: number) => void) {
  watchers.add(onProgress);
  try {
    await loadNetwork();
  } finally {
    watchers.delete(onProgress);
  }
}

const history = new Map<string, Promise<Record<string, Performance>>>();
/** How late the train usually is at each stop, and its last runs. Undefined when there is no record. */
export async function loadHistory(num: string): Promise<Performance | undefined> {
  const id = num.slice(0, 2);
  let file = history.get(id);
  if (!file) {
    file = readFile<Record<string, Performance>>('history-' + id);
    history.set(id, file);
    file.catch(() => history.delete(id));
  }
  return (await file)[num];
}
