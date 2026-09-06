const cacheName = 'd-connect-public-media-v1'
const cacheTimestampHeader = 'x-d-connect-cached-at'
const cacheLifetimeMs = 30 * 24 * 60 * 60 * 1000
const maximumEntries = 240
const cacheableBuckets = new Set(['dconnect-public', 'dconnect-system'])
const inFlightWrites = new Map<string, Promise<void>>()

function cacheStorage() {
  return typeof globalThis.caches === 'undefined' ? null : globalThis.caches
}

function validStoragePath(path: string) {
  return path.trim() !== '' && !path.split('/').includes('..')
}

export function isCacheablePublicMedia(bucket: string, path: string) {
  return cacheableBuckets.has(bucket) && validStoragePath(path)
}

export function publicMediaCacheKey(bucket: string, path: string) {
  const origin = typeof window === 'undefined' ? 'https://d-connect.invalid' : window.location.origin
  const query = new URLSearchParams({ bucket, path })
  return `${origin}/__d-connect-cache/public-media?${query.toString()}`
}

async function trimCache(cache: Cache) {
  const keys = await cache.keys()
  const overflow = keys.length - maximumEntries
  if (overflow > 0) await Promise.all(keys.slice(0, overflow).map((key) => cache.delete(key)))
}

export async function cachePublicMediaResponse(bucket: string, path: string, signedUrl: string) {
  const storage = cacheStorage()
  if (!storage || !signedUrl || !isCacheablePublicMedia(bucket, path)) return

  const key = publicMediaCacheKey(bucket, path)
  const pending = inFlightWrites.get(key)
  if (pending) return pending

  const request = (async () => {
    const response = await fetch(signedUrl, { credentials: 'omit' })
    if (!response.ok) throw new Error('Media publik gagal disimpan untuk akses offline.')

    const body = await response.blob()
    const headers = new Headers({
      'content-type': response.headers.get('content-type') || body.type || 'application/octet-stream',
      [cacheTimestampHeader]: Date.now().toString(),
    })
    const cache = await storage.open(cacheName)
    await cache.put(publicMediaCacheKey(bucket, path), new Response(body, { headers, status: 200 }))
    await trimCache(cache)
  })().finally(() => {
    inFlightWrites.delete(key)
  })

  inFlightWrites.set(key, request)
  return request
}

export async function loadCachedPublicMediaObjectUrl(bucket: string, path: string) {
  const storage = cacheStorage()
  if (!storage || !isCacheablePublicMedia(bucket, path) || typeof URL.createObjectURL !== 'function') return null

  const cache = await storage.open(cacheName)
  const key = publicMediaCacheKey(bucket, path)
  const response = await cache.match(key)
  if (!response) return null

  const cachedAt = Number(response.headers.get(cacheTimestampHeader))
  if (Number.isFinite(cachedAt) && Date.now() - cachedAt > cacheLifetimeMs) {
    await cache.delete(key)
    return null
  }

  return URL.createObjectURL(await response.blob())
}

