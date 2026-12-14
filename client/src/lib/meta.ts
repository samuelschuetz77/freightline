import type { DocumentType, LoadPriority, LoadStatus } from './types'

/** The five board columns, in the only order a load can move through them. */
export const STATUSES: LoadStatus[] = ['Posted', 'Bidding', 'Booked', 'InTransit', 'Delivered']
export const PRIORITIES: LoadPriority[] = ['Hot', 'Standard', 'Flexible']

export const STATUS_LABEL: Record<LoadStatus, string> = {
  Posted: 'Posted',
  Bidding: 'Bidding',
  Booked: 'Booked',
  InTransit: 'In Transit',
  Delivered: 'Delivered',
}

// One color per status, the same on every page and on the map. The values (light and dark) are tokens in index.css.
export const STATUS_DOT: Record<LoadStatus, string> = {
  Posted: 'bg-st-posted',
  Bidding: 'bg-st-bidding',
  Booked: 'bg-st-booked',
  InTransit: 'bg-st-transit',
  Delivered: 'bg-st-delivered',
}

/** What each column is for, shown under an empty column so the board explains itself. */
export const STATUS_HINT: Record<LoadStatus, string> = {
  Posted: 'Waiting for a first bid',
  Bidding: 'Bids are in',
  Booked: 'Bid accepted',
  InTransit: 'On the road',
  Delivered: 'Done',
}

export const DOCUMENT_TYPES: DocumentType[] = ['RateConfirmation', 'BillOfLading', 'ProofOfDelivery']

export const DOCUMENT_LABEL: Record<DocumentType, string> = {
  RateConfirmation: 'Rate Confirmation',
  BillOfLading: 'Bill of Lading',
  ProofOfDelivery: 'Proof of Delivery',
}

export const TRAILER_TYPES = ['Dry Van', 'Reefer', 'Flatbed', 'Step Deck', 'Tanker', 'End Dump', 'Belly Dump']

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024
export const ALLOWED_UPLOAD_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg']
