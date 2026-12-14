import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { HubConnection, HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../context/AuthContext'

export type RealtimeStatus = 'off' | 'connecting' | 'connected' | 'reconnecting'

interface ChangeEvent {
  kind: 'load' | 'contract' | 'membership'
  contractId: number | null
  loadId: number | null
}

const RealtimeContext = createContext<{ status: RealtimeStatus }>({ status: 'off' })

const RETRY_MS = 5000

/**
 * Keeps one live connection (SignalR, which runs on WebSockets) open while someone is signed in.
 * The server only says "something changed"; this provider then tells TanStack Query to refetch, so the
 * data always comes through the normal REST API and its permission checks.
 * The connection is closed when the user logs out or the app unmounts.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<RealtimeStatus>('off')
  const userId = user?.id ?? null

  useEffect(() => {
    if (!userId) {
      setStatus('off')
      return
    }

    let stopped = false
    let refetchTimer: number | undefined
    let retryTimer: number | undefined
    let connection: HubConnection | undefined

    // Many events can arrive together (a trip ending, a bid, a status change). Refetch once for the burst.
    const refetchSoon = () => {
      window.clearTimeout(refetchTimer)
      refetchTimer = window.setTimeout(() => {
        queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
      }, 150)
    }

    const connect = () => {
      const current = new HubConnectionBuilder()
        .withUrl('/hubs/freight')
        .withAutomaticReconnect([0, 2000, 5000, 10000, 20000])
        .configureLogging(LogLevel.Warning)
        .build()
      connection = current

      const retryLater = () => {
        if (stopped) return
        setStatus('reconnecting')
        retryTimer = window.setTimeout(connect, RETRY_MS)
      }

      current.on('changed', (event: ChangeEvent) => {
        // Added to a contract: ask the server to refresh which contracts this connection listens to.
        if (event.kind === 'membership' && current.state === HubConnectionState.Connected) {
          void current.invoke('RefreshGroups').then(refetchSoon, refetchSoon)
          return
        }
        refetchSoon()
      })
      current.onreconnecting(() => !stopped && setStatus('reconnecting'))
      current.onreconnected(() => {
        if (stopped) return
        setStatus('connected')
        refetchSoon() // catch up on anything missed while the connection was down
      })
      current.onclose(retryLater) // automatic reconnect gave up: start over with a fresh connection

      setStatus('connecting')
      current
        .start()
        .then(() => {
          if (stopped) return
          setStatus('connected')
          refetchSoon() // anything that changed before the connection opened
        })
        .catch(retryLater) // the first attempt is not covered by automatic reconnect
    }

    // Start on the next tick so React's dev-mode double mount doesn't open and instantly drop a connection.
    const startTimer = window.setTimeout(connect, 0)

    return () => {
      stopped = true
      window.clearTimeout(startTimer)
      window.clearTimeout(refetchTimer)
      window.clearTimeout(retryTimer)
      void connection?.stop()
    }
  }, [userId, queryClient])

  const value = useMemo(() => ({ status }), [status])
  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>
}

export function useRealtime() {
  return useContext(RealtimeContext)
}
