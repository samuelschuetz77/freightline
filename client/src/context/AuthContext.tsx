import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { api, setUnauthorizedHandler } from '../lib/api'
import type { SignupInput, User } from '../lib/types'

interface AuthState {
  /** The signed-in user, or null when signed out. */
  user: User | null
  /** True only for the very first check on page load. */
  loading: boolean
  login: (email: string, password: string) => Promise<User>
  signup: (input: SignupInput) => Promise<User>
  logout: () => Promise<void>
  /**
   * True after someone chose Log out (as opposed to their session expiring). The next person to sign in should
   * start at the overview, not on the page the last person was looking at.
   */
  leftOnPurpose: () => boolean
}

const AuthContext = createContext<AuthState | null>(null)

export const ME_KEY = ['me'] as const

/**
 * Forget every cached query except "who am I". Calling queryClient.clear() instead would also delete the `me`
 * query that this provider is watching, and the next setQueryData would never reach it.
 */
function forgetCachedData(queryClient: QueryClient) {
  queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== ME_KEY[0] })
}

/**
 * The signed-in user, shared with the whole app through Context. The session itself is the server's login
 * cookie: on every page load this asks the server "who am I?", so a refresh keeps you signed in.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const loggedOut = useRef(false)
  const leftOnPurpose = useCallback(() => loggedOut.current, [])

  const { data, isPending } = useQuery({
    queryKey: ME_KEY,
    queryFn: api.auth.me,
    staleTime: Infinity,
    retry: false,
  })

  // Any 401 from the API means the session ended. Forget the user and the route guard sends them to /login.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      queryClient.setQueryData(ME_KEY, null)
    })
    return () => setUnauthorizedHandler(null)
  }, [queryClient])

  const login = useCallback(
    async (email: string, password: string) => {
      const user = await api.auth.login(email, password)
      loggedOut.current = false
      forgetCachedData(queryClient) // never show the previous account's cached data
      queryClient.setQueryData(ME_KEY, user)
      return user
    },
    [queryClient],
  )

  const signup = useCallback(
    async (input: SignupInput) => {
      const user = await api.auth.signup(input)
      loggedOut.current = false
      forgetCachedData(queryClient)
      queryClient.setQueryData(ME_KEY, user)
      return user
    },
    [queryClient],
  )

  const logout = useCallback(async () => {
    loggedOut.current = true // before the user is cleared, so the route guard sees it when it redirects
    try {
      await api.auth.logout()
    } finally {
      forgetCachedData(queryClient)
      queryClient.setQueryData(ME_KEY, null)
    }
  }, [queryClient])

  const value = useMemo<AuthState>(
    () => ({ user: data ?? null, loading: isPending, login, signup, logout, leftOnPurpose }),
    [data, isPending, login, signup, logout, leftOnPurpose],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
