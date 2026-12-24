import { useEffect, useMemo, useSyncExternalStore } from 'react'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/manrope/wght.css'
import 'maplibre-gl/dist/maplibre-gl.css'
import './design.css'
import { useTheme } from '../context/ThemeContext'
import { App } from './MapApp'
import { setTwelveHours } from './core/time'
import { loadRailmap, loadingState, watchLoading } from './data'
import { HostContext, type Host } from './host'
import { MapLoading } from './MapLoading'

/** The live train map: TrainRadar's map and screens, joined to Safarnama's back button, theme and tools. */
export default function LiveMapView(props: Omit<Host, 'dark'>) {
  const { isDark, use12Hour } = useTheme()
  const { phase, percent, failed } = useSyncExternalStore(watchLoading, loadingState)
  useEffect(() => void loadRailmap(), [])
  setTwelveHours(use12Hour)
  const host = useMemo(() => ({ ...props, dark: isDark }), [props, isDark])
  if (!phase) return <MapLoading failed={failed} onRetry={() => void loadRailmap()} />
  return (
    <HostContext.Provider value={host}>
      <App phase={phase} percent={percent} />
    </HostContext.Provider>
  )
}
