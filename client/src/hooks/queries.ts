import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'

// One place for every query key, so the hooks and the invalidation after a mutation always agree.
export const keys = {
  contracts: ['contracts'] as const,
  contract: (id: number) => ['contract', id] as const,
  contractLoads: (id: number) => ['loads', 'contract', id] as const,
  openLoads: (q: string) => ['loads', 'open', q] as const,
  load: (id: number) => ['load', id] as const,
  drivers: ['drivers'] as const,
  dashboard: ['dashboard'] as const,
  cities: ['cities'] as const,
}

/** While a truck is on the road, also poll every few seconds. The live connection is the main path; this is the safety net. */
const POLL_MS = 5000

export const useContracts = () => useQuery({ queryKey: keys.contracts, queryFn: api.contracts.list })

export const useContract = (id: number) =>
  useQuery({ queryKey: keys.contract(id), queryFn: () => api.contracts.get(id), enabled: Number.isFinite(id) })

export const useContractLoads = (contractId: number) =>
  useQuery({
    queryKey: keys.contractLoads(contractId),
    queryFn: () => api.loads.forContract(contractId),
    enabled: Number.isFinite(contractId),
    refetchInterval: (query) => (query.state.data?.some((l) => l.status === 'InTransit') ? POLL_MS : false),
  })

export const useOpenLoads = (q: string, enabled = true) =>
  useQuery({
    queryKey: keys.openLoads(q),
    queryFn: () => api.loads.open(q),
    enabled,
    placeholderData: keepPreviousData,
  })

export const useLoad = (id: number) =>
  useQuery({
    queryKey: keys.load(id),
    queryFn: () => api.loads.get(id),
    enabled: Number.isFinite(id),
    refetchInterval: (query) => (query.state.data?.load.status === 'InTransit' ? POLL_MS : false),
  })

export const useDrivers = (enabled = true) =>
  useQuery({ queryKey: keys.drivers, queryFn: api.drivers.list, enabled })

export const useDashboard = () =>
  useQuery({
    queryKey: keys.dashboard,
    queryFn: api.dashboard,
    refetchInterval: (query) => (query.state.data?.inTransit.length ? POLL_MS : false),
  })

/** The built-in list of cities loads can run between. It never changes, so it is cached for the whole session. */
export const useCities = () =>
  useQuery({ queryKey: keys.cities, queryFn: api.cities, staleTime: Infinity })
