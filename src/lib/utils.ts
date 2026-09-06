import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatRupiah(value: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value)
}

export const JAKARTA_TIME_ZONE = 'Asia/Jakarta'
export const WIB_LABEL = 'WIB (GMT+7)'

const jakartaInputFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: JAKARTA_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** Convert a UTC timestamp into the wall-clock value used by datetime-local in WIB. */
export function formatWibInputDateTime(value?: string | Date, defaultOffsetHours = 0) {
  const date = value ? (value instanceof Date ? value : new Date(value)) : new Date(Date.now() + defaultOffsetHours * 60 * 60 * 1000)
  const parts = jakartaInputFormatter.formatToParts(date)
  const values = Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]))
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`
}

/** Parse a datetime-local wall-clock value as WIB and store it as UTC. */
export function parseWibInputDateTime(value: string) {
  if (!value) return null
  const parsed = new Date(`${value.length === 16 ? `${value}:00` : value}+07:00`)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

export function todayInJakarta() {
  return formatWibInputDateTime().slice(0, 10)
}

export function formatWibDateTime(value: string | Date, options: Intl.DateTimeFormatOptions = {}) {
  const formatter = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: JAKARTA_TIME_ZONE,
    ...options,
  })
  return `${formatter.format(value instanceof Date ? value : new Date(value))} ${WIB_LABEL}`
}

export function formatWibTime(value: string | Date) {
  return formatWibDateTime(value, { dateStyle: undefined, timeStyle: 'short' })
}

/** Format a calendar date consistently when the source value is an ISO timestamp. */
export function formatWibDate(value: string | Date, options: Intl.DateTimeFormatOptions = {}) {
  const hasDateComponent = ['weekday', 'era', 'year', 'month', 'day'].some((key) => key in options)
  const formatter = new Intl.DateTimeFormat('id-ID', {
    timeZone: JAKARTA_TIME_ZONE,
    ...(options.dateStyle || hasDateComponent ? {} : { dateStyle: 'medium' }),
    ...options,
  })
  return formatter.format(value instanceof Date ? value : new Date(value))
}

type DatabaseErrorAudience = 'internal' | 'public'

type FriendlyDatabaseErrorOptions = {
  audience?: DatabaseErrorAudience
}

const unsafePublicErrorPatterns = [
  /\b(?:Supabase|PostgREST|PostgreSQL|SQLSTATE|PGRST\d+)\b/i,
  /\b(?:TypeError|ReferenceError|RangeError|FetchError|stack trace)\b/i,
  /\bcannot read (?:properties|property)\b/i,
  /\b(?:failed to fetch|network request failed|connection refused|ECONNREFUSED|JWT)\b/i,
  /\b(?:JSON object requested|unexpected (?:token|end of JSON))\b/i,
  /\bvariant media\b/i,
  /\b(?:database|internal server) error\b/i,
  /\b(?:invalid input syntax|syntax error at or near|operator does not exist)\b/i,
  /\b(?:statement timeout|deadlock detected|transaction is aborted|too many connections)\b/i,
  /\b(?:duplicate key value|foreign key|not-null|check)\b.*\bconstraint\b/i,
  /\b(?:permission denied|row-level security|infinite recursion)\b/i,
  /\b(?:relation|table|column|function|trigger|policy)\b.*\b(?:does not exist|is ambiguous|not found)\b/i,
  /\b(?:DETAIL|HINT|CONTEXT|QUERY):/i,
  /\b(?:public|auth|storage)\.[a-z_][a-z0-9_]*\b/i,
]

export function friendlyDatabaseError(
  message: string | null | undefined,
  fallback: string,
  options: FriendlyDatabaseErrorOptions = {},
) {
  const normalized = message?.trim() ?? ''
  if (!normalized) return fallback
  if (/schema cache|could not find the (?:function|table)|PGRST(?:202|205)/i.test(normalized)) {
    const prefix = /[.!?]$/.test(fallback.trim()) ? fallback.trim() : `${fallback.trim()}.`
    return `${prefix} Konfigurasi layanan sedang disinkronkan.`
  }
  if (options.audience === 'public' && unsafePublicErrorPatterns.some((pattern) => pattern.test(normalized))) {
    return fallback
  }
  return normalized
}
