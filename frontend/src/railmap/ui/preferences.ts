import { useState, useLayoutEffect, useEffect } from 'react'
import type { MapSettings } from '../palette'
import { useHost } from '../host'

export function useStored<T>(key: string, initial: T, syncTabs = false) {
  const [v, set] = useState<T>(() => {
    try {
      const value = JSON.parse(localStorage.getItem('safarnama:map:' + key) || 'null')
      return (key === 'map' ? { ...initial, ...value } : (value ?? initial)) as T
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('safarnama:map:' + key, JSON.stringify(v))
    } catch {}
  }, [key, v])
  useEffect(() => {
    if (!syncTabs) return
    const receive = (e: StorageEvent) => {
      if (e.key !== 'safarnama:map:' + key || e.newValue === null) return
      try {
        // Skip intermediate writes when another tab changes the selection twice.
        if (localStorage.getItem(e.key) === e.newValue) set(JSON.parse(e.newValue))
      } catch {}
    }
    window.addEventListener('storage', receive)
    return () => window.removeEventListener('storage', receive)
  }, [key, syncTabs])
  return [v, set] as const
}
function readSize() {
  const safeTop =
    parseFloat(getComputedStyle(document.querySelector('.radar') ?? document.documentElement).getPropertyValue('--safe-top')) || 0
  return { width: window.innerWidth, height: window.innerHeight, safeTop }
}
const isPhone = (w: number, h: number) => w <= 720 && h > w * 0.86
const defaultMap: MapSettings = {
  mode: 'system',
  rail: true,
  stations: true,
  relief: true,
  labels: true,
  buildings: true,
  satellite: false,
}

export function useAppearance() {
  const [size, resize] = useState(readSize)
  const small = isPhone(size.width, size.height)
  const [settings, setSettings] = useStored('map', defaultMap)
  // 'system' follows Safarnama's own light or dark mode.
  const { dark: siteDark } = useHost()
  const mapDark = settings.mode === 'dark' || (settings.mode === 'system' && siteDark)
  const [lighting, setLighting] = useState<'day' | 'night' | 'sunset'>()
  const dark = lighting ? lighting === 'night' : mapDark
  useLayoutEffect(() => {
    const bar = document.querySelector('meta[name=theme-color]')
    const before = bar?.getAttribute('content')
    bar?.setAttribute('content', dark ? '#162537' : '#eef5fa')
    return () => {
      if (before) bar?.setAttribute('content', before)
    }
  }, [dark])
  useEffect(() => {
    const update = () => resize(readSize())
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return { size, small, settings, setSettings, mapDark, lighting, setLighting, dark }
}
