import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { TrainStopItem } from '../types';

// Fix default marker icon paths breaking under bundlers
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

interface StationMapViewProps {
  stops: TrainStopItem[];
  boardingCode?: string;
  alightingCode?: string;
}

export const StationMapView: React.FC<StationMapViewProps> = ({ stops, boardingCode, alightingCode }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);

  const validStops = stops.filter(s => typeof s.lat === 'number' && typeof s.lon === 'number');

  useEffect(() => {
    if (!containerRef.current || validStops.length === 0) return;

    const map = L.map(containerRef.current, { scrollWheelZoom: false });
    mapRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    const latlngs: [number, number][] = validStops.map(s => [s.lat as number, s.lon as number]);
    L.polyline(latlngs, { color: 'var(--accent)'.startsWith('var') ? '#f97316' : '#f97316', weight: 3, opacity: 0.8 }).addTo(map);

    validStops.forEach(s => {
      const isBoarding = s.code === boardingCode;
      const isAlighting = s.code === alightingCode;
      const color = isBoarding ? '#16a34a' : isAlighting ? '#dc2626' : '#3b82f6';
      const marker = L.circleMarker([s.lat as number, s.lon as number], {
        radius: isBoarding || isAlighting ? 7 : 4,
        color,
        fillColor: color,
        fillOpacity: 1,
        weight: 2,
      }).addTo(map);
      marker.bindTooltip(
        `<strong>${s.name} (${s.code})</strong>${s.platform ? `<br/>Platform ${s.platform}` : ''}${
          isBoarding ? '<br/>Your Boarding' : isAlighting ? '<br/>Your Destination' : ''
        }`,
        { direction: 'top' }
      );
    });

    map.fitBounds(latlngs, { padding: [30, 30] });

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stops, boardingCode, alightingCode]);

  if (validStops.length === 0) {
    return (
      <div className="py-12 text-center text-xs font-mono text-zinc-500 dark:text-zinc-400">
        Route coordinates unavailable for this train.
      </div>
    );
  }

  return <div ref={containerRef} className="w-full h-72 sm:h-96 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800" />;
};
