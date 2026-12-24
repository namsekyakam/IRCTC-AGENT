import { Loader2 } from 'lucide-react'

/** Shown until the map's own code and first trains are here. Kept small: it is part of the main site. */
export function MapLoading({ failed, onRetry }: { failed?: boolean; onRetry?: () => void }) {
  return (
    <div className="flex-1 grid place-items-center bg-[#d9ebf7] dark:bg-[#0b2437] text-slate-700 dark:text-slate-200 px-6 text-center" role="status">
      {failed ? (
        <div>
          <p className="font-semibold">The live map did not load.</p>
          <p className="text-sm mt-1">Check your internet connection, then try again.</p>
          <button type="button" onClick={onRetry} className="mt-4 px-5 py-2.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold text-sm">
            Try again
          </button>
        </div>
      ) : (
        <p className="flex items-center gap-2 font-semibold text-sm">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Opening the live map
        </p>
      )}
    </div>
  )
}
