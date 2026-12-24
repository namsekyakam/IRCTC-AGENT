import type { GeoJSONSource, MapMouseEvent } from 'maplibre-gl';
import { AttributionControl, GLMap } from './gl';
import { groups, name, point, stationPriority } from './core/catalog.ts';
import type { Point } from './core/catalog.ts';
import { bearing, positionAt, route } from './core/geometry.ts';
import { active, distanceCovered, hiddenPosition, inProgress, run } from './core/motion.ts';
import type { Fixes, Run } from './core/motion.ts';
import { EMPTY, mapStyle } from './style';
import type { Overview } from './data';

/** What the page wants to see on the map. */
export interface Scene {
  fixes: Fixes;
  /** Train types shown, as positions in `groups`. */
  shown: Set<number>;
  train: Run | null;
  station: string | null;
  /** The spot "What just passed me?" looks around. */
  spot: { at: Point; km: number } | null;
}

export type Pick = { train: Run } | { station: string } | { place: Point };

interface Options {
  dark: boolean;
  accent: string;
  overview: Overview | null;
  onPick: (pick: Pick) => void;
  /** The person moved the map by hand, so riding along stops. */
  onLeaveRide: () => void;
  onRuns: (runs: Run[]) => void;
}

const INDIA: [number, number, number, number] = [68.2, 7.2, 96.2, 35.2];
const FONT = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
// Which trains are drawn last, so the well-known ones stay on top of the locals.
const ORDER = [6, 5, 7, 4, 3, 2, 1, 0];
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The moving map. Streets and lines are drawn by MapLibre; trains and stations are painted on a
 * canvas on top, which keeps thousands of moving dots cheap on a phone.
 */
export class Stage {
  private map: GLMap;
  private canvas = document.createElement('canvas');
  private ink: CanvasRenderingContext2D;
  private opts: Options;
  private scene: Scene = { fixes: {}, shown: new Set(groups.map((_, i) => i)), train: null, station: null, spot: null };
  private runs: Run[] = [];
  private listedAt = 0;
  private movedAt = 0;
  private drawnRide = false;
  private frame = 0;
  private loaded = false;
  private started = false;
  private streets = false;
  private riding = false;
  private rideAt = 0;
  private widths = new Map<string, number>();
  private padding = { top: 0, bottom: 0, left: 0, right: 0 };
  private routeKey = '';

  constructor(box: HTMLElement, opts: Options) {
    this.opts = opts;
    this.map = new GLMap({
      container: box,
      style: mapStyle(opts.dark, opts.accent, opts.overview),
      bounds: INDIA,
      minZoom: 2.8,
      maxZoom: 17.5,
      maxPitch: 70,
      maxBounds: [40, -15, 125, 52],
      attributionControl: false,
      dragRotate: true,
    });
    this.map.addControl(new AttributionControl({ compact: true }), 'bottom-right');
    this.map.touchPitch.disable();
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    this.map.getCanvasContainer().appendChild(this.canvas);
    this.ink = this.canvas.getContext('2d')!;
    this.map.on('style.load', () => {
      this.loaded = true;
      this.routeKey = '';
      this.showStreets();
      this.pushLines();
    });
    this.map.on('sourcedata', (e) => {
      if (!this.streets && e.sourceId === 'osm' && e.tile) {
        this.streets = true;
        this.showStreets();
      }
    });
    // Without a connection to the street map, the outline, railway lines and trains still work.
    this.map.on('error', () => {});
    this.map.on('render', () => this.paint());
    this.map.on('click', (e) => this.click(e));
    this.map.on('mousemove', (e) => {
      this.map.getCanvas().style.cursor = this.hit(e.point.x, e.point.y) ? 'pointer' : '';
    });
    for (const type of ['dragstart', 'zoomstart', 'rotatestart'] as const) {
      this.map.on(type, (e) => {
        if (this.riding && 'originalEvent' in e && e.originalEvent) {
          this.opts.onLeaveRide();
        }
      });
    }
    this.frame = requestAnimationFrame(this.tick);
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.map.remove();
  }

  /** The timetable has loaded: start moving the trains. */
  start() {
    this.started = true;
    this.listedAt = 0;
  }

  setOverview(overview: Overview) {
    this.opts.overview = overview;
    if (!this.loaded) {
      this.map.once('style.load', () => this.setOverview(overview));
      return;
    }
    this.put('land', overview.land);
    this.put('rails', overview.rails);
  }

  setLook(dark: boolean, accent: string) {
    if (dark === this.opts.dark && accent === this.opts.accent) return;
    this.opts.dark = dark;
    this.opts.accent = accent;
    this.loaded = false;
    this.map.setStyle(mapStyle(dark, accent, this.opts.overview), { diff: false });
  }

  /** Room taken by the panel, so what matters is centred in the part of the map you can see. */
  setPadding(padding: { top: number; bottom: number; left: number; right: number }) {
    this.padding = padding;
    // The map credits must stay readable above the panel on phones.
    const credits = this.map.getContainer().querySelector<HTMLElement>('.maplibregl-ctrl-bottom-right');
    if (credits) credits.style.bottom = `${padding.bottom}px`;
  }

  setScene(scene: Scene) {
    this.scene = scene;
    this.listedAt = 0;
    this.pushLines();
    this.map.triggerRepaint();
  }

  home() {
    this.map.fitBounds(INDIA, { padding: this.room(16), pitch: 0, bearing: 0, duration: this.time(900) });
  }

  zoom(by: number) {
    this.map.easeTo({ zoom: this.map.getZoom() + by, duration: this.time(250) });
  }

  showTrain(r: Run) {
    const trip = route(r.train);
    let [w, s, e, n] = [180, 90, -180, -90];
    for (const [code] of r.train.stops) {
      const [x, y] = point(code);
      w = Math.min(w, x);
      e = Math.max(e, x);
      s = Math.min(s, y);
      n = Math.max(n, y);
    }
    if (!trip.legs.length) return;
    this.map.fitBounds([w, s, e, n], { padding: this.room(48), maxZoom: 11, pitch: 0, bearing: 0, duration: this.time(1100) });
  }

  showPlace(at: Point, zoom: number) {
    this.map.flyTo({ center: at, zoom, pitch: 0, bearing: 0, padding: this.room(0), duration: this.time(1200) });
  }

  /** The camera follows close behind the chosen train, with its coaches drawn in 3D. */
  ride(on: boolean) {
    if (on === this.riding) return;
    this.riding = on;
    if (on && this.scene.train) {
      const r = this.scene.train;
      const duration = this.time(2200);
      this.rideAt = performance.now() + duration;
      this.map.flyTo({ center: r.position, zoom: 16.8, pitch: 66, bearing: r.bearing, padding: this.room(0), duration });
    } else if (!on) {
      this.map.stop();
      this.map.easeTo({ pitch: 0, duration: this.time(500) });
    }
  }

  private time = (ms: number) => (calm() ? 0 : ms);

  private room(extra: number) {
    const { top, bottom, left, right } = this.padding;
    // Never ask for more than the map has: MapLibre ignores a move it can't fit.
    const box = this.map.getContainer();
    const tall = Math.min(1, (box.clientHeight - 80) / Math.max(1, top + bottom + extra * 2));
    const wide = Math.min(1, (box.clientWidth - 80) / Math.max(1, left + right + extra * 2));
    return { top: (top + extra) * tall, bottom: (bottom + extra) * tall, left: (left + extra) * wide, right: (right + extra) * wide };
  }

  private put(source: string, data: GeoJSON.GeoJSON) {
    (this.map.getSource(source) as GeoJSONSource | undefined)?.setData(data);
  }

  private showStreets() {
    if (this.loaded && this.streets) this.map.setLayoutProperty('paper', 'visibility', 'visible');
  }

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    if (!this.started || document.hidden) return;
    const zoom = this.map.getZoom();
    if (now - this.listedAt > 1000) {
      this.listedAt = this.movedAt = now;
      this.runs = active(Date.now(), this.scene.fixes);
      this.runs.sort((a, b) => ORDER.indexOf(a.train.group) - ORDER.indexOf(b.train.group));
      this.opts.onRuns(this.runs);
      if (this.scene.train) this.pushLines();
      this.map.triggerRepaint();
    } else if (zoom > 9 && now - this.movedAt > (this.riding ? 32 : 120)) {
      // Close in, a train crosses several pixels a second: move the visible ones smoothly.
      this.movedAt = now;
      const time = Date.now();
      const box = this.map.getBounds();
      this.runs = this.runs.map((r) => (box.contains(r.position) ? run(r.train, r.day, time, r.fix) : r));
      this.map.triggerRepaint();
    }
    this.moveRide(now);
  };

  /** The chosen train, at this moment rather than when it was chosen. */
  private chosen(): Run | null {
    const t = this.scene.train;
    return t && (this.runs.find((r) => r.id === t.id) ?? t);
  }

  private moveRide(now: number) {
    const r = this.chosen();
    const close = !!r && inProgress(r) && !hiddenPosition(r) && this.map.getZoom() >= 14;
    if (!close) {
      if (this.drawnRide) this.put('coaches', EMPTY);
      this.drawnRide = false;
      return;
    }
    if (now !== this.movedAt || !this.loaded) return;
    this.drawnRide = true;
    this.put('coaches', coaches(r));
    if (this.riding && now > this.rideAt) {
      const from = this.map.getBearing();
      const turn = ((r.bearing - from + 540) % 360) - 180;
      this.map.jumpTo({ center: r.position, bearing: from + turn * 0.06 });
    }
  }

  /** The chosen train's route and stops, and the circle around a spot. */
  private pushLines() {
    if (!this.loaded) return;
    const { spot } = this.scene;
    const r = this.chosen();
    const key = [r?.id, r && Math.round(distanceCovered(r)), r?.phase, spot?.at, spot?.km].join();
    if (key === this.routeKey) return;
    this.routeKey = key;
    this.put('area', spot ? circle(spot.at, spot.km) : EMPTY);
    if (!r) {
      this.put('route', EMPTY);
      this.put('stops', EMPTY);
      return;
    }
    const color = groups[r.train.group].color;
    const trip = route(r.train);
    const at = hiddenPosition(r) ? 0 : distanceCovered(r);
    const before: Point[] = [];
    const after: Point[] = [];
    trip.legs.forEach((leg, i) =>
      leg.xy.forEach((p, k) => (trip.starts[i] + leg.ds[k] <= at ? before : after).push(p)),
    );
    const here = positionAt(trip, at);
    const line = (coordinates: Point[], done: boolean): GeoJSON.Feature => ({
      type: 'Feature',
      properties: { color, done },
      geometry: { type: 'LineString', coordinates },
    });
    this.put('route', {
      type: 'FeatureCollection',
      features: [line([...before, here], true), line([here, ...after], false)].filter(
        (f) => (f.geometry as GeoJSON.LineString).coordinates.length > 1,
      ),
    });
    this.put('stops', {
      type: 'FeatureCollection',
      features: r.train.stops.map(([code]) => ({
        type: 'Feature',
        properties: { color },
        geometry: { type: 'Point', coordinates: point(code) },
      })),
    });
  }

  private click(e: MapMouseEvent) {
    const hit = this.hit(e.point.x, e.point.y);
    this.opts.onPick(hit ?? { place: [e.lngLat.lng, e.lngLat.lat] });
  }

  private visible = (r: Run) => r.id === this.scene.train?.id || (this.scene.shown.has(r.train.group) && !hiddenPosition(r));

  private hit(x: number, y: number): Pick | null {
    let best: Pick | null = null;
    let near = 18;
    const box = this.map.getBounds();
    for (const r of this.runs) {
      if (!this.visible(r) || !box.contains(r.position)) continue;
      const p = this.map.project(r.position);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= near) {
        near = d;
        best = { train: r };
      }
    }
    if (best) return best;
    for (const s of this.stationsInView()) {
      const p = this.map.project(point(s));
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < near) {
        near = d;
        best = { station: s };
      }
    }
    return best;
  }

  private stationsInView() {
    const zoom = this.map.getZoom();
    const level = zoom < 6 ? 4 : zoom < 7.5 ? 3 : zoom < 9.5 ? 2 : zoom < 11 ? 1 : 0;
    const box = this.map.getBounds();
    const codes: string[] = [];
    for (const s of stationPriority) {
      if (s.level < level || !s.rank) continue;
      if (box.contains(point(s.code))) codes.push(s.code);
      if (codes.length >= 90) break;
    }
    return codes;
  }

  private width(text: string) {
    const key = this.ink.font + text;
    let w = this.widths.get(key);
    if (w === undefined) {
      if (this.widths.size > 4000) this.widths.clear();
      w = this.ink.measureText(text).width;
      this.widths.set(key, w);
    }
    return w;
  }

  private paint() {
    const { ink, canvas, map } = this;
    const { clientWidth: w, clientHeight: h } = map.getContainer();
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    ink.setTransform(ratio, 0, 0, ratio, 0, 0);
    ink.clearRect(0, 0, w, h);
    if (!this.started) return;
    const { dark, accent } = this.opts;
    const text = dark ? '#D5DEEC' : '#26334A';
    const halo = dark ? 'rgba(12,18,28,0.9)' : 'rgba(255,255,255,0.94)';
    const zoom = map.getZoom();
    const box = map.getBounds();
    const { train: chosen, station } = this.scene;
    const taken: [number, number, number, number][] = [];
    const free = (a: number, b: number, c: number, d: number) => {
      if (taken.some((t) => a < t[2] && c > t[0] && b < t[3] && d > t[1])) return false;
      taken.push([a, b, c, d]);
      return true;
    };
    ink.lineJoin = 'round';
    ink.textBaseline = 'middle';

    // Trains
    const radius = zoom < 5 ? 2.1 : zoom < 6.5 ? 2.7 : zoom < 8.5 ? 3.8 : 5.5;
    const labels: { r: Run; x: number; y: number }[] = [];
    let selected: { r: Run; x: number; y: number } | null = null;
    for (const r of this.runs) {
      if (!this.visible(r) || !box.contains(r.position)) continue;
      const { x, y } = map.project(r.position);
      if (r.id === chosen?.id) {
        selected = { r, x, y };
        continue;
      }
      ink.globalAlpha = chosen ? 0.35 : r.halt ? 0.7 : 1;
      this.dot(r, x, y, radius, zoom, halo);
      if (zoom >= 9 && !chosen) labels.push({ r, x, y });
    }
    ink.globalAlpha = 1;

    // Stations, busiest first; names only where they fit.
    ink.textAlign = 'center';
    const codes = this.stationsInView();
    if (station) codes.unshift(station);
    for (const code of codes) {
      const { x, y } = map.project(point(code));
      const main = code === station;
      ink.font = `600 ${main ? 13 : 11.5}px ${FONT}`;
      const title = name(code);
      const half = this.width(title) / 2 + 3;
      if (main ? taken.push([x - half, y - 22, x + half, y + 6]) < 0 : !free(x - half, y - 19, x + half, y + 5)) continue;
      ink.beginPath();
      ink.arc(x, y, main ? 6 : 2.6, 0, 7);
      ink.fillStyle = main ? accent : halo;
      ink.strokeStyle = main ? '#fff' : text;
      ink.lineWidth = main ? 2.5 : 1.4;
      ink.fill();
      ink.stroke();
      ink.lineWidth = 3.2;
      ink.strokeStyle = halo;
      ink.strokeText(title, x, y - 12);
      ink.fillStyle = text;
      ink.fillText(title, x, y - 12);
    }

    ink.font = `700 10.5px ${FONT}`;
    ink.textAlign = 'left';
    for (const { r, x, y } of labels) {
      const wide = this.width(r.train.num) + 8;
      if (free(x + 8, y - 8, x + 8 + wide, y + 8)) this.tag(r, x + 8, y, wide);
    }
    if (selected) {
      const { r, x, y } = selected;
      if (!this.drawnRide) {
        const beat = calm() ? 0.5 : (Date.now() % 1600) / 1600;
        ink.beginPath();
        ink.arc(x, y, 9 + beat * 13, 0, 7);
        ink.fillStyle = groups[r.train.group].color;
        ink.globalAlpha = 0.32 * (1 - beat);
        ink.fill();
        ink.globalAlpha = 1;
        this.dot(r, x, y, 8, 12, '#fff');
      }
      ink.font = `700 12px ${FONT}`;
      const wide = this.width(r.train.num) + 10;
      this.tag(r, x + 14, this.drawnRide ? y - 26 : y, wide);
      if (!calm()) map.triggerRepaint();
    }
  }

  private tag(r: Run, x: number, y: number, wide: number) {
    const { ink } = this;
    ink.beginPath();
    ink.roundRect(x, y - 8, wide, 16, 5);
    ink.fillStyle = groups[r.train.group].color;
    ink.fill();
    ink.fillStyle = '#fff';
    ink.fillText(r.train.num, x + (wide - this.width(r.train.num)) / 2, y + 0.5);
  }

  /** A dot from far away; closer in, an arrowhead that points where the train is going. */
  private dot(r: Run, x: number, y: number, radius: number, zoom: number, edge: string) {
    const { ink } = this;
    ink.fillStyle = groups[r.train.group].color;
    ink.strokeStyle = edge;
    if (zoom < 7 || r.halt) {
      ink.beginPath();
      ink.arc(x, y, radius, 0, 7);
      ink.lineWidth = zoom < 5 ? 0.6 : 1.4;
      ink.stroke();
      ink.fill();
      return;
    }
    ink.save();
    ink.translate(x, y);
    ink.rotate(((r.bearing - this.map.getBearing()) * Math.PI) / 180);
    ink.beginPath();
    ink.moveTo(0, -radius * 1.55);
    ink.lineTo(radius, radius);
    ink.lineTo(0, radius * 0.45);
    ink.lineTo(-radius, radius);
    ink.closePath();
    ink.lineWidth = 2.2;
    ink.stroke();
    ink.fill();
    ink.restore();
  }
}

/** The train as a line of 3D boxes on its own track. Drawn wider than life so it can be seen. */
function coaches(r: Run): GeoJSON.FeatureCollection {
  const trip = route(r.train);
  const head = distanceCovered(r);
  const color = groups[r.train.group].color;
  const count = [4, 5].includes(r.train.group) ? 10 : 16;
  const features: GeoJSON.Feature[] = [];
  for (let i = 0; i < count; i++) {
    const mid = head - 0.012 - i * 0.026;
    if (mid < 0.012) break;
    const front = positionAt(trip, mid + 0.0118);
    const back = positionAt(trip, mid - 0.0118);
    const squeeze = Math.cos((front[1] * Math.PI) / 180);
    const angle = (bearing(back, front) * Math.PI) / 180;
    const box = (half: number, top: number, base: number, fill: string) => {
      const dx = (Math.cos(angle) * half) / 111195 / squeeze;
      const dy = (-Math.sin(angle) * half) / 111195;
      features.push({
        type: 'Feature',
        properties: { color: fill, top, base },
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [front[0] + dx, front[1] + dy],
              [front[0] - dx, front[1] - dy],
              [back[0] - dx, back[1] - dy],
              [back[0] + dx, back[1] + dy],
              [front[0] + dx, front[1] + dy],
            ],
          ],
        },
      });
    };
    box(3.2, 3.2, 0.8, i === 0 ? '#1B2942' : color);
    box(3.2, 5, 3.2, i === 0 ? color : '#F4F6F9');
    box(3.2, 6, 5, i === 0 ? '#1B2942' : color);
    box(1.1, 6.5, 6, i === 0 ? color : '#F4F6F9');
  }
  return { type: 'FeatureCollection', features };
}

function circle([x, y]: Point, km: number): GeoJSON.Feature {
  const ring: Point[] = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    ring.push([x + (Math.cos(a) * km) / 111.195 / Math.cos((y * Math.PI) / 180), y + (Math.sin(a) * km) / 111.195]);
  }
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } };
}

