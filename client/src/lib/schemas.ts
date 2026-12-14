import { z } from 'zod'
import { ALLOWED_UPLOAD_EXTENSIONS, DOCUMENT_TYPES, MAX_UPLOAD_BYTES, PRIORITIES, TRAILER_TYPES } from './meta'
import { formatFileSize } from './format'

/** Turns a failed Zod parse into `{ fieldName: message }`, keeping the first message per field. */
export function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form')
    if (!(key in result)) result[key] = issue.message
  }
  return result
}

/** Parses form values. Returns the clean data, or the errors to show under each field. */
export function validate<S extends z.ZodType>(
  schema: S,
  values: unknown,
): { data: z.output<S>; errors: null } | { data: null; errors: Record<string, string> } {
  const result = schema.safeParse(values)
  if (result.success) return { data: result.data, errors: null }
  return { data: null, errors: fieldErrorsFrom(result.error) }
}

const required = (label: string) => z.string().trim().min(1, `Enter ${label}.`)

export const loginSchema = z.object({
  // An email or a username. Sign-up still requires a real email address.
  email: required('your email or username'),
  password: z.string().min(1, 'Enter your password.'),
})

export const signupSchema = z.object({
  name: required('your name').max(100, 'Keep your name under 100 characters.'),
  email: required('your email').pipe(z.email('Enter a valid email address.')),
  password: z
    .string()
    .min(8, 'Use at least 8 characters.')
    .regex(/\d/, 'Include at least one number.'),
  role: z.enum(['Shipper', 'Dispatcher'], { error: 'Choose how you will use FreightLine.' }),
})

export const contractSchema = z
  .object({
    name: required('a contract name').max(100, 'Keep the name under 100 characters.'),
    customer: required('the customer').max(100, 'Keep the customer under 100 characters.'),
    description: z.string().trim().max(500, 'Keep the description under 500 characters.'),
    startDate: z.string().min(1, 'Pick a start date.'),
    endDate: z.string().min(1, 'Pick an end date.'),
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, {
    path: ['endDate'],
    message: "The end date can't be before the start date.",
  })

export const memberSchema = z.object({
  email: required("the dispatcher's email").pipe(z.email('Enter a valid email address.')),
})

/** Values as typed into the Post Load form. Numbers arrive as strings from the inputs. */
export const loadFormSchema = z
  .object({
    title: required('a title').max(120, 'Keep the title under 120 characters.'),
    commodity: required('what is being shipped').max(80, 'Keep it under 80 characters.'),
    description: z.string().trim().max(1000, 'Keep the description under 1,000 characters.'),
    origin: z.string().min(1, 'Choose an origin city.'),
    destination: z.string().min(1, 'Choose a destination city.'),
    pickupAt: z.string().min(1, 'Pick a pickup date and time.'),
    dueAt: z.string().min(1, 'Pick a delivery deadline.'),
    weightLbs: z
      .string()
      .min(1, 'Enter the weight.')
      .refine((v) => Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 48000, 'Enter a weight between 1 and 48,000 lbs.'),
    postedRate: z
      .string()
      .min(1, 'Enter the rate.')
      .refine((v) => Number(v) > 0, 'Enter a rate greater than $0.'),
    priority: z.enum(PRIORITIES as [string, ...string[]], { error: 'Pick a priority.' }),
  })
  .refine((v) => !v.origin || !v.destination || v.origin !== v.destination, {
    path: ['destination'],
    message: 'The destination must be different from the origin.',
  })
  .refine((v) => !v.pickupAt || !v.dueAt || new Date(v.dueAt) > new Date(v.pickupAt), {
    path: ['dueAt'],
    message: 'The delivery deadline must be after the pickup date.',
  })

export const bidSchema = z.object({
  amount: z
    .string()
    .min(1, 'Enter your bid.')
    .refine((v) => Number(v) > 0, 'Enter a bid greater than $0.')
    .refine((v) => Number(v) <= 1_000_000, 'That bid is too large.'),
  note: z.string().trim().max(200, 'Keep the note under 200 characters.'),
})

export const tripMinutesSchema = z.object({
  minutes: z
    .string()
    .min(1, 'Enter the drive time in minutes.')
    .refine((v) => Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 10080, 'Enter a whole number of minutes, from 1 to 10,080 (7 days).'),
})

export const driverSchema = z.object({
  name: required("the driver's name").max(80, 'Keep the name under 80 characters.'),
  truckNumber: required('the truck number').max(20, 'Keep the truck number under 20 characters.'),
  trailerType: z.enum(TRAILER_TYPES as [string, ...string[]], { error: 'Pick a trailer type.' }),
})

export const documentSchema = z.object({
  type: z.enum(DOCUMENT_TYPES as [string, ...string[]], { error: 'Choose a document type.' }),
  file: z
    .instanceof(File, { error: 'Choose a file to upload.' })
    .refine(
      (f) => ALLOWED_UPLOAD_EXTENSIONS.some((ext) => f.name.toLowerCase().endsWith(ext)),
      'Only PDF, PNG, or JPG files are allowed.',
    )
    .refine((f) => f.size <= MAX_UPLOAD_BYTES, {
      error: (issue) => `That file is ${formatFileSize((issue.input as File).size)}. The limit is 5 MB.`,
    })
    .refine((f) => f.size > 0, 'That file is empty.'),
})
