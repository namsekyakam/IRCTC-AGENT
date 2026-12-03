import React, { useState, useEffect, lazy, Suspense } from 'react';
import {
  X, Search, Clock, UtensilsCrossed, Star, Map as MapIcon, Radio, List,
  MapPin, Gauge, CalendarDays, Sparkles, Zap,
} from 'lucide-react';
import { getTrainSchedule } from '../services/api';
import type { TrainScheduleResponse, TrainStopItem } from '../types';
const StationMapView = lazy(() => import('./StationMapView').then(m => ({ default: m.StationMapView })));
import { LiveStatusView } from './LiveStatusView';

interface TrainScheduleModalProps {
  trainNo: string;
  trainName: string;
  boardingCode?: string;
  alightingCode?: string;
  initialView?: 'LIST' | 'MAP' | 'LIVE';
  onClose: () => void;
}

const StarRating: React.FC<{ value: number; label: string }> = ({ value, label }) => (
  <div className="flex items-center gap-1.5">
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map(i => (
        <Star
          key={i}
          className="w-3 h-3"
          style={{
            color: i <= Math.round(value) ? 'var(--accent)' : 'var(--warm-border)',
            fill: i <= Math.round(value) ? 'var(--accent)' : 'transparent',
          }}
        />
      ))}
    </div>
    <span className="text-[11px] font-mono font-bold" style={{ color: 'var(--ink)' }}>
      {value.toFixed(1)}
    </span>
    <span className="text-[10px] font-mono" style={{ color: 'var(--muted)' }}>{label}</span>
  </div>
);

function computeSegmentSpeed(prevStop: TrainStopItem, currStop: TrainStopItem): number | null {
  const d1 = parseFloat(prevStop.distance_km);
  const d2 = parseFloat(currStop.distance_km);
  if (isNaN(d1) || isNaN(d2) || d2 <= d1) return null;
  const dist = d2 - d1;

  const depStr = prevStop.departure && prevStop.departure !== '--:--' ? prevStop.departure : null;
  const arrStr = currStop.arrival && currStop.arrival !== '--:--' ? currStop.arrival : null;
  if (!depStr || !arrStr) return null;

  const [dh, dm] = depStr.split(':').map(Number);
  const [ah, am] = arrStr.split(':').map(Number);
  if (isNaN(dh) || isNaN(dm) || isNaN(ah) || isNaN(am)) return null;

  let depMin = dh * 60 + dm + (prevStop.day - 1) * 1440;
  let arrMin = ah * 60 + am + (currStop.day - 1) * 1440;
  if (arrMin <= depMin) arrMin += 1440;

  const timeDiff = arrMin - depMin;
  if (timeDiff <= 0) return null;
  return Math.round((dist / timeDiff) * 60);
}

const KNOWN_JUNCTIONS = new Set([
  'NDLS', 'CNB', 'ALD', 'MGS', 'DDU', 'DNR', 'HWH', 'CSTM', 'BCT',
  'ADI', 'BPL', 'NGP', 'BZA', 'GNT', 'MAS', 'SBC', 'SC', 'LKO', 'LJN',
  'CDG', 'JAT', 'PNBE', 'RNC', 'BBS', 'TVC', 'JP', 'UDZ', 'KGP', 'ASN',
  'ET', 'JHS', 'MTJ', 'GWL', 'AGC', 'NZM', 'ANVT', 'CSMT', 'LTT', 'DR',
  'PNE', 'CBE', 'MDU', 'TJ', 'ED', 'SA', 'MS', 'TPJ', 'KJM',
]);

export const TrainScheduleModal: React.FC<TrainScheduleModalProps> = ({
  trainNo,
  trainName,
  boardingCode,
  alightingCode,
  initialView = 'LIST',
  onClose,
}) => {
  const [schedule, setSchedule] = useState<TrainScheduleResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchFilter, setSearchFilter] = useState('');
  const [activeView, setActiveView] = useState<'LIST' | 'MAP' | 'LIVE'>(initialView);

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);
    setError(null);

    getTrainSchedule(trainNo)
      .then((data) => {
        if (isMounted) {
          setSchedule(data);
          setIsLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err.message || 'Failed to load train schedule');
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [trainNo]);

  const stops = schedule?.stops || [];
  const filteredStops = stops.filter((s) => {
    if (!searchFilter.trim()) return true;
    const q = searchFilter.toLowerCase();
    return s.code.toLowerCase().includes(q) || s.name.toLowerCase().includes(q);
  });

  const totalDistance = stops.length > 0 ? parseFloat(stops[stops.length - 1].distance_km) : 0;
  const maxDay = stops.reduce((m, s) => Math.max(m, s.day), 1);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-zinc-950/60 backdrop-blur-xs">
      <div
        className="rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden animate-slide-up border"
        style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--warm-border)' }}
      >
        {/* Header */}
        <div
          className="px-5 py-4 flex items-center justify-between"
          style={{ borderBottom: '1px solid var(--warm-border)', backgroundColor: 'color-mix(in srgb, var(--surface-bg) 50%, transparent)' }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="font-mono font-bold text-sm px-2 py-0.5 rounded shrink-0"
                style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
              >
                #{trainNo}
              </span>
              <h2 className="text-base font-bold truncate" style={{ color: 'var(--ink)' }}>
                {schedule?.train_name || trainName}
              </h2>
            </div>
            {schedule && (
              <p className="text-xs font-mono mt-1" style={{ color: 'var(--muted)' }}>
                {schedule.source} → {schedule.destination} &bull; {schedule.total_duration}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border transition shrink-0"
            style={{ borderColor: 'var(--warm-border)', color: 'var(--muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Ratings & Amenities Bar */}
        {schedule && (
          <div
            className="px-5 py-3 flex flex-wrap items-center gap-3"
            style={{ borderBottom: '1px solid var(--warm-border)' }}
          >
            {/* Pantry */}
            <div
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold"
              style={{
                backgroundColor: schedule.has_pantry
                  ? 'color-mix(in srgb, var(--success) 10%, transparent)'
                  : 'color-mix(in srgb, var(--muted) 8%, transparent)',
                color: schedule.has_pantry ? 'var(--success)' : 'var(--muted)',
              }}
            >
              <UtensilsCrossed className="w-3 h-3" />
              {schedule.has_pantry ? 'Pantry Car' : 'No Pantry'}
            </div>

            {schedule.punctuality_rating != null && schedule.punctuality_rating > 0 && (
              <div
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg"
                style={{ backgroundColor: 'color-mix(in srgb, var(--accent) 8%, transparent)' }}
              >
                <Gauge className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                <StarRating value={schedule.punctuality_rating} label="Punctuality" />
              </div>
            )}

            {schedule.food_rating != null && schedule.food_rating > 0 && (
              <div
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg"
                style={{ backgroundColor: 'color-mix(in srgb, var(--accent) 8%, transparent)' }}
              >
                <UtensilsCrossed className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                <StarRating value={schedule.food_rating} label="Food" />
              </div>
            )}

            {schedule.cleanliness_rating != null && schedule.cleanliness_rating > 0 && (
              <div
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg"
                style={{ backgroundColor: 'color-mix(in srgb, var(--accent) 8%, transparent)' }}
              >
                <Sparkles className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                <StarRating value={schedule.cleanliness_rating} label="Cleanliness" />
              </div>
            )}
          </div>
        )}

        {/* Route Summary Stats */}
        {schedule && stops.length > 0 && (
          <div
            className="px-5 py-2 flex flex-wrap items-center gap-4 text-[11px] font-mono"
            style={{ borderBottom: '1px solid var(--warm-border)', color: 'var(--muted)' }}
          >
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3 h-3" /> {stops.length} stops
            </span>
            {totalDistance > 0 && (
              <span className="inline-flex items-center gap-1">
                <Gauge className="w-3 h-3" /> {totalDistance} km
              </span>
            )}
            {maxDay > 1 && (
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="w-3 h-3" /> {maxDay}-day journey
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3" /> {schedule.total_duration}
            </span>
            {totalDistance > 0 && schedule.total_duration && (() => {
              const m = schedule.total_duration.match(/(\d+)h\s*(\d+)/);
              if (!m) return null;
              const totalMins = parseInt(m[1]) * 60 + parseInt(m[2]);
              if (totalMins <= 0) return null;
              const avgSpeed = Math.round((totalDistance / totalMins) * 60);
              return (
                <span className="inline-flex items-center gap-1">
                  <Zap className="w-3 h-3" /> ~{avgSpeed} km/h avg
                </span>
              );
            })()}
          </div>
        )}

        {/* View Tabs */}
        <div
          className="px-5 pt-2.5 flex items-center gap-1.5"
          style={{ borderBottom: '1px solid var(--warm-border)' }}
        >
          {([
            { id: 'LIST' as const, label: 'Schedule', icon: <List className="w-3.5 h-3.5" /> },
            { id: 'LIVE' as const, label: 'Live Status', icon: <Radio className="w-3.5 h-3.5" /> },
            { id: 'MAP' as const, label: 'Route Map', icon: <MapIcon className="w-3.5 h-3.5" /> },
          ]).map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveView(tab.id)}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-mono font-bold border-b-2 transition"
              style={activeView === tab.id
                ? { color: 'var(--accent)', borderColor: 'var(--accent)' }
                : { color: 'var(--muted)', borderColor: 'transparent' }}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        {/* Filter Input (Schedule view only) */}
        {activeView === 'LIST' && (
          <div className="px-5 py-2.5" style={{ borderBottom: '1px solid var(--warm-border)' }}>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--muted)' }} />
              <input
                type="text"
                placeholder="Search station stops or codes..."
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 rounded-lg text-xs font-mono focus:outline-none"
                style={{
                  border: '1px solid var(--warm-border)',
                  color: 'var(--ink)',
                  backgroundColor: 'var(--surface-bg)',
                }}
              />
            </div>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeView === 'LIVE' ? (
            <LiveStatusView trainNo={trainNo} />
          ) : activeView === 'MAP' ? (
            isLoading ? (
              <div className="py-12 flex flex-col items-center justify-center space-y-3">
                <div className="w-6 h-6 border-2 border-t-transparent rounded-full animate-spin" style={{ borderColor: 'var(--accent)', borderTopColor: 'transparent' }} />
              </div>
            ) : (
              <Suspense fallback={<div className="h-64 rounded-xl animate-pulse" style={{ backgroundColor: 'var(--warm-border)' }} />}>
                <StationMapView stops={schedule?.stops || []} boardingCode={boardingCode} alightingCode={alightingCode} />
              </Suspense>
            )
          ) : isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center space-y-3">
              <div className="w-6 h-6 border-2 border-t-transparent rounded-full animate-spin" style={{ borderColor: 'var(--accent)', borderTopColor: 'transparent' }} />
              <p className="text-xs font-mono" style={{ color: 'var(--muted)' }}>Loading route schedule and platform data...</p>
            </div>
          ) : error ? (
            <div className="py-12 text-center text-xs font-mono space-y-2" style={{ color: 'var(--muted)' }}>
              <p>{error}</p>
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1 rounded text-xs text-white"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                Close
              </button>
            </div>
          ) : (
            <div className="space-y-0 relative before:absolute before:left-3.5 before:top-3 before:bottom-3 before:w-0.5" style={{ ['--tw-before-bg' as string]: 'var(--warm-border)' }}>
              <style>{`.sched-timeline::before { background: var(--warm-border); }`}</style>
              <div className="space-y-0 relative sched-timeline" style={{ paddingLeft: 0 }}>
                {/* Use a pseudo-element via inline wrapper */}
              </div>
              {filteredStops.map((stop, idx) => {
                const isBoarding = stop.code === boardingCode;
                const isAlighting = stop.code === alightingCode;
                const isHighlighted = isBoarding || isAlighting;
                const isOrigin = idx === 0 && !searchFilter;
                const isTerminus = idx === filteredStops.length - 1 && !searchFilter;
                const isJunction = KNOWN_JUNCTIONS.has(stop.code);

                const prevStop = idx > 0 ? filteredStops[idx - 1] : null;
                const segSpeed = prevStop ? computeSegmentSpeed(prevStop, stop) : null;

                return (
                  <div key={`${stop.code}-${idx}`}>
                    {/* Speed indicator between stops */}
                    {segSpeed !== null && idx > 0 && (
                      <div className="pl-8 py-0.5 flex items-center gap-1.5">
                        <Zap className="w-2.5 h-2.5" style={{ color: segSpeed > 80 ? 'var(--success)' : segSpeed > 50 ? 'var(--accent)' : 'var(--muted)' }} />
                        <span
                          className="text-[9px] font-mono"
                          style={{ color: segSpeed > 80 ? 'var(--success)' : segSpeed > 50 ? 'var(--accent)' : 'var(--muted)' }}
                        >
                          ~{segSpeed} km/h
                        </span>
                      </div>
                    )}

                    <div
                      className={`relative flex items-start gap-4 py-3 pl-8 rounded-lg transition-colors ${
                        isHighlighted ? '' : ''
                      }`}
                      style={{
                        backgroundColor: isHighlighted
                          ? 'color-mix(in srgb, var(--accent) 6%, transparent)'
                          : undefined,
                      }}
                    >
                      {/* Timeline Node */}
                      <div
                        className="absolute left-2.5 top-4 rounded-full -translate-x-1/2 transition-all"
                        style={{
                          width: isHighlighted || isOrigin || isTerminus || isJunction ? '12px' : '8px',
                          height: isHighlighted || isOrigin || isTerminus || isJunction ? '12px' : '8px',
                          backgroundColor: isHighlighted || isOrigin || isTerminus ? 'var(--accent)' : isJunction ? 'var(--signal)' : 'var(--muted)',
                          boxShadow: isHighlighted ? '0 0 0 4px color-mix(in srgb, var(--accent) 20%, transparent)' : undefined,
                        }}
                      />

                      {/* Stop Info */}
                      <div className="flex-1 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold text-sm" style={{ color: 'var(--ink)' }}>
                              {stop.name}
                            </span>
                            <span
                              className="font-mono text-[11px] px-1.5 py-0.5 rounded"
                              style={{ backgroundColor: 'color-mix(in srgb, var(--muted) 12%, transparent)', color: 'var(--muted)' }}
                            >
                              {stop.code}
                            </span>
                            {isJunction && !isBoarding && !isAlighting && (
                              <span
                                className="font-mono text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full"
                                style={{ backgroundColor: 'color-mix(in srgb, var(--signal) 12%, transparent)', color: 'var(--signal)' }}
                              >
                                Jn
                              </span>
                            )}
                            {isBoarding && (
                              <span
                                className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full text-white"
                                style={{ backgroundColor: 'var(--accent)' }}
                              >
                                BOARDING
                              </span>
                            )}
                            {isAlighting && (
                              <span
                                className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full text-white"
                                style={{ backgroundColor: 'var(--success)' }}
                              >
                                DESTINATION
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono mt-0.5" style={{ color: 'var(--muted)' }}>
                            {stop.distance_km} km &bull; Day {stop.day}
                            {isOrigin && ' &bull; Origin'}
                            {isTerminus && ' &bull; Terminus'}
                          </div>
                        </div>

                        {/* Timings & Platform */}
                        <div className="flex items-center gap-3 sm:text-right font-mono self-start sm:self-auto">
                          <div>
                            <div className="font-bold" style={{ color: 'var(--ink)' }}>
                              {stop.arrival && stop.arrival !== '--:--' ? stop.arrival : 'Origin'} →{' '}
                              {stop.departure && stop.departure !== '--:--' ? stop.departure : 'Terminus'}
                            </div>
                            {stop.halt && (
                              <div className="text-[10px] flex items-center sm:justify-end gap-1" style={{ color: 'var(--muted)' }}>
                                <Clock className="w-2.5 h-2.5" /> {stop.halt}
                              </div>
                            )}
                          </div>

                          {stop.platform && (
                            <span
                              className="font-mono text-xs font-bold px-2 py-1 rounded"
                              style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                            >
                              PF {stop.platform}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-5 py-3 flex justify-end"
          style={{ borderTop: '1px solid var(--warm-border)', backgroundColor: 'color-mix(in srgb, var(--surface-bg) 50%, transparent)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg font-mono text-xs font-bold transition text-white"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            Close Schedule
          </button>
        </div>
      </div>
    </div>
  );
};
