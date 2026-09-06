import type { PublicAnnouncement } from './types'

const maximumTimerDelay = 24 * 60 * 60 * 1_000
const expiryBoundaryBuffer = 100

export function nextPublicAnnouncementExpiryDelay(items: PublicAnnouncement[], now = Date.now()) {
  const nextExpiry = items.reduce<number | null>((nearest, item) => {
    if (!item.publishUntil) return nearest
    const expiry = new Date(item.publishUntil).getTime()
    if (!Number.isFinite(expiry) || expiry <= now) return nearest
    return nearest === null || expiry < nearest ? expiry : nearest
  }, null)
  if (nextExpiry === null) return null
  return Math.min(maximumTimerDelay, nextExpiry - now + expiryBoundaryBuffer)
}
