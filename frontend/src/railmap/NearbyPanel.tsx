import React, { useMemo, useState } from 'react';
import { nearestStations, passages, spottingScore } from './core/explore.ts';
import { name } from './core/catalog.ts';
import type { Point } from './core/catalog.ts';
import type { Fixes } from './core/motion.ts';
import { MIN, relative } from './core/time.ts';
import { Chips, momentMinutes, Note, PanelHead, Row, TrainBadge } from './parts';
import type { Clock } from './parts';

interface Props {
  at: Point;
  km: number;
  now: number;
  clock: Clock;
  fixes: Fixes;
  onKm: (km: number) => void;
  onTrain: (num: string, day: number) => void;
  onStation: (code: string) => void;
  onClose: () => void;
}

const WHEN = [
  ['best', 'Best match'],
  ['past', 'Just passed'],
  ['next', 'Coming up'],
] as const;
const KMS = [
  [1, '1 km'],
  [3, '3 km'],
  [10, '10 km'],
] as const;

/** "What just passed me?": every train that runs close to a spot, around now. */
export const NearbyPanel: React.FC<Props> = ({ at, km, now, clock, fixes, onKm, onTrain, onStation, onClose }) => {
  const [when, setWhen] = useState<(typeof WHEN)[number][0]>('best');
  const slot = Math.floor(now / (15 * 1000));
  const all = useMemo(
    () => passages(at, km, slot * 15 * 1000, fixes, 60, 120),
    [at, km, slot, fixes],
  );
  const list = useMemo(() => {
    if (when === 'past') return all.filter((v) => v.until < now).reverse();
    if (when === 'next') return all.filter((v) => v.at > now);
    return [...all].sort((a, b) => spottingScore(a, now) - spottingScore(b, now));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, when]);
  const closest = useMemo(() => nearestStations(at, 3), [at]);
  return (
    <div className="space-y-4">
      <PanelHead title="Trains near this spot" sub="Tap the map to look somewhere else." onClose={onClose} />
      <Chips label="How far" options={KMS} value={km as 1 | 3 | 10} onChange={onKm} />
      <Chips label="When" options={WHEN} value={when} onChange={setWhen} />
      {list.length === 0 ? (
        <Note>No trains {when === 'past' ? 'passed here in the last hour' : when === 'next' ? 'are due here in the next 2 hours' : 'pass here around now'}. Try a wider area, or a spot nearer a railway line.</Note>
      ) : (
        <ul className="-mx-2.5">
          {list.slice(0, 12).map((v) => (
            <li key={v.id}>
              <Row
                onClick={() => onTrain(v.t.num, v.day)}
                left={<TrainBadge train={v.t} />}
                title={v.t.name}
                sub={`To ${v.t.to} · ${(v.distance ?? 0) < 0.1 ? 'right here' : `${v.distance!.toFixed(1)} km away`}`}
                right={
                  <span className="shrink-0 text-right text-[12.5px] tabular-nums">
                    <span className="block font-semibold">{relative((v.at - now) / MIN)}</span>
                    <span className="block text-[var(--rw-muted)]">about {clock(momentMinutes(v.at))}</span>
                  </span>
                }
              />
            </li>
          ))}
        </ul>
      )}
      <section>
        <h2 className="text-[15px] font-semibold">Closest stations</h2>
        <ul className="mt-1 -mx-2.5">
          {closest.map((s) => (
            <li key={s.code}>
              <Row onClick={() => onStation(s.code)} title={name(s.code)} sub={`${s.code} · ${s.distance.toFixed(1)} km away`} />
            </li>
          ))}
        </ul>
      </section>
      <Note>Passing times are estimates, so a late train can change the order. Your location stays on this device.</Note>
    </div>
  );
};
