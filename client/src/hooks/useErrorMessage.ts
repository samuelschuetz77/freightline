import { ApiError } from '../lib/api'

/** The sentence to show for any failure: the server's message for an API error, a generic line for anything else. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  return 'Something went wrong. Please try again.'
}

/** Messages that belong under specific form fields (empty when the failure is not a validation error). */
export function fieldErrorsOf(error: unknown): Record<string, string> {
  return error instanceof ApiError ? error.fieldErrors : {}
}
