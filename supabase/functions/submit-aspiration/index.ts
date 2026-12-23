import { createClient } from 'npm:@supabase/supabase-js@2'

const localOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173']
const allowedOrigins = (Deno.env.get('ALLOWED_ORIGINS') ?? localOrigins.join(','))
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

const MAX_REQUEST_BYTES = 12 * 1024 * 1024
const variantPolicy = {
  thumbnail: { maxBytes: 1024 * 1024, maxSide: 480 },
  medium: { maxBytes: 4 * 1024 * 1024, maxSide: 1080 },
  large: { maxBytes: 8 * 1024 * 1024, maxSide: 1920 },
} as const

type VariantKey = keyof typeof variantPolicy
type Dimensions = { width: number; height: number }

function headers(origin: string | null) {
  const value: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
    'Vary': 'Origin',
  }
  if (origin && allowedOrigins.includes(origin)) value['Access-Control-Allow-Origin'] = origin
  return value
}

function respond(origin: string | null, status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: headers(origin) })
}

class BodyTooLargeError extends Error {}

async function readBodyWithLimit(request: Request, maxBytes: number) {
  const reader = request.body?.getReader()
  if (!reader) return new Uint8Array()
  const chunks: Uint8Array[] = []
  let totalBytes = 0

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    totalBytes += value.byteLength
    if (totalBytes > maxBytes) {
      try {
        await reader.cancel()
      } catch {
        // The size decision is already final even if stream cancellation fails.
      }
      throw new BodyTooLargeError()
    }
    chunks.push(value)
  }

  const body = new Uint8Array(totalBytes)
  let offset = 0
  for (const chunk of chunks) {
    body.set(chunk, offset)
    offset += chunk.byteLength
  }
  return body
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function clientAddress(request: Request) {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim().toLowerCase()
  if (!forwarded || forwarded.length > 64 || !/^[0-9a-f:.]+$/.test(forwarded)) return null
  return forwarded
}

function fourCc(bytes: Uint8Array, offset: number) {
  return String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3])
}

async function webpDimensions(file: File): Promise<Dimensions | null> {
  if (file.type !== 'image/webp' || file.size <= 0) return null
  const bytes = new Uint8Array(await file.slice(0, Math.min(file.size, 4096)).arrayBuffer())
  if (bytes.length < 30 || fourCc(bytes, 0) !== 'RIFF' || fourCc(bytes, 8) !== 'WEBP') return null
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const declaredSize = view.getUint32(4, true) + 8
  if (declaredSize > file.size || declaredSize < 30) return null

  let offset = 12
  while (offset + 8 <= bytes.length) {
    const chunk = fourCc(bytes, offset)
    const chunkSize = view.getUint32(offset + 4, true)
    const dataOffset = offset + 8

    if (chunk === 'VP8X' && chunkSize >= 10 && dataOffset + 10 <= bytes.length) {
      const width = 1 + bytes[dataOffset + 4] + (bytes[dataOffset + 5] << 8) + (bytes[dataOffset + 6] << 16)
      const height = 1 + bytes[dataOffset + 7] + (bytes[dataOffset + 8] << 8) + (bytes[dataOffset + 9] << 16)
      return { width, height }
    }
    if (chunk === 'VP8L' && chunkSize >= 5 && dataOffset + 5 <= bytes.length && bytes[dataOffset] === 0x2f) {
      const width = 1 + bytes[dataOffset + 1] + ((bytes[dataOffset + 2] & 0x3f) << 8)
      const height = 1 + (bytes[dataOffset + 2] >> 6) + (bytes[dataOffset + 3] << 2) + ((bytes[dataOffset + 4] & 0x0f) << 10)
      return { width, height }
    }
    if (chunk === 'VP8 ' && chunkSize >= 10 && dataOffset + 10 <= bytes.length
      && bytes[dataOffset + 3] === 0x9d && bytes[dataOffset + 4] === 0x01 && bytes[dataOffset + 5] === 0x2a) {
      return {
        width: view.getUint16(dataOffset + 6, true) & 0x3fff,
        height: view.getUint16(dataOffset + 8, true) & 0x3fff,
      }
    }

    const nextOffset = dataOffset + chunkSize + (chunkSize % 2)
    if (nextOffset <= offset || nextOffset > bytes.length) break
    offset = nextOffset
  }
  return null
}

async function validateVariants(entries: Record<VariantKey, FormDataEntryValue | null>, reported: Dimensions) {
  if (!(entries.thumbnail instanceof File) || !(entries.medium instanceof File) || !(entries.large instanceof File)) return null
  const files: Record<VariantKey, File> = {
    thumbnail: entries.thumbnail,
    medium: entries.medium,
    large: entries.large,
  }
  const dimensions = {} as Record<VariantKey, Dimensions>
  let totalBytes = 0

  for (const key of Object.keys(variantPolicy) as VariantKey[]) {
    const file = files[key]
    const policy = variantPolicy[key]
    if (file.size <= 0 || file.size > policy.maxBytes) return null
    const parsed = await webpDimensions(file)
    if (!parsed || parsed.width <= 0 || parsed.height <= 0 || Math.max(parsed.width, parsed.height) > policy.maxSide) return null
    dimensions[key] = parsed
    totalBytes += file.size
  }

  if (totalBytes > 10 * 1024 * 1024) return null
  if (dimensions.large.width !== reported.width || dimensions.large.height !== reported.height) return null
  const aspect = dimensions.large.width / dimensions.large.height
  if (Object.values(dimensions).some((value) => Math.abs((value.width / value.height) - aspect) > 0.015)) return null
  return { files, dimensions }
}

function errorCode(error: unknown) {
  return typeof error === 'object' && error && 'code' in error ? String(error.code) : ''
}

type ReservationResult = {
  reservation_id?: string
  status?: 'reserved' | 'completed'
  aspiration_id?: string | null
}

type AbortResult = {
  aborted?: boolean
  status?: 'reserved' | 'failed' | 'completed'
  aspiration_id?: string | null
}

Deno.serve(async (request) => {
  const origin = request.headers.get('Origin')
  if (!origin || !allowedOrigins.includes(origin)) return respond(origin, 403, { error: 'Origin tidak diizinkan.' })
  if (request.method === 'OPTIONS') return new Response('ok', { headers: headers(origin) })
  if (request.method !== 'POST') return respond(origin, 405, { error: 'Metode tidak didukung.' })

  const declaredLength = request.headers.get('content-length')
  if (declaredLength !== null) {
    const contentLength = Number(declaredLength)
    if (!Number.isInteger(contentLength) || contentLength < 0) return respond(origin, 400, { error: 'Ukuran request tidak valid.' })
    if (contentLength > MAX_REQUEST_BYTES) return respond(origin, 413, { error: 'Ukuran request terlalu besar.' })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const rateLimitSalt = Deno.env.get('RATE_LIMIT_SALT')
  if (!supabaseUrl || !serviceRoleKey || !rateLimitSalt || rateLimitSalt.length < 32) {
    return respond(origin, 500, { error: 'Konfigurasi server belum lengkap.' })
  }
  const address = clientAddress(request)
  if (!address) return respond(origin, 400, { error: 'Identitas jaringan tidak tersedia.' })

  let form: FormData
  try {
    const requestBody = await readBodyWithLimit(request, MAX_REQUEST_BYTES)
    const contentType = request.headers.get('content-type')
    if (!contentType?.toLowerCase().startsWith('multipart/form-data;')) {
      return respond(origin, 400, { error: 'Format request tidak valid.' })
    }
    form = await new Response(requestBody, { headers: { 'Content-Type': contentType } }).formData()
  } catch (error) {
    if (error instanceof BodyTooLargeError) return respond(origin, 413, { error: 'Ukuran request terlalu besar.' })
    return respond(origin, 400, { error: 'Form lampiran tidak valid.' })
  }

  const content = String(form.get('content') ?? '').trim()
  const houseNumber = String(form.get('house_number') ?? '').toUpperCase().replace(/\s+/g, '')
  const anonymousToken = String(form.get('anonymous_token') ?? '')
  const honeypot = String(form.get('honeypot') ?? '')
  const originalFilename = String(form.get('original_filename') ?? 'aspirasi.webp')
    .split('')
    .filter((character) => character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127)
    .join('')
    .slice(0, 255)
  const sourceSize = Number(form.get('source_size'))
  const reported = { width: Number(form.get('width')), height: Number(form.get('height')) }
  const variantEntries = {
    thumbnail: form.get('thumbnail'),
    medium: form.get('medium'),
    large: form.get('large'),
  }
  const hasAttachment = Object.values(variantEntries).some((entry) => entry !== null)

  if (content.length < 10 || content.length > 5000 || !/^D(?:[1-9]|[1-4][0-9]|5[0-6])$/.test(houseNumber)
    || anonymousToken.length < 16 || anonymousToken.length > 256 || honeypot.trim()) {
    return respond(origin, 400, { error: 'Data aspirasi tidak valid.' })
  }
  if (hasAttachment && (!Number.isInteger(sourceSize) || sourceSize <= 0 || sourceSize > 10 * 1024 * 1024
    || !Number.isInteger(reported.width) || !Number.isInteger(reported.height)
    || reported.width <= 0 || reported.height <= 0 || Math.max(reported.width, reported.height) > 1920)) {
    return respond(origin, 400, { error: 'Metadata gambar tidak valid.' })
  }

  const validated = hasAttachment ? await validateVariants(variantEntries, reported) : null
  if (hasAttachment && !validated) return respond(origin, 400, { error: 'Variant WebP tidak valid atau melebihi batas.' })

  const service = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: house, error: houseError } = await service
    .from('houses')
    .select('id,house_number,status,deleted_at')
    .eq('house_number', houseNumber)
    .neq('status', 'inactive')
    .is('deleted_at', null)
    .maybeSingle()
  if (houseError) {
    console.error('Aspiration reporter lookup failed:', houseError.code || 'UNKNOWN')
    return respond(origin, 500, { error: 'Data rumah belum dapat diverifikasi.' })
  }
  if (!house) return respond(origin, 409, { error: 'Nomor rumah belum terdaftar atau sedang tidak aktif.' })

  const { data: household, error: householdError } = await service
    .from('resident_households')
    .select('head_name')
    .eq('house_id', house.id)
    .eq('is_active', true)
    .is('deleted_at', null)
    .order('active_from', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (householdError) {
    console.error('Aspiration household lookup failed:', householdError.code || 'UNKNOWN')
    return respond(origin, 500, { error: 'Data kepala keluarga belum dapat diverifikasi.' })
  }
  if (!household?.head_name) return respond(origin, 409, { error: 'Nomor rumah belum memiliki data kepala keluarga aktif.' })

  const assetId = crypto.randomUUID()
  const tokenOwnerHash = await sha256(anonymousToken)
  const networkHash = await sha256(`${rateLimitSalt}:${address}`)
  const basePath = `anonymous-aspirations/${assetId}`
  const paths = {
    thumbnail: `${basePath}/thumbnail.webp`,
    medium: `${basePath}/medium.webp`,
    large: `${basePath}/large.webp`,
  }
  const uploadedPaths: string[] = []
  let reservationId: string | null = null
  let mediaId: string | null = null

  try {
    const { data: reservation, error: reservationError } = await service.rpc('reserve_aspiration_upload', {
      p_anonymous_token: anonymousToken,
      p_ip_hash: networkHash,
    })
    if (reservationError || !reservation) throw reservationError ?? new Error('Reservasi upload gagal.')
    const reservationResult = reservation as ReservationResult
    if (reservationResult.status === 'completed') {
      return respond(origin, 409, {
        code: 'DAILY_LIMIT',
        error: 'Perangkat ini sudah mengirim aspirasi hari ini. Silakan kembali besok.',
      })
    }
    if (reservationResult.status !== 'reserved' || !reservationResult.reservation_id) {
      throw new Error('Reservasi upload tidak valid.')
    }
    reservationId = reservationResult.reservation_id

    if (validated) {
      for (const key of Object.keys(paths) as VariantKey[]) {
        const { error } = await service.storage.from('dconnect-public').upload(paths[key], validated.files[key], {
          contentType: 'image/webp',
          cacheControl: '31536000',
          upsert: false,
        })
        if (error) throw error
        uploadedPaths.push(paths[key])
      }
    }

    if (validated) {
      const { data: media, error: mediaError } = await service.from('media').insert({
        storage_bucket: 'dconnect-public',
        storage_path: paths.large,
        variant_paths: paths,
        mime_type: 'image/webp',
        width: reported.width,
        height: reported.height,
        file_size: validated.files.large.size,
        source_file_size: sourceSize,
        original_filename: originalFilename || 'aspirasi.webp',
        caption: 'Lampiran aspirasi warga',
        alt_text: 'Lampiran aspirasi warga',
        source_module: 'aspiration',
        is_public: false,
        anonymous_owner_hash: tokenOwnerHash,
      }).select('id').single()
      if (mediaError || !media) throw mediaError ?? new Error('Metadata media gagal disimpan.')
      mediaId = media.id
    }

    const { data: aspirationId, error: submitError } = await service.rpc('finalize_aspiration_upload_with_reporter', {
      p_reservation_id: reservationId,
      p_content: content,
      p_anonymous_token: anonymousToken,
      p_reporter_house_number: houseNumber,
      p_attachment_media_id: mediaId,
      p_honeypot: honeypot,
    })
    if (submitError || !aspirationId) throw submitError ?? new Error('Aspirasi gagal disimpan.')
    return respond(origin, 200, { id: aspirationId })
  } catch (error) {
    let cleanupAllowed = reservationId === null
    if (reservationId) {
      const { data: abort, error: failError } = await service.rpc('fail_aspiration_upload', { p_reservation_id: reservationId })
      if (failError) console.error('Aspiration reservation rollback failed:', failError.code || 'UNKNOWN')
      const abortResult = abort as AbortResult | null
      if (!failError && abortResult?.status === 'completed' && abortResult.aspiration_id) {
        return respond(origin, 200, { id: abortResult.aspiration_id })
      }
      cleanupAllowed = !failError && abortResult?.status === 'failed' && abortResult.aborted === true
    }

    // A failed abort can mean finalization committed but its HTTP response was
    // lost. Preserve the media in that case; a retry resolves the completed row.
    if (cleanupAllowed) {
      let mediaDeleted = mediaId === null
      if (mediaId) {
        const { error: deleteError } = await service.from('media').delete().eq('id', mediaId)
        mediaDeleted = !deleteError
        if (deleteError) console.error('Aspiration media rollback failed:', deleteError.code || 'UNKNOWN')
      }
      if (uploadedPaths.length && mediaDeleted) {
        const { error: removeError } = await service.storage.from('dconnect-public').remove(uploadedPaths)
        if (removeError) console.error('Aspiration storage rollback failed:', removeError.message || 'UNKNOWN')
      }
    }

    const code = errorCode(error)
    if (code === '23505') return respond(origin, 409, { error: 'Perangkat ini sudah mengirim aspirasi hari ini.' })
    if (code === '55P03') return respond(origin, 409, { error: 'Upload aspirasi sedang diproses. Coba kembali sesaat lagi.' })
    if (code === 'P0001') return respond(origin, 429, { error: 'Batas percobaan upload aspirasi telah tercapai.' })
    if (code === 'P0002') return respond(origin, 409, { error: 'Reservasi aspirasi sudah tidak aktif. Silakan kirim ulang.' })
    if (code === '22023') return respond(origin, 400, { error: 'Data lampiran aspirasi tidak valid.' })
    console.error('Public aspiration upload failed:', code || 'UNKNOWN')
    return respond(origin, 500, { error: 'Aspirasi belum dapat diproses.' })
  }
})
