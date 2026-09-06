import type { AspirationStatus } from './types'

const DEVICE_TOKEN_KEY = 'dconnect:anonymous-device-token'
const VOTE_KEY = 'dconnect:aspiration-votes'

function createToken() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${crypto.randomUUID()}-${crypto.randomUUID()}`
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
}

export function getAnonymousDeviceToken() {
  const existing = window.localStorage.getItem(DEVICE_TOKEN_KEY)
  if (existing && existing.length >= 16) return existing
  const token = createToken()
  window.localStorage.setItem(DEVICE_TOKEN_KEY, token)
  return token
}

export function getStoredVotes(): Record<string, -1 | 1> {
  try {
    const value = JSON.parse(window.localStorage.getItem(VOTE_KEY) ?? '{}') as Record<string, unknown>
    return Object.fromEntries(
      Object.entries(value).filter((entry): entry is [string, -1 | 1] => entry[1] === -1 || entry[1] === 1),
    )
  } catch {
    return {}
  }
}

export function storeVote(aspirationId: string, vote: -1 | 1) {
  window.localStorage.setItem(VOTE_KEY, JSON.stringify({ ...getStoredVotes(), [aspirationId]: vote }))
}

export function aspirationStatusLabel(status: AspirationStatus) {
  if (status === 'completed') return 'Selesai'
  if (status === 'closed') return 'Ditutup'
  return 'Baru'
}

export function aspirationAge(value: string) {
  const createdAt = new Date(value).getTime()
  const seconds = Math.max(0, Math.floor((Date.now() - createdAt) / 1000))
  if (seconds < 60) return 'baru saja'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} menit lalu`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} jam lalu`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days} hari lalu`
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'Asia/Jakarta' }).format(new Date(value))
}
