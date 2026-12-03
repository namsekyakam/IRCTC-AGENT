import React from 'react';
import { ExternalLink, MapPin, Radio, LayoutGrid, Bell, Share2, ChevronDown, AlertTriangle } from 'lucide-react';
import type { RouteItinerary, TrainLeg } from '../../types';
import { useTheme } from '../../context/ThemeContext';
import { formatDisplayTime } from '../../utils/time';
import {
  CLASS_NAMES,
  SEAT_KIND_WORD,
  classBookingLink,
  classifySeat,
  dayDiff,
  dayOffsetLabel,
  formatDayMonth,
  legArr,
  legDep,
  stationText,
  weekday,
  toIso,
} from './resultUtils';
import type { SeatKind } from './resultUtils';

export interface ResultCardHandlers {
  onOpenSchedule: (trainNo: string, trainName: string, boarding: string, alighting: string, view?: 'LIST' | 'MAP' | 'LIVE') => void;
  onOpenCoachLayout: (trainNo: string, trainName: string) => void;
  onOpenFareBreakdown: (fare: number, travelClass: string, trainNo: string, trainName: string) => void;
  onOpenWatchdog: (trainNo: string, trainName: string, fromStn: string, toStn: string, travelClass: string) => void;
  onOpenExportShare: (itinerary: RouteItinerary) => void;
}

interface ResultCardProps extends ResultCardHandlers {
  itinerary: RouteItinerary;
  searchedClass: string;
  quota: string;
  compared: boolean;
  compareDisabled: boolean;
  onToggleCompare: () => void;
  expanded: boolean;
  onToggleDetails: () => void;
}

const KIND_STYLE: Record<SeatKind, string> = {
  available: 'bg-[var(--rw-green-soft)] text-[var(--rw-green)] border-transparent',
  rac: 'bg-[var(--rw-amber-soft)] text-[var(--rw-amber)] border-transparent',
  waitlist: 'bg-[var(--rw-chip)] text-[var(--rw-text)] border-[var(--rw-border)]',
  closed: 'bg-[var(--rw-red-soft)] text-[var(--rw-red)] border-transparent',
  unknown: 'bg-[var(--rw-chip)] text-[var(--rw-muted)] border-[var(--rw-border)]',
};

const SeatChip: React.FC<{ cls: string; status: string; highlight?: boolean }> = ({ cls, status, highlight }) => {
  const kind = classifySeat(status);
  return (
    <span
      className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-full border text-[12px] whitespace-nowrap ${KIND_STYLE[kind]} ${
        highlight ? 'ring-2 ring-[var(--rw-primary)] ring-offset-1 ring-offset-[var(--rw-card)]' : ''
      }`}
      title={`${CLASS_NAMES[cls] || cls}: ${status || 'Not available'}${highlight ? ' (your selected class)' : ''}`}
    >
      <span className="font-semibold">{cls}</span>
      <span aria-hidden="true">·</span>
      <span>{status || 'Not available'}</span>
      {highlight && <span className="sr-only">(your selected class)</span>}
    </span>
  );
};

const Timeline: React.FC<{ duration: string; caption?: string; compact?: boolean }> = ({ duration, caption, compact }) => (
  <div className={`flex flex-col items-center justify-center ${compact ? 'min-w-[64px]' : 'min-w-[80px]'} flex-1 px-2`}>
    <span className={`${compact ? 'text-[12px]' : 'text-[14px]'} whitespace-nowrap font-semibold text-[var(--rw-text)] mb-1.5`}>{duration || 'Not available'}</span>
    <div className="w-full flex items-center" aria-hidden="true">
      <span className="w-2.5 h-2.5 rounded-full bg-[var(--rw-primary)] shrink-0" />
      <span className="flex-1 h-[2px] bg-[var(--rw-line)]" />
      <span className="w-2.5 h-2.5 rounded-full bg-[var(--rw-primary)] shrink-0" />
    </div>
    {caption && <span className="text-[12px] text-[var(--rw-muted)] mt-1.5 text-center">{caption}</span>}
  </div>
);

const Eyebrow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="block text-[11px] font-medium uppercase tracking-wide text-[var(--rw-muted)] mb-1">{children}</span>
);

export const ResultCard: React.FC<ResultCardProps> = ({
  itinerary: it,
  searchedClass,
  quota,
  compared,
  compareDisabled,
  onToggleCompare,
  expanded,
  onToggleDetails,
  onOpenSchedule,
  onOpenCoachLayout,
  onOpenFareBreakdown,
  onOpenWatchdog,
  onOpenExportShare,
}) => {
  const { use12Hour } = useTheme();
  const fmt = (t: string) => (t ? formatDisplayTime(t, use12Hour) : 'Not available');

  const leg1 = it.legs[0];
  const lastLeg = it.legs[it.legs.length - 1];
  if (!leg1 || !lastLeg) return null;

  const isTransfer = it.type === '1_TRANSFER';
  const isSplit = it.type === 'SAME_TRAIN_SPLIT';
  const isPointBeyond = it.type === 'POINT_BEYOND';
  const twoLeg = it.legs.length > 1;
  const leg2 = twoLeg ? it.legs[1] : null;

  const startDate = leg1.dep_date;
  const offsetFromStart = (d?: string) => dayOffsetLabel(dayDiff(startDate, d));

  const todayIso = toIso(new Date());
  const isDeparted = (leg: TrainLeg) => {
    if (leg.dep_date !== todayIso) return false;
    const [h, m] = legDep(leg).split(':').map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return false;
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes() > h * 60 + m;
  };
  const anyDeparted = it.legs.some(isDeparted);

  const hasFare = it.best_fare > 0;
  const fareLabel = hasFare ? `₹${it.best_fare.toLocaleString('en-IN')}` : null;

  const label = isTransfer
    ? { text: '1 CHANGE', cls: 'bg-[var(--rw-amber-soft)] text-[var(--rw-amber)]' }
    : isSplit
    ? { text: 'SAME TRAIN · 2 TICKETS', cls: 'bg-[var(--rw-primary-soft)] text-[var(--rw-primary)]' }
    : { text: 'DIRECT', cls: 'bg-[var(--rw-green-soft)] text-[var(--rw-green)]' };

  const hubName = leg1.to_name || it.hub;
  const title = isTransfer ? `Two-train journey via ${hubName}` : `${leg1.train_name} · ${leg1.train_no}`;

  let subtitle: string;
  if (isTransfer) {
    subtitle = `Two separate trains · ${leg1.train_no} then ${leg2?.train_no ?? ''} · Check both legs before booking`;
  } else if (isSplit) {
    subtitle = `One train, booked as two tickets split at ${stationText(it.split_station || leg1.to, leg1.to_name)} · You may need to change seats there`;
  } else if (isPointBeyond) {
    subtitle = `Direct train · Ticket booked from ${it.booking_origin || leg1.from}, boarding at ${it.boarding_station || it.origin}`;
  } else {
    subtitle = `Direct train${leg1.category?.label ? ` · ${leg1.category.label}` : ''} · No change`;
  }

  const classChips = (leg: TrainLeg, limit?: number) => {
    const entries = Object.entries(leg.seats || {});
    if (entries.length === 0) {
      return <span className="text-[13px] text-[var(--rw-muted)]">Availability not available</span>;
    }
    // Put the searched class first so it is easy to find.
    entries.sort(([a], [b]) => (a === searchedClass ? -1 : b === searchedClass ? 1 : 0));
    const shown = limit ? entries.slice(0, limit) : entries;
    const missingSearched = searchedClass !== 'ALL' && !(searchedClass in (leg.seats || {}));
    return (
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap gap-1.5">
          {shown.map(([cls, status]) => (
            <SeatChip key={cls} cls={cls} status={status} highlight={cls === searchedClass} />
          ))}
          {limit && entries.length > limit && (
            <span className="inline-flex items-center h-7 px-2 text-[12px] text-[var(--rw-muted)]">+{entries.length - limit} more in Details</span>
          )}
        </div>
        {missingSearched && (
          <span className="text-[12px] text-[var(--rw-muted)]">
            {CLASS_NAMES[searchedClass] || searchedClass} ({searchedClass}) not returned for this train
          </span>
        )}
      </div>
    );
  };

  const timeBlock = ({
    time,
    code,
    name,
    offset,
    align = 'left',
    small,
  }: { time: string; code: string; name?: string | null; offset?: string | null; align?: 'left' | 'right'; small?: boolean }) => (
    <div className={align === 'right' ? 'text-right' : ''}>
      <span className={`block font-semibold tabular-nums whitespace-nowrap text-[var(--rw-text)] leading-tight ${small ? 'text-[20px]' : 'text-[22px] sm:text-[26px]'}`}>
        {fmt(time)}
        {offset && !small && <span className="block sm:inline sm:ml-1.5 sm:align-middle text-[12px] font-medium text-[var(--rw-amber)]">{offset}</span>}
      </span>
      {offset && small && <span className="block text-[12px] font-medium text-[var(--rw-amber)]">{offset}</span>}
      <span className="block text-[12px] text-[var(--rw-muted)] mt-0.5 truncate max-w-[180px]" title={stationText(code, name)}>
        {stationText(code, name)}
      </span>
    </div>
  );

  const detailsId = `details-${it.id}`;

  const DetailsButton = (
    <button
      type="button"
      onClick={onToggleDetails}
      aria-expanded={expanded}
      aria-controls={detailsId}
      className="rw-btn-secondary h-10 px-5 inline-flex items-center justify-center gap-1.5 rounded-xl text-[14px] font-semibold"
    >
      {expanded ? 'Hide details' : 'Details'}
      <ChevronDown className={`w-4 h-4 transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
    </button>
  );

  // ---------- Leg summary for a two-leg card ----------
  const legSummary = ({ leg, n }: { leg: TrainLeg; n: number }) => (
    <div className="min-w-0">
      <div className="flex items-baseline gap-2 mb-1.5">
        <Eyebrow>Leg {n}</Eyebrow>
        <span className="text-[12px] text-[var(--rw-muted)] truncate">
          {leg.train_no} {leg.train_name}
        </span>
      </div>
      <div className="flex items-center gap-1">
        {timeBlock({ time: legDep(leg), code: leg.from, name: leg.from_name, offset: offsetFromStart(leg.dep_date), small: true })}
        <Timeline duration={leg.duration} compact />
        {timeBlock({ time: legArr(leg), code: leg.to, name: leg.to_name, offset: offsetFromStart(leg.arr_date), align: "right", small: true })}
      </div>
      <div className="mt-2.5">{classChips(leg, searchedClass !== 'ALL' ? 1 : 3)}</div>
    </div>
  );

  const stationChange = !!it.inter_station_transfer && leg2 && leg1.to !== leg2.from;

  const Interchange = leg2 && (
    <div className="rounded-xl border border-[var(--rw-amber-border)] bg-[var(--rw-amber-soft)] p-3.5 text-[var(--rw-text)]">
      <span className="inline-block text-[11px] font-semibold uppercase tracking-wide text-[var(--rw-amber)] mb-1.5">
        {isSplit ? 'Ticket split here' : 'Change here'}
      </span>
      <p className="text-[14px] font-semibold">
        {stationText(leg1.to, leg1.to_name)}
        {it.layover_str && !isSplit ? ` · ${it.layover_str} layover` : ''}
      </p>
      {isSplit ? (
        <p className="text-[12px] text-[var(--rw-muted)] mt-1">Stay on the same train. Your seat or coach may change here.</p>
      ) : stationChange ? (
        <p className="text-[12px] text-[var(--rw-amber)] mt-1 flex gap-1">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Station change: arrive at {stationText(leg1.to, leg1.to_name)}, depart from {stationText(leg2.from, leg2.from_name)}
            {it.hub_distance_km ? ` (about ${it.hub_distance_km} km` : ''}
            {it.hub_distance_km && it.recommended_cab_mins ? `, roughly ${it.recommended_cab_mins} min by cab)` : it.hub_distance_km ? ')' : ''}
          </span>
        </p>
      ) : (
        <p className="text-[12px] text-[var(--rw-muted)] mt-1">Same station, no station change{it.layover_risk ? ` · ${it.layover_risk}` : ''}</p>
      )}
    </div>
  );

  // ---------- Details (inline expansion) ----------
  const legDetails = ({ leg, n }: { leg: TrainLeg; n?: number }) => {
    const entries = Object.entries(leg.seats || {});
    const fareOnly = Object.entries(leg.fares || {}).filter(([c]) => !(c in (leg.seats || {})));
    const departed = isDeparted(leg);
    return (
      <div className="rounded-xl border border-[var(--rw-border)] bg-[var(--rw-card)] p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
          <h4 className="text-[15px] font-semibold text-[var(--rw-text)]">
            {n ? `Leg ${n} · ` : ''}
            {leg.train_name} · {leg.train_no}
            {leg.category?.label && <span className="ml-2 text-[12px] font-normal text-[var(--rw-muted)]">{leg.category.label}</span>}
          </h4>
          <span className="text-[13px] text-[var(--rw-muted)]">Duration {leg.duration || 'Not available'}</span>
        </div>
        {departed && (
          <p className="mb-3 text-[13px] font-medium text-[var(--rw-red)]">This train has already departed today.</p>
        )}
        <dl className="grid sm:grid-cols-2 gap-3 text-[13px] mb-4">
          <div>
            <dt className="text-[var(--rw-muted)]">Departs</dt>
            <dd className="text-[var(--rw-text)] font-medium">
              {fmt(legDep(leg))} · {leg.dep_date ? `${weekday(leg.dep_date)}, ${formatDayMonth(leg.dep_date)}` : 'Date not available'} ·{' '}
              {stationText(leg.from, leg.from_name)}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--rw-muted)]">Arrives</dt>
            <dd className="text-[var(--rw-text)] font-medium">
              {fmt(legArr(leg))} · {leg.arr_date ? `${weekday(leg.arr_date)}, ${formatDayMonth(leg.arr_date)}` : 'Date not available'} ·{' '}
              {stationText(leg.to, leg.to_name)}
            </dd>
          </div>
        </dl>

        <div className="relative overflow-x-auto -mx-1 px-1">
          <table className="w-full text-[13px] min-w-[420px]">
            <caption className="sr-only">Class availability for {leg.train_no}</caption>
            <thead>
              <tr className="text-left text-[var(--rw-muted)]">
                <th scope="col" className="font-medium py-1.5">Class</th>
                <th scope="col" className="font-medium py-1.5">Availability</th>
                <th scope="col" className="font-medium py-1.5">Fare</th>
                <th scope="col" className="font-medium py-1.5 text-right">Book</th>
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 && fareOnly.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-2 text-[var(--rw-muted)]">Class availability not available for this train.</td>
                </tr>
              )}
              {[...entries, ...fareOnly.map(([c]) => [c, ''] as [string, string])].map(([cls, status]) => {
                const kind = classifySeat(status);
                const fare = leg.fares?.[cls];
                return (
                  <tr key={cls} className="border-t border-[var(--rw-border)]">
                    <td className="py-2 text-[var(--rw-text)]">
                      {CLASS_NAMES[cls] || cls} ({cls})
                      {cls === searchedClass && <span className="ml-1.5 text-[11px] text-[var(--rw-primary)] font-semibold">Your class</span>}
                    </td>
                    <td className="py-2">
                      <span className={`inline-flex items-center h-6 px-2 rounded-full border text-[12px] ${KIND_STYLE[kind]}`}>
                        {status ? `${SEAT_KIND_WORD[kind]} · ${status}` : 'Not available'}
                      </span>
                    </td>
                    <td className="py-2 text-[var(--rw-text)] tabular-nums">
                      {fare && fare > 0 ? (
                        <button
                          type="button"
                          onClick={() => onOpenFareBreakdown(fare, cls, leg.train_no, leg.train_name)}
                          className="underline decoration-dotted underline-offset-2 hover:text-[var(--rw-primary)]"
                          title="See fare breakdown"
                        >
                          ₹{fare.toLocaleString('en-IN')}
                        </button>
                      ) : (
                        <span className="text-[var(--rw-muted)]">Not available</span>
                      )}
                    </td>
                    <td className="py-2 text-right">
                      {leg.dep_date ? (
                        <a
                          href={classBookingLink(leg.train_no, leg.dep_date, leg.from, leg.to, cls, quota)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--rw-primary)] font-medium hover:underline"
                        >
                          Open on IRCTC
                          <span className="sr-only"> for {leg.train_no} in {cls} (opens in a new tab)</span>
                        </a>
                      ) : (
                        <span className="text-[var(--rw-muted)]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap gap-2 mt-4">
          <button type="button" className="rw-btn-ghost" onClick={() => onOpenSchedule(leg.train_no, leg.train_name, leg.from, leg.to, 'LIST')}>
            <MapPin className="w-4 h-4" aria-hidden="true" /> Schedule and stops
          </button>
          <button type="button" className="rw-btn-ghost" onClick={() => onOpenSchedule(leg.train_no, leg.train_name, leg.from, leg.to, 'LIVE')}>
            <Radio className="w-4 h-4" aria-hidden="true" /> Live running status
          </button>
          <button type="button" className="rw-btn-ghost" onClick={() => onOpenCoachLayout(leg.train_no, leg.train_name)}>
            <LayoutGrid className="w-4 h-4" aria-hidden="true" /> Coach layout
          </button>
          <button
            type="button"
            className="rw-btn-ghost"
            onClick={() =>
              onOpenWatchdog(leg.train_no, leg.train_name, leg.from, leg.to, searchedClass !== 'ALL' ? searchedClass : it.best_fare_class || Object.keys(leg.seats || {})[0] || '3A')
            }
          >
            <Bell className="w-4 h-4" aria-hidden="true" /> Seat alert
          </button>
        </div>
      </div>
    );
  };

  return (
    <article
      className={`relative itinerary-card rounded-[18px] border bg-[var(--rw-card)] shadow-[0_1px_2px_rgba(27,41,66,0.04)] ${
        compared ? 'border-[var(--rw-primary)]' : 'border-[var(--rw-border)]'
      }`}
      aria-label={`${label.text.toLowerCase()} option: ${title}`}
    >
      {/* Card header */}
      <div className="flex items-start gap-3 sm:gap-4 px-4 sm:px-6 pt-4 sm:pt-5 pb-3.5 border-b border-[var(--rw-border)]">
        <span className={`shrink-0 mt-0.5 inline-flex items-center h-6 px-3 rounded-full text-[11px] font-bold tracking-wide ${label.cls}`}>
          {label.text}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[17px] sm:text-[18px] font-semibold text-[var(--rw-text)] leading-snug">
            {title}
            {anyDeparted && (
              <span className="ml-2 align-middle text-[11px] font-semibold uppercase text-[var(--rw-red)]">Departed</span>
            )}
          </h3>
          <p className="text-[13px] text-[var(--rw-muted)] mt-0.5">{subtitle}</p>
        </div>
        <label
          className={`shrink-0 flex items-center gap-2 text-[13px] text-[var(--rw-muted)] select-none ${
            compareDisabled && !compared ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
          }`}
          title={compareDisabled && !compared ? 'You can compare up to 4 options' : 'Add to comparison'}
        >
          <input
            type="checkbox"
            checked={compared}
            disabled={compareDisabled && !compared}
            onChange={onToggleCompare}
            className="w-4 h-4 rounded border-[var(--rw-border)] accent-[var(--rw-primary)]"
          />
          <span className="hidden sm:inline">Compare</span>
          <span className="sr-only sm:hidden">Compare</span>
        </label>
      </div>

      {/* Main journey row */}
      {!twoLeg ? (
        <div className="px-4 sm:px-6 py-4 sm:py-5 grid grid-cols-1 [&>*]:min-w-0 gap-5 lg:gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_auto] lg:items-center">
          <div>
            <div className="flex items-end justify-between gap-1 mb-1">
              <Eyebrow>Departure</Eyebrow>
              <Eyebrow>Arrival</Eyebrow>
            </div>
            <div className="flex items-center gap-1">
              {timeBlock({ time: legDep(leg1), code: leg1.from, name: leg1.from_name })}
              <Timeline duration={leg1.duration || it.total_duration_str} caption={isPointBeyond ? 'Book from earlier station' : 'No change'} />
              {timeBlock({ time: legArr(leg1), code: leg1.to, name: leg1.to_name, offset: offsetFromStart(leg1.arr_date), align: "right" })}
            </div>
          </div>
          <div className="lg:border-l lg:border-[var(--rw-border)] lg:pl-6">
            <Eyebrow>Class availability</Eyebrow>
            {classChips(leg1, 4)}
          </div>
          <div className="flex sm:items-end justify-between lg:flex-col lg:items-end gap-3 lg:border-l lg:border-[var(--rw-border)] lg:pl-6">
            <div className="lg:text-right">
              <Eyebrow>{hasFare ? 'From' : 'Fare'}</Eyebrow>
              {fareLabel ? (
                <span className="text-[20px] font-semibold text-[var(--rw-text)] tabular-nums">
                  {fareLabel}
                  {it.best_fare_class && <span className="ml-1 text-[12px] font-normal text-[var(--rw-muted)]">{it.best_fare_class}</span>}
                </span>
              ) : (
                <span className="text-[14px] text-[var(--rw-muted)]">Not available</span>
              )}
            </div>
            <div className="shrink-0">{DetailsButton}</div>
          </div>
        </div>
      ) : (
        <div className="px-4 sm:px-6 py-4 sm:py-5 grid grid-cols-1 [&>*]:min-w-0 gap-4 lg:gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,1fr)_auto] lg:items-start">
          {legSummary({ leg: leg1, n: 1 })}
          {Interchange}
          {leg2 && legSummary({ leg: leg2, n: 2 })}
          <div className="flex sm:items-end justify-between lg:flex-col lg:items-end gap-3 lg:border-l lg:border-[var(--rw-border)] lg:pl-5 pt-1">
            <div className="lg:text-right">
              <Eyebrow>Total journey</Eyebrow>
              <span className="block text-[20px] font-semibold text-[var(--rw-text)]">{it.total_duration_str || 'Not available'}</span>
              {dayDiff(leg1.dep_date, lastLeg.arr_date) > 0 && (
                <span className="block text-[12px] text-[var(--rw-muted)]">
                  Arrives {weekday(lastLeg.arr_date!)}, {formatDayMonth(lastLeg.arr_date!)}
                </span>
              )}
              <span className="block text-[12px] text-[var(--rw-amber)] mt-0.5">2 tickets needed</span>
              {fareLabel && (
                <span className="block text-[13px] text-[var(--rw-text)] mt-1">
                  Fare from <strong className="tabular-nums">{fareLabel}</strong>
                </span>
              )}
            </div>
            <div className="shrink-0">{DetailsButton}</div>
          </div>
        </div>
      )}

      {/* Inline details */}
      {expanded && (
        <div id={detailsId} className="border-t border-[var(--rw-border)] bg-[var(--rw-bg)] rounded-b-[18px] px-4 sm:px-6 py-4 sm:py-5 space-y-3">
          {isTransfer && (
            <div className="rounded-xl border border-[var(--rw-amber-border)] bg-[var(--rw-amber-soft)] p-3.5 text-[13px] text-[var(--rw-text)] flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--rw-amber)]" aria-hidden="true" />
              <p>
                These are two separate trains and need two separate tickets. The connection is not guaranteed: if the first train runs late,
                Indian Railways does not hold the second train. Check the layover and live running status before you book.
              </p>
            </div>
          )}
          {isSplit && (
            <div className="rounded-xl border border-[var(--rw-border)] bg-[var(--rw-card)] p-3.5 text-[13px] text-[var(--rw-text)]">
              Book two tickets on train {leg1.train_no}: {stationText(leg1.from, leg1.from_name)} to {stationText(leg1.to, leg1.to_name)}, then{' '}
              {stationText(lastLeg.from, lastLeg.from_name)} to {stationText(lastLeg.to, lastLeg.to_name)}. You stay on the same train, but your seat or coach may
              be different on each ticket. Check availability on IRCTC before booking.
            </div>
          )}
          {isPointBeyond && (
            <div className="rounded-xl border border-[var(--rw-border)] bg-[var(--rw-card)] p-3.5 text-[13px] text-[var(--rw-text)]">
              This ticket is booked from {it.booking_origin || leg1.from}. On IRCTC, set your boarding station to {it.boarding_station || it.origin}. Check the
              current availability on IRCTC before booking.
            </div>
          )}

          {it.legs.map((leg, i) => (
            <React.Fragment key={`${leg.train_no}-${i}`}>
              {legDetails({ leg: leg, n: twoLeg ? i + 1 : undefined })}
              {i === 0 && twoLeg && Interchange}
            </React.Fragment>
          ))}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-[12px] text-[var(--rw-muted)]">
              Availability shown is not a booking. Confirm seats and fares on IRCTC.
            </p>
            <div className="flex gap-2">
              <button type="button" className="rw-btn-ghost" onClick={() => onOpenExportShare(it)}>
                <Share2 className="w-4 h-4" aria-hidden="true" /> Share
              </button>
              {it.irctc_link && (
                <a href={it.irctc_link} target="_blank" rel="noopener noreferrer" className="rw-btn-primary">
                  Continue on IRCTC <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </article>
  );
};
