import React, { useEffect, useRef, useState } from 'react';
import { Train, X, Loader2 } from 'lucide-react';
import { searchTrains } from '../services/api';
import type { TrainSearchResult } from '../services/api';

interface TrainInputProps {
  label?: string;
  value: TrainSearchResult | null;
  onChange: (train: TrainSearchResult | null) => void;
  placeholder?: string;
}

export const TrainInput: React.FC<TrainInputProps> = ({
  label = 'Search Train (Number or Name)',
  value,
  onChange,
  placeholder = 'e.g. 12951 or Rajdhani',
}) => {
  const [query, setQuery] = useState(value ? `${value.train_number} - ${value.train_name}` : '');
  const [suggestions, setSuggestions] = useState<TrainSearchResult[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(value ? `${value.train_number} - ${value.train_name}` : '');
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!query || query.trim().length < 2 || (value && query === `${value.train_number} - ${value.train_name}`)) {
      setSuggestions([]);
      return;
    }
    setIsLoading(true);
    const timer = setTimeout(() => {
      searchTrains(query)
        .then(res => {
          setSuggestions(res);
          setIsOpen(true);
        })
        .finally(() => setIsLoading(false));
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  return (
    <div ref={wrapperRef} className="relative">
      {label && (
        <label className="text-xs font-mono font-bold uppercase text-zinc-500 flex items-center gap-1.5 mb-1.5">
          <Train className="w-3.5 h-3.5" />
          {label}
        </label>
      )}
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={e => {
            setQuery(e.target.value);
            if (value) onChange(null);
          }}
          onFocus={() => suggestions.length > 0 && setIsOpen(true)}
          placeholder={placeholder}
          className="w-full px-3.5 py-2.5 pr-9 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white font-mono text-sm focus:outline-none focus:ring-2"
          style={{ ['--tw-ring-color' as any]: 'var(--accent)' }}
        />
        {isLoading && <Loader2 className="w-4 h-4 animate-spin text-zinc-400 absolute right-3 top-3" />}
        {!isLoading && query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSuggestions([]);
              onChange(null);
            }}
            className="absolute right-2.5 top-2.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {isOpen && suggestions.length > 0 && (
        <div className="absolute z-30 mt-1.5 w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl shadow-lg max-h-64 overflow-y-auto">
          {suggestions.map(t => (
            <button
              key={t.train_number}
              type="button"
              onClick={() => {
                onChange(t);
                setQuery(`${t.train_number} - ${t.train_name}`);
                setIsOpen(false);
              }}
              className="w-full text-left px-3.5 py-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-2.5 border-b border-zinc-100 dark:border-zinc-800 last:border-0 transition"
            >
              <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 shrink-0">
                {t.train_number}
              </span>
              <span className="text-sm text-zinc-800 dark:text-zinc-200 truncate">{t.train_name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
