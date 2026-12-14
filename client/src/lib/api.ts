import type {
  Bid,
  City,
  ContractDetail,
  Contract,
  ContractInput,
  Dashboard,
  Driver,
  DriverInput,
  DocumentType,
  Load,
  LoadDetail,
  LoadDocument,
  LoadInput,
  LoadStatus,
  SignupInput,
  User,
} from './types'

/** An error from the API (or from not reaching it). `fieldErrors` holds messages that belong under form fields. */
export class ApiError extends Error {
  status: number
  fieldErrors: Record<string, string>

  constructor(message: string, status: number, fieldErrors: Record<string, string> = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fieldErrors = fieldErrors
  }

  get isNetwork() {
    return this.status === 0
  }
}

type Json = Record<string, unknown> | unknown[]

// The auth provider registers this so any 401 (an expired session) sends the user back to the login page.
let onUnauthorized: (() => void) | null = null
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler
}

const NO_REDIRECT_ON_401 = ['/api/auth/login', '/api/auth/signup', '/api/auth/me', '/api/auth/logout']

async function request<T>(method: string, path: string, body?: Json | FormData): Promise<T> {
  const isForm = body instanceof FormData
  let response: Response
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body && !isForm ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
    })
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0)
  }

  if (response.ok) {
    if (response.status === 204) return undefined as T
    const type = response.headers.get('Content-Type') ?? ''
    return (type.includes('json') ? await response.json() : undefined) as T
  }

  let message = `Something went wrong (${response.status}).`
  let fieldErrors: Record<string, string> = {}
  try {
    const problem = await response.json()
    if (typeof problem.detail === 'string') message = problem.detail
    if (problem.errors && typeof problem.errors === 'object') {
      fieldErrors = Object.fromEntries(
        Object.entries(problem.errors as Record<string, string | string[]>).map(([k, v]) => [
          k,
          Array.isArray(v) ? v[0] : v,
        ]),
      )
    }
  } catch {
    // The body was not JSON (for example a proxy error page). The default message is fine.
  }

  if (response.status === 401 && !NO_REDIRECT_ON_401.includes(path)) onUnauthorized?.()
  throw new ApiError(message, response.status, fieldErrors)
}

const get = <T>(path: string) => request<T>('GET', path)
const post = <T>(path: string, body?: Json | FormData) => request<T>('POST', path, body)
const put = <T>(path: string, body?: Json) => request<T>('PUT', path, body)
const del = <T = void>(path: string) => request<T>('DELETE', path)

/** Typed functions for every endpoint. TanStack Query hooks call these. */
export const api = {
  auth: {
    /** Resolves to null when nobody is signed in (the server answers 204 No Content, which is not an error). */
    me: async (): Promise<User | null> => (await get<User | undefined>('/api/auth/me')) ?? null,
    login: (email: string, password: string) => post<User>('/api/auth/login', { email, password }),
    signup: (input: SignupInput) => post<User>('/api/auth/signup', { ...input }),
    logout: () => post<void>('/api/auth/logout'),
  },

  contracts: {
    list: () => get<Contract[]>('/api/contracts'),
    get: (id: number) => get<ContractDetail>(`/api/contracts/${id}`),
    create: (input: ContractInput) => post<Contract>('/api/contracts', { ...input }),
    update: (id: number, input: ContractInput) => put<ContractDetail>(`/api/contracts/${id}`, { ...input }),
    remove: (id: number) => del(`/api/contracts/${id}`),
    addMember: (id: number, email: string) => post(`/api/contracts/${id}/members`, { email }),
  },

  loads: {
    forContract: (contractId: number) => get<Load[]>(`/api/contracts/${contractId}/loads`),
    open: (q: string) => get<Load[]>(`/api/loads/open${q ? `?q=${encodeURIComponent(q)}` : ''}`),
    get: (id: number) => get<LoadDetail>(`/api/loads/${id}`),
    create: (contractId: number, input: LoadInput) => post<Load>(`/api/contracts/${contractId}/loads`, { ...input }),
    update: (id: number, input: LoadInput) => put<Load>(`/api/loads/${id}`, { ...input }),
    remove: (id: number) => del(`/api/loads/${id}`),
    move: (id: number, to: LoadStatus) => post<Load>(`/api/loads/${id}/move`, { to }),
    placeBid: (id: number, amount: number, note: string) => post<Bid>(`/api/loads/${id}/bids`, { amount, note }),
    acceptBid: (id: number, bidId: number) => post<Load>(`/api/loads/${id}/bids/${bidId}/accept`),
    assignDriver: (id: number, driverId: number) => put<Load>(`/api/loads/${id}/driver`, { driverId }),
    /** `estimatedMinutes` is the dispatcher's own drive time. Leave it out to use the distance-based estimate. */
    startTrip: (id: number, estimatedMinutes?: number) => post<Load>(`/api/loads/${id}/start`, { estimatedMinutes: estimatedMinutes ?? null }),
  },

  documents: {
    upload: (loadId: number, type: DocumentType, file: File) => {
      const form = new FormData()
      form.append('type', type)
      form.append('file', file)
      return post<LoadDocument>(`/api/loads/${loadId}/documents`, form)
    },
    remove: (id: number) => del(`/api/documents/${id}`),
    downloadUrl: (id: number) => `/api/documents/${id}/download`,
  },

  drivers: {
    list: () => get<Driver[]>('/api/drivers'),
    create: (input: DriverInput) => post<Driver>('/api/drivers', { ...input }),
    update: (id: number, input: DriverInput) => put<Driver>(`/api/drivers/${id}`, { ...input }),
    remove: (id: number) => del(`/api/drivers/${id}`),
  },

  dashboard: () => get<Dashboard>('/api/dashboard'),
  cities: () => get<City[]>('/api/cities'),
}
