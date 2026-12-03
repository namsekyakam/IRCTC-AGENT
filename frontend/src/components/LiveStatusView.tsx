import React, { useEffect, useState } from 'react';
import { CircleCheck, CircleDashed, AlertCircle } from 'lucide-react';
import { getLiveTrainStatus } from '../services/api';
import type { LiveTrainStatusResponse } from '../types';

interface LiveStatusViewProps {
  trainNo: string;
}

export const LiveStatusView: React.FC<LiveStatusViewProps> = ({ trainNo }) => {
  const [status, setStatus] = useState<LiveTrainStatusResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    setIsLoading(true);
    setError(null);
    getLiveTrainStatus(trainNo)
      .then(data => mounted && setStatus(data))
      .catch(err => mounted && setError(err.message || 'Failed to load live status'))
      .finally(() => mounted && setIsLoading(false));
    return () => {
      mounted = false;
    };
  }, [trainNo]);

  if (isLoading) {
    return (
      <div className="py-12 flex flex-col items-center justify-center space-y-3">
        <div className="w-6 h-6 border-2 border-zinc-950 dark:border-white border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400">Fetching live running status...</p>
      </div>
    );
  }

  if (error || !status) {
    return (
      <div className="py-12 text-center text-xs font-mono text-zinc-500 dark:text-zinc-400 flex flex-col items-center gap-2">
        <AlertCircle className="w-5 h-5 text-zinc-400" />
        {error || 'Live status unavailable for this train right now.'}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800">
        <div className="flex items-center gap-2 font-bold text-blue-900 dark:text-blue-200">
          {status.terminated ? (
            <CircleCheck className="w-4 h-4" />
          ) : status.departed ? (
            <CircleDashed className="w-4 h-4 animate-pulse" />
          ) : (
            <CircleDashed className="w-4 h-4" />
          )}
          {status.terminated
            ? `Journey Completed at ${status.current_station_name}`
            : status.departed
            ? `Currently at / near ${status.current_station_name} (${status.current_station_code})`
            : 'Not yet departed'}
        </div>
        {status.last_updated && (
          <p className="text-[11px] font-mono text-blue-700/80 dark:text-blue-300/70 mt-1">{status.last_updated}</p>
        )}
      </div>

      <div className="space-y-0 relative before:absolute before:left-3.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-zinc-200 dark:before:bg-zinc-800">
        {status.stops.map((s, idx) => (
          <div key={`${s.code}-${idx}`} className="relative flex items-start gap-4 py-2.5 pl-8">
            <div
              className={`absolute left-2.5 top-3.5 w-2.5 h-2.5 rounded-full -translate-x-1/2 ${
                s.has_departed ? 'bg-emerald-500' : s.has_arrived ? 'bg-amber-500' : 'bg-zinc-300 dark:bg-zinc-700'
              }`}
            />
            <div className="flex-1 flex items-center justify-between text-xs">
              <div>
                <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">{s.name}</span>{' '}
                <span className="font-mono text-[11px] text-zinc-400">({s.code})</span>
                {s.platform && <span className="ml-2 text-[10px] font-mono text-zinc-500">PF {s.platform}</span>}
              </div>
              <div className="font-mono text-right">
                <div className="text-zinc-800 dark:text-zinc-200">
                  {s.actual_departure || s.actual_arrival || s.scheduled_departure || s.scheduled_arrival || '--:--'}
                </div>
                {s.delay_minutes > 0 && (
                  <div className="text-[10px] text-red-500 font-bold">+{s.delay_minutes}m late</div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
