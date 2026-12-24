import { createContext, useContext } from 'react'
import type { MapPick } from '../utils/navigation'

/** What the rest of Safarnama gives the map, and what the map can ask of it. */
export type Host = {
  /** What the page's address asks for, and the key of its step in the browser's history. */
  pick: MapPick
  stepKey: string
  /** Going back from here stays on Safarnama. */
  hasPrevious: boolean
  onStep: (pick: MapPick, how: 'push' | 'replace') => { key: string; pushed: boolean }
  /** The map's own dialog is a step too, so back closes it. */
  dialogOpen: boolean
  onDialog: (open: boolean) => void
  /** Another Safarnama window is open on top of the map. */
  covered: boolean
  dark: boolean
  onHome: () => void
  onLiveStatus: (trainNo: string, trainName: string) => void
  onSearchFrom: (code: string, stationName: string) => void
  onFindSeats: (trainNo: string, from: string, to: string, date: string) => void
}
export const HostContext = createContext<Host | null>(null)
export const useHost = () => useContext(HostContext)!
/** Where links and QR codes on shared cards lead. */
export const siteAddress = () => window.location.host
