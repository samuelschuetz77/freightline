// Shared types for everything the API sends and receives. The string unions use the exact
// names the server uses, so a wrong status or priority is a compile error instead of a runtime bug.

export type UserRole = 'Shipper' | 'Dispatcher'
export type LoadStatus = 'Posted' | 'Bidding' | 'Booked' | 'InTransit' | 'Delivered'
export type LoadPriority = 'Hot' | 'Standard' | 'Flexible'
export type BidStatus = 'Pending' | 'Accepted' | 'Rejected'
export type DocumentType = 'RateConfirmation' | 'BillOfLading' | 'ProofOfDelivery'

export interface User {
  id: string
  name: string
  email: string
  role: UserRole
}

export interface Stats {
  total: number
  open: number
  completed: number
  inProgress: number
  overdue: number
  completionPercent: number
  bookedRevenue: number
}

export interface Contract {
  id: number
  name: string
  customer: string
  description: string
  startDate: string // yyyy-mm-dd
  endDate: string
  ownerName: string
  isOwner: boolean
  memberCount: number
  stats: Stats
}

export interface Member {
  userId: string
  name: string
  email: string | null
}

export interface ContractDetail {
  contract: Contract
  members: Member[]
}

export interface DriverRef {
  id: number
  name: string
  truckNumber: string
}

export interface Driver {
  id: number
  name: string
  truckNumber: string
  trailerType: string
  isOnTrip: boolean
  currentLoadTitle: string | null
}

export interface MoveOption {
  status: LoadStatus
  enabled: boolean
  reason: string | null
}

export interface Bid {
  id: number
  loadId: number
  dispatcherId: string
  dispatcherName: string
  amount: number
  note: string
  status: BidStatus
  placedAt: string
}

export interface Load {
  id: number
  contractId: number
  contractName: string
  title: string
  description: string
  commodity: string
  originCity: string
  originState: string
  destinationCity: string
  destinationState: string
  originLat: number
  originLng: number
  destinationLat: number
  destinationLng: number
  pickupAt: string
  dueAt: string
  weightLbs: number
  postedRate: number
  priority: LoadPriority
  status: LoadStatus
  distanceMiles: number
  estimatedTripMinutes: number // drive time only, at an average truck speed
  driver: DriverRef | null
  acceptedAmount: number | null
  bidCount: number
  lowestBid: number | null // the shipper's view only; null for dispatchers
  myBid: Bid | null
  tripStartedAt: string | null
  tripDurationSeconds: number | null
  deliveredAt: string | null
  isOverdue: boolean
  progress: number // 0..1 as of the response
  elapsedSeconds: number // seconds of the trip done as of the response
  milesLeft: number
  etaAt: string | null
  nextMove: MoveOption | null
  canEdit: boolean
  canDelete: boolean
  isWinner: boolean
  version: number
}

export interface LoadDocument {
  id: number
  loadId: number
  type: DocumentType
  fileName: string
  sizeBytes: number
  uploadedByName: string
  uploadedAt: string
  canDelete: boolean
}

export interface LoadDetail {
  load: Load
  bids: Bid[]
  documents: LoadDocument[]
  serverNow: string
}

export interface Dashboard {
  stats: Stats
  contractCount: number
  inTransit: Load[]
  serverNow: string
}

export interface City {
  name: string
  state: string
  label: string
  lat: number
  lng: number
}

// ---- request bodies -------------------------------------------------------------------------

export interface ContractInput {
  name: string
  customer: string
  description: string
  startDate: string
  endDate: string
}

export interface LoadInput {
  title: string
  description: string
  commodity: string
  originCity: string
  originState: string
  destinationCity: string
  destinationState: string
  pickupAt: string // ISO UTC
  dueAt: string // ISO UTC
  weightLbs: number
  postedRate: number
  priority: LoadPriority
}

export interface DriverInput {
  name: string
  truckNumber: string
  trailerType: string
}

export interface SignupInput {
  name: string
  email: string
  password: string
  role: UserRole
}
