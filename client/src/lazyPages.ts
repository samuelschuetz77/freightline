import { lazy } from 'react'

// The signed-in pages are loaded on demand, so the first visit (the login page) downloads less code.
const loaders = {
  OverviewPage: () => import('./pages/OverviewPage').then((m) => ({ default: m.OverviewPage })),
  ContractPage: () => import('./pages/ContractPage').then((m) => ({ default: m.ContractPage })),
  LoadBoardPage: () => import('./pages/LoadBoardPage').then((m) => ({ default: m.LoadBoardPage })),
  FleetPage: () => import('./pages/FleetPage').then((m) => ({ default: m.FleetPage })),
}

export const OverviewPage = lazy(loaders.OverviewPage)
export const ContractPage = lazy(loaders.ContractPage)
export const LoadBoardPage = lazy(loaders.LoadBoardPage)
export const FleetPage = lazy(loaders.FleetPage)

/**
 * Downloads every page's code (and the map) in the background once someone is signed in. After this, moving
 * between pages never needs the network for code, so a dropped connection shows the normal "Retry" error for
 * data instead of failing to load the page itself.
 */
export function preloadPages() {
  for (const load of Object.values(loaders)) void load().catch(() => undefined)
  void import('./components/map/FreightMap').catch(() => undefined)
}
