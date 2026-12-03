import React, { useState } from 'react';
import { X, Radio } from 'lucide-react';
import { TrainInput } from './TrainInput';
import type { TrainSearchResult } from '../services/api';

interface TrackTrainModalProps {
  onClose: () => void;
  onTrack: (trainNo: string, trainName: string) => void;
}

export const TrackTrainModal: React.FC<TrackTrainModalProps> = ({ onClose, onTrack }) => {
  const [train, setTrain] = useState<TrainSearchResult | null>(null);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-zinc-950/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden animate-slide-up">
        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between bg-zinc-50/50 dark:bg-zinc-900/50">
          <h2 className="text-base font-bold text-zinc-950 dark:text-white flex items-center gap-2">
            <Radio className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            Track Your Train
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:border-zinc-900 dark:hover:border-zinc-200 text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <TrainInput label="Train Number or Name" value={train} onChange={setTrain} />
          <button
            type="button"
            disabled={!train}
            onClick={() => train && onTrack(train.train_number, train.train_name)}
            className="w-full py-2.5 rounded-xl text-white font-bold text-sm disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            Show Live Status
          </button>
        </div>
      </div>
    </div>
  );
};
