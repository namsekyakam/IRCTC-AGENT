import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';
import type { Overview } from './data';

/**
 * The base map: free OpenFreeMap street tiles in Safarnama's colours. It draws no country or
 * state borders on purpose: the free border data doesn't match India's official map.
 */
const palettes = {
  light: {
    water: '#C9DDF2', land: '#F6F3EC', green: '#DDE8D2', built: '#ECE8DF', road: '#FFFFFF', roadEdge: '#E2DACB',
    building: '#E3DED3', rail: '#8C9BB5', text: '#4A566B', halo: '#FFFFFF', waterText: '#5C86B0',
  },
  dark: {
    water: '#0A1422', land: '#141C29', green: '#17251F', built: '#1A2332', road: '#2A364A', roadEdge: '#202A3B',
    building: '#263247', rail: '#50658C', text: '#A9B6CB', halo: '#0F1722', waterText: '#4E77A6',
  },
};

const byZoom = (...stops: number[]): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], ...stops];
const label: ExpressionSpecification = ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name']];
const font = ['Noto Sans Regular'];

// Worded as the street map words it, so the two show as one.
const CREDIT = 'Data from <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>';

export const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

export function mapStyle(dark: boolean, accent: string, overview: Overview | null): StyleSpecification {
  const c = dark ? palettes.dark : palettes.light;
  const osm = (id: string, layer: string, rest: object) => ({ id, source: 'osm', 'source-layer': layer, ...rest }) as LayerSpecification;
  const road = (id: string, classes: string[], minzoom: number, width: ExpressionSpecification, color: string) =>
    osm(id, 'transportation', {
      type: 'line',
      minzoom,
      filter: ['in', 'class', ...classes],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': color, 'line-width': width },
    });
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      land: { type: 'geojson', data: overview?.land ?? EMPTY },
      osm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      rails: { type: 'geojson', data: overview?.rails ?? EMPTY, attribution: CREDIT },
      route: { type: 'geojson', data: EMPTY },
      stops: { type: 'geojson', data: EMPTY },
      area: { type: 'geojson', data: EMPTY },
      coaches: { type: 'geojson', data: EMPTY },
    },
    layers: [
      { id: 'sea', type: 'background', paint: { 'background-color': c.water } },
      { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': c.land, 'fill-antialias': false } },
      // Shown once the street tiles are in: their own coastline is far more exact than ours.
      { id: 'paper', type: 'background', layout: { visibility: 'none' }, paint: { 'background-color': c.land } },
      osm('green', 'landcover', {
        type: 'fill',
        filter: ['in', 'class', 'wood', 'grass', 'wetland'],
        paint: { 'fill-color': c.green, 'fill-opacity': byZoom(4, 0.45, 10, 0.8) },
      }),
      osm('built', 'landuse', {
        type: 'fill',
        minzoom: 6,
        filter: ['in', 'class', 'residential', 'commercial', 'industrial'],
        paint: { 'fill-color': c.built },
      }),
      osm('water', 'water', { type: 'fill', paint: { 'fill-color': c.water } }),
      osm('rivers', 'waterway', { type: 'line', paint: { 'line-color': c.water, 'line-width': byZoom(5, 0.6, 10, 1.4, 16, 5) } }),
      road('streets', ['minor', 'service'], 12.5, byZoom(12.5, 0.5, 15, 3, 18, 12), c.road),
      road('roads', ['secondary', 'tertiary'], 10, byZoom(10, 0.6, 14, 3, 18, 16), c.road),
      road('highway-edges', ['motorway', 'trunk', 'primary'], 7, byZoom(7, 0.8, 11, 2.4, 14, 5, 18, 24), c.roadEdge),
      road('highways', ['motorway', 'trunk', 'primary'], 8, byZoom(8, 0.4, 11, 1.4, 14, 3.6, 18, 21), c.road),
      osm('buildings', 'building', {
        type: 'fill-extrusion',
        minzoom: 14,
        paint: {
          'fill-extrusion-color': c.building,
          'fill-extrusion-opacity': byZoom(14, 0, 15, 0.85),
          'fill-extrusion-height': ['min', 90, ['coalesce', ['get', 'render_height'], 6]],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        },
      }),
      {
        id: 'rails',
        type: 'line',
        source: 'rails',
        maxzoom: 9.5,
        layout: { 'line-join': 'round' },
        paint: { 'line-color': c.rail, 'line-width': byZoom(3, 0.5, 6, 0.9, 9, 1.4), 'line-opacity': byZoom(3, 0.55, 8.5, 0.8, 9.5, 0) },
      },
      road('tracks', ['rail'], 8.5, byZoom(8.5, 0.8, 13, 1.8, 17, 4), c.rail),
      osm('sleepers', 'transportation', {
        type: 'line',
        minzoom: 13,
        filter: ['==', 'class', 'rail'],
        paint: { 'line-color': c.land, 'line-width': byZoom(13, 0.8, 17, 2.2), 'line-dasharray': [3, 3] },
      }),
      { id: 'area-fill', type: 'fill', source: 'area', paint: { 'fill-color': accent, 'fill-opacity': 0.08 } },
      { id: 'area-line', type: 'line', source: 'area', paint: { 'line-color': accent, 'line-width': 1.5, 'line-dasharray': [3, 2] } },
      {
        id: 'route-edge',
        type: 'line',
        source: 'route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': c.halo, 'line-width': byZoom(4, 5, 10, 8, 16, 12), 'line-opacity': 0.9 },
      },
      {
        id: 'route',
        type: 'line',
        source: 'route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['get', 'color'], 'line-width': byZoom(4, 2.4, 10, 4, 16, 6), 'line-opacity': ['case', ['get', 'done'], 0.38, 1] },
      },
      {
        id: 'stops',
        type: 'circle',
        source: 'stops',
        paint: {
          'circle-radius': byZoom(4, 1.6, 8, 3.6, 14, 6),
          'circle-color': c.halo,
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-width': byZoom(4, 1, 8, 2),
        },
      },
      osm('water-names', 'waterway', {
        type: 'symbol',
        minzoom: 9,
        layout: { 'text-field': label, 'text-font': font, 'text-size': 11, 'symbol-placement': 'line' },
        paint: { 'text-color': c.waterText, 'text-halo-color': c.halo, 'text-halo-width': 1 },
      }),
      osm('road-names', 'transportation_name', {
        type: 'symbol',
        minzoom: 13.5,
        layout: { 'text-field': label, 'text-font': font, 'text-size': 11, 'symbol-placement': 'line', 'symbol-spacing': 320 },
        paint: { 'text-color': c.text, 'text-halo-color': c.halo, 'text-halo-width': 1.4 },
      }),
      osm('places', 'place', {
        type: 'symbol',
        minzoom: 10.5,
        filter: ['in', 'class', 'city', 'town', 'village', 'suburb'],
        layout: {
          'text-field': label,
          'text-font': font,
          'text-size': ['match', ['get', 'class'], 'city', 15, 'town', 13, 11.5],
          'text-padding': 12,
          'symbol-sort-key': ['get', 'rank'],
        },
        paint: { 'text-color': c.text, 'text-halo-color': c.halo, 'text-halo-width': 1.5, 'text-opacity': 0.85 },
      }),
      {
        id: 'coaches',
        type: 'fill-extrusion',
        source: 'coaches',
        paint: {
          'fill-extrusion-color': ['get', 'color'],
          'fill-extrusion-height': ['get', 'top'],
          'fill-extrusion-base': ['get', 'base'],
          'fill-extrusion-opacity': 1,
        },
      },
    ],
  };
}
