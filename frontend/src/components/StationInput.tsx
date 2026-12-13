import React, { useState, useEffect, useRef } from 'react';
import { Search, Building2, X } from 'lucide-react';
import { prettyStation } from './results/resultUtils';
import type { StationItem } from '../types';
import { searchStations } from '../services/api';
import { haptic } from '../utils/haptics';

interface StationInputProps {
  label: string;
  value: StationItem | null;
  onChange: (station: StationItem | null) => void;
  placeholder?: string;
  size?: 'md' | 'lg';
  /** 'cell' = big travel-site style field: small label, large city name, station line under it. */
  variant?: 'field' | 'cell';
}

export const StationInput: React.FC<StationInputProps> = ({
  label,
  value,
  onChange,
  placeholder = 'Search by station code, name, or city...',
  size = 'lg',
  variant = 'field',
}) => {
  const isCell = variant === 'cell';
  const isAllStations = (stn: StationItem) => /all stations/i.test(stn.name);
  // Cells show the station's own name (so "DLI" reads "Old Delhi", not the city "New Delhi");
  // grouped "X - All Stations" entries show the city.
  const display = (stn: StationItem) =>
    isCell ? (isAllStations(stn) ? stn.city || prettyStation(stn.name) : prettyStation(stn.name) || stn.city) : `${stn.name} (${stn.code})`;
  const [query, setQuery] = useState(value ? display(value) : '');
  const inputRef = useRef<HTMLInputElement>(null);
  const [suggestions, setSuggestions] = useState<StationItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (value) {
      setQuery(display(value));
    } else {
      setQuery('');
    }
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

  const fetchStations = async (text: string) => {
    if (!text || text.trim().length < 1) {
      setSuggestions([]);
      return;
    }
    setIsLoading(true);
    try {
      const data = await searchStations(text);
      setSuggestions(data || []);
      setIsOpen(true);
    } catch (err) {
      console.error('Failed to search stations:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setQuery(val);
    if (!val) {
      onChange(null);
      setSuggestions([]);
      setIsOpen(false);
      return;
    }
    fetchStations(val);
  };

  const handleClear = () => {
    setQuery('');
    onChange(null);
    setSuggestions([]);
    setIsOpen(false);
  };

  const handleSelect = (stn: StationItem) => {
    haptic('select');
    onChange(stn);
    setQuery(display(stn));
    setIsOpen(false);
  };

  const isLg = size === 'lg';

  if (isCell) {
    return (
      <div className="relative w-full h-full" ref={wrapperRef}>
        <div className="h-full px-4 sm:px-5 py-3.5 cursor-text rounded-2xl hover:bg-[var(--rw-primary-soft)] focus-within:bg-[var(--rw-primary-soft)] transition-colors" onClick={() => inputRef.current?.focus()}>
          <span className="block text-[13px] text-[var(--rw-muted)]">{label}</span>
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={query}
              aria-label={label}
              onChange={handleInputChange}
              onFocus={(e) => {
                e.target.select();
                if (suggestions.length > 0) setIsOpen(true);
              }}
              placeholder={placeholder}
              className="rw-cell-input w-full min-w-0 bg-transparent text-[24px] sm:text-[28px] font-extrabold leading-tight tracking-tight text-[var(--rw-text)] placeholder:text-[var(--rw-muted)] placeholder:font-semibold placeholder:text-[20px] focus:outline-none"
            />
            {isLoading && <span className="w-4 h-4 shrink-0 border-2 border-[var(--rw-primary)] border-t-transparent rounded-full animate-spin" aria-hidden="true" />}
            {query && !isLoading && (
              <button type="button" onClick={handleClear} aria-label={`Clear ${label}`} className="shrink-0 p-1 rounded-full text-[var(--rw-muted)] hover:bg-[var(--rw-chip)]">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <span className="block text-[13px] text-[var(--rw-muted)] truncate">
            {value ? (isAllStations(value) ? `${value.code} · all stations in ${value.city || prettyStation(value.name)}` : `${value.code}${value.city ? ` · ${value.city}` : ''}`) : 'City, station name or code'}
          </span>
        </div>
      {isOpen && suggestions.length > 0 && (
        <div
          role="listbox"
          className={`m-pop absolute z-50 left-0 ${isCell ? 'w-[min(420px,calc(100vw-2rem))] top-full mt-2' : 'right-0 mt-1.5'} rounded-2xl border border-[var(--rw-border)] bg-[var(--rw-card)] shadow-[0_18px_40px_rgba(15,23,42,0.18)] max-h-72 overflow-y-auto p-1.5`}
        >
          {suggestions.map((stn) => (
            <button
              key={stn.code}
              type="button"
              role="option"
              aria-selected={value?.code === stn.code}
              onClick={() => handleSelect(stn)}
              className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-[var(--rw-primary-soft)] transition flex items-center gap-3 group"
            >
              <span className="w-12 shrink-0 text-center py-1 rounded-lg bg-[var(--rw-chip)] group-hover:bg-[var(--rw-primary)] group-hover:text-white text-[var(--rw-text)] text-[12px] font-bold transition-colors">
                {stn.code}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-[14px] font-semibold text-[var(--rw-text)] truncate">
                  {stn.name}
                  {stn.is_junction && <span className="text-[10px] font-bold px-1 rounded bg-[var(--rw-chip)] text-[var(--rw-muted)]">JN</span>}
                </span>
                <span className="block text-[12px] text-[var(--rw-muted)] truncate">
                  {stn.city ? `${stn.city}, ` : ''}
                  {stn.state}
                </span>
              </span>
              {stn.name.includes('All Stations') && (
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--rw-muted)] shrink-0">
                  <Building2 className="w-3 h-3" aria-hidden="true" /> All stations
                </span>
              )}
            </button>
          ))}
        </div>
      )}
      </div>
    );
  }

  return (
    <div className="relative w-full" ref={wrapperRef}>
      <div className={`flex items-center justify-between ${isLg ? 'mb-2' : 'mb-1.5'}`}>
        <label
          className={`font-semibold text-[var(--rw-muted)] uppercase tracking-wider ${
            isLg ? 'text-xs' : 'text-[11px]'
          }`}
        >
          {label}
        </label>
        {value && (
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[var(--rw-chip)] text-[var(--rw-muted)]">
            {value.code}
          </span>
        )}
      </div>

      <div className="relative">
        <div
          className={`absolute inset-y-0 left-0 flex items-center pointer-events-none text-[var(--rw-muted)] ${
            isLg ? 'pl-4' : 'pl-3.5'
          }`}
        >
          <Search className={isLg ? 'w-4.5 h-4.5' : 'w-4 h-4'} />
        </div>

        <input
          type="text"
          value={query}
          onChange={handleInputChange}
          onFocus={() => {
            if (suggestions.length > 0) setIsOpen(true);
            else if (query) fetchStations(query);
          }}
          placeholder={placeholder}
          className={`w-full bg-[var(--rw-card)] border border-[var(--rw-border)] font-semibold text-[var(--rw-text)] placeholder:text-[var(--rw-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--rw-primary)] focus:border-[var(--rw-primary)] transition-all ${
            isLg
              ? 'pl-11 pr-10 py-3.5 rounded-xl text-base'
              : 'pl-10 pr-9 py-2.5 rounded-lg text-sm'
          }`}
        />

        {query && (
          <button
            type="button"
            onClick={handleClear}
            className={`absolute inset-y-0 right-0 flex items-center text-[var(--rw-muted)] hover:text-[var(--rw-text)] transition ${
              isLg ? 'pr-3.5' : 'pr-3'
            }`}
          >
            <X className={isLg ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
          </button>
        )}

        {isLoading && (
          <div className={`absolute inset-y-0 flex items-center ${isLg ? 'right-9 pr-1' : 'right-8 pr-1'}`}>
            <div className="w-4 h-4 border-2 border-[var(--rw-primary)] border-t-transparent rounded-full animate-spin" />
          </div>
        )}
      </div>

      {isOpen && suggestions.length > 0 && (
        <div
          role="listbox"
          className={`m-pop absolute z-50 left-0 ${isCell ? 'w-[min(420px,calc(100vw-2rem))] top-full mt-2' : 'right-0 mt-1.5'} rounded-2xl border border-[var(--rw-border)] bg-[var(--rw-card)] shadow-[0_18px_40px_rgba(15,23,42,0.18)] max-h-72 overflow-y-auto p-1.5`}
        >
          {suggestions.map((stn) => (
            <button
              key={stn.code}
              type="button"
              role="option"
              aria-selected={value?.code === stn.code}
              onClick={() => handleSelect(stn)}
              className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-[var(--rw-primary-soft)] transition flex items-center gap-3 group"
            >
              <span className="w-12 shrink-0 text-center py-1 rounded-lg bg-[var(--rw-chip)] group-hover:bg-[var(--rw-primary)] group-hover:text-white text-[var(--rw-text)] text-[12px] font-bold transition-colors">
                {stn.code}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-[14px] font-semibold text-[var(--rw-text)] truncate">
                  {stn.name}
                  {stn.is_junction && <span className="text-[10px] font-bold px-1 rounded bg-[var(--rw-chip)] text-[var(--rw-muted)]">JN</span>}
                </span>
                <span className="block text-[12px] text-[var(--rw-muted)] truncate">
                  {stn.city ? `${stn.city}, ` : ''}
                  {stn.state}
                </span>
              </span>
              {stn.name.includes('All Stations') && (
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--rw-muted)] shrink-0">
                  <Building2 className="w-3 h-3" aria-hidden="true" /> All stations
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
