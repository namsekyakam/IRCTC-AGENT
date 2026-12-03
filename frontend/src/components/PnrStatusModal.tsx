import React, { useState } from 'react';
import { X, Search, AlertCircle, CheckCircle2 } from 'lucide-react';
import { getPnrStatus } from '../services/api';
import type { PnrStatusResponse } from '../types';

interface PnrStatusModalProps {
  onClose: () => void;
}

export const PnrStatusModal: React.FC<PnrStatusModalProps> = ({ onClose }) => {
  const [pnr, setPnr] = useState('');
  const [result, setResult] = useState<PnrStatusResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = async () => {
    if (pnr.trim().length !== 10) {
      setError('Enter a valid 10-digit PNR number');
      return;
    }
    setError(null);
    setIsLoading(true);
    setResult(null);
    try {
      const res = await getPnrStatus(pnr.trim());
      setResult(res);
    } catch (e: any) {
      setError(e.message || 'Could not find this PNR');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-zinc-950/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden animate-slide-up">
        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between bg-zinc-50/50 dark:bg-zinc-900/50">
          <h2 className="text-base font-bold text-zinc-950 dark:text-white">Check PNR Status</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:border-zinc-900 dark:hover:border-zinc-200 text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex gap-2">
            <input
              type="text"
              inputMode="numeric"
              maxLength={10}
              value={pnr}
              onChange={e => setPnr(e.target.value.replace(/\D/g, ''))}
              onKeyDown={e => e.key === 'Enter' && handleSearch()}
              placeholder="Enter 10-digit PNR"
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white font-mono text-sm focus:outline-none focus:ring-2"
              style={{ ['--tw-ring-color' as any]: 'var(--accent)' }}
            />
            <button
              type="button"
              onClick={handleSearch}
              disabled={isLoading}
              className="px-4 py-2.5 rounded-xl text-white font-bold text-sm flex items-center gap-1.5 disabled:opacity-60"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Search className="w-4 h-4" />
              {isLoading ? '...' : 'Check'}
            </button>
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {result && (
            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold">
                <CheckCircle2 className="w-4 h-4" />
                {result.train_no} — {result.train_name}
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs font-mono">
                <div>
                  <span className="text-zinc-400 block">Route</span>
                  <span className="font-bold text-zinc-800 dark:text-zinc-200">{result.from_station} → {result.to_station}</span>
                </div>
                <div>
                  <span className="text-zinc-400 block">Date of Journey</span>
                  <span className="font-bold text-zinc-800 dark:text-zinc-200">{result.doj || '--'}</span>
                </div>
                <div>
                  <span className="text-zinc-400 block">Class / Boarding</span>
                  <span className="font-bold text-zinc-800 dark:text-zinc-200">{result.travel_class || '--'} • {result.boarding_point || '--'}</span>
                </div>
                <div>
                  <span className="text-zinc-400 block">Platform</span>
                  <span className="font-bold text-zinc-800 dark:text-zinc-200">{result.platform || '--'}</span>
                </div>
              </div>
              <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                <span className="text-[10px] font-mono uppercase text-zinc-400 block mb-1">Passenger Status</span>
                <span className="font-mono font-bold text-zinc-900 dark:text-white">{result.passenger_status || 'Not available'}</span>
              </div>
              <div className="text-xs font-mono text-zinc-500">
                Chart: {result.chart_prepared ? 'Prepared' : 'Not yet prepared'}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
