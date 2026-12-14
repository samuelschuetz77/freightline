import { useMutation, useQueryClient, type Query, type QueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import type { ContractInput, DocumentType, DriverInput, LoadInput, LoadStatus } from '../lib/types'

/**
 * After any change, refetch everything that is on screen. It runs on success AND on failure: when the server
 * says "this load is no longer open", the stale list on screen is exactly what needs refreshing.
 */
function refreshData(queryClient: QueryClient, skip?: (query: Query) => boolean) {
  return queryClient.invalidateQueries({
    predicate: (q) => q.queryKey[0] !== 'me' && q.queryKey[0] !== 'cities' && !skip?.(q),
  })
}

function useRefreshingMutation<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>) {
  const queryClient = useQueryClient()
  return useMutation({ mutationFn: fn, onSettled: () => refreshData(queryClient) })
}

// ---- contracts ---------------------------------------------------------------------------------
export const useCreateContract = () => useRefreshingMutation((input: ContractInput) => api.contracts.create(input))

export const useUpdateContract = () =>
  useRefreshingMutation(({ id, input }: { id: number; input: ContractInput }) => api.contracts.update(id, input))

export const useDeleteContract = () => useRefreshingMutation((id: number) => api.contracts.remove(id))

export const useAddMember = () =>
  useRefreshingMutation(({ contractId, email }: { contractId: number; email: string }) =>
    api.contracts.addMember(contractId, email),
  )

// ---- loads ------------------------------------------------------------------------------------
export const useCreateLoad = () =>
  useRefreshingMutation(({ contractId, input }: { contractId: number; input: LoadInput }) =>
    api.loads.create(contractId, input),
  )

export const useUpdateLoad = () =>
  useRefreshingMutation(({ id, input }: { id: number; input: LoadInput }) => api.loads.update(id, input))

export function useDeleteLoad() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api.loads.remove(id),
    // Don't refetch the load that was just deleted: it no longer exists, and the page is about to leave it.
    onSettled: (_data, _error, id) => refreshData(queryClient, (q) => q.queryKey[0] === 'load' && q.queryKey[1] === id),
  })
}

export const useMoveLoad = () =>
  useRefreshingMutation(({ id, to }: { id: number; to: LoadStatus }) => api.loads.move(id, to))

export const usePlaceBid = () =>
  useRefreshingMutation(({ loadId, amount, note }: { loadId: number; amount: number; note: string }) =>
    api.loads.placeBid(loadId, amount, note),
  )

export const useAcceptBid = () =>
  useRefreshingMutation(({ loadId, bidId }: { loadId: number; bidId: number }) => api.loads.acceptBid(loadId, bidId))

export const useAssignDriver = () =>
  useRefreshingMutation(({ loadId, driverId }: { loadId: number; driverId: number }) =>
    api.loads.assignDriver(loadId, driverId),
  )

export const useStartTrip = () =>
  useRefreshingMutation(({ loadId, estimatedMinutes }: { loadId: number; estimatedMinutes?: number }) =>
    api.loads.startTrip(loadId, estimatedMinutes),
  )

// ---- documents --------------------------------------------------------------------------------
export const useUploadDocument = () =>
  useRefreshingMutation(({ loadId, type, file }: { loadId: number; type: DocumentType; file: File }) =>
    api.documents.upload(loadId, type, file),
  )

export const useDeleteDocument = () => useRefreshingMutation((id: number) => api.documents.remove(id))

// ---- drivers ----------------------------------------------------------------------------------
export const useCreateDriver = () => useRefreshingMutation((input: DriverInput) => api.drivers.create(input))

export const useUpdateDriver = () =>
  useRefreshingMutation(({ id, input }: { id: number; input: DriverInput }) => api.drivers.update(id, input))

export const useDeleteDriver = () => useRefreshingMutation((id: number) => api.drivers.remove(id))
