import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const PUBLIC_VIEWS = [
  'public_agenda_minutes',
  'public_agendas',
  'public_announcements',
  'public_aspirations',
  'public_attendance_summary',
  'public_community_profile',
  'public_fund_activities',
  'public_fund_transactions',
  'public_dues_status',
  'public_gallery_album_items',
  'public_gallery_albums',
  'public_history_timeline',
  'public_homepage_settings',
  'public_legal_documents',
  'public_media',
  'public_statistics',
  'public_system_information',
  'public_system_settings',
]

const ANON_RPC_ALLOWLIST = [
  'can_read_media_object',
  'cast_aspiration_vote',
  'public_homepage_statistics',
  'submit_agenda_checkin_request',
]

const PRIVATE_TABLES = [
  'profiles',
  'roles',
  'permissions',
  'user_roles',
  'role_permissions',
  'community_profile',
  'houses',
  'resident_households',
  'dues_categories',
  'dues_period_rates',
  'dues_payments',
  'fund_activities',
  'fund_transactions',
  'agendas',
  'agenda_minutes',
  'attendance_records',
  'agenda_checkin_requests',
  'aspirations',
  'aspiration_votes',
  'aspiration_submission_guards',
  'aspiration_upload_guards',
  'announcements',
  'gallery_albums',
  'gallery_album_items',
  'media',
  'history_timeline',
  'audit_logs',
  'homepage_settings',
  'system_settings',
  'system_information',
  'legal_documents',
]

const AUTHENTICATED_READ_RPCS = [
  { name: 'is_dashboard_session_current', body: {} },
  { name: 'my_access_context', body: {} },
  { name: 'dashboard_overview', body: {} },
  { name: 'access_admin_snapshot', body: {} },
  { name: 'list_aspirations_admin', body: {} },
  { name: 'list_dues_house_directory', body: {} },
  { name: 'list_gallery_agenda_options', body: {} },
  { name: 'list_media_library', body: {} },
  { name: 'list_settings_media_choices', body: {} },
  { name: 'list_audit_logs_admin', body: { p_module: null, p_action: null, p_search: null, p_limit: 1, p_offset: 0 } },
  { name: 'list_trash_items_admin', body: { p_module: null, p_limit: 1, p_offset: 0 } },
]

const REQUIRED_SCHEMA_RPCS = [
  'access_admin_snapshot',
  'save_access_role',
  'delete_access_role',
  'set_staff_roles',
  'set_staff_account_active',
  'is_dashboard_session_current',
  'assign_staff_role',
  'revoke_staff_role',
  'cleanup_public_change_events',
  'register_media_asset',
  'soft_delete_media_asset',
  'public_homepage_statistics',
  'record_dues_payments_bulk',
  'archive_announcements_bulk',
  'set_gallery_albums_visibility_bulk',
  'list_settings_media_choices',
  'permanently_delete_trash_item',
  'prepare_permanent_delete_media',
  'finalize_permanent_delete_media',
]

const BULK_VALIDATION_PROBES = [
  {
    name: 'record_dues_payments_bulk',
    body: {
      p_house_ids: [],
      p_category_id: null,
      p_period: '2026-08-01',
      p_paid_at: '2026-08-01T00:00:00.000Z',
      p_payment_method: 'cash',
      p_note: null,
    },
  },
  { name: 'archive_announcements_bulk', body: { p_announcement_ids: [] } },
  { name: 'set_gallery_albums_visibility_bulk', body: { p_album_ids: [], p_visibility: 'draft' } },
]

const NON_MUTATING_ERROR_PROBES = [
  {
    name: 'save_agenda',
    body: {
      p_agenda_id: null,
      p_title: '',
      p_slug: '',
      p_category: '',
      p_description: '',
      p_location: '',
      p_person_in_charge: '',
      p_start_at: null,
      p_end_at: null,
      p_recurrence_config: {},
      p_is_public: false,
    },
    codes: ['22023'],
  },
  { name: 'soft_delete_agenda', body: { p_agenda_id: '00000000-0000-0000-0000-000000000000' }, codes: ['P0002'] },
  { name: 'save_agenda_minutes_draft', body: { p_agenda_id: '00000000-0000-0000-0000-000000000000', p_draft_content: '' }, codes: ['P0002'] },
  { name: 'publish_agenda_minutes', body: { p_agenda_id: '00000000-0000-0000-0000-000000000000', p_content: '', p_is_public: false }, codes: ['P0002'] },
  { name: 'list_agenda_attendance_directory', body: { p_agenda_id: '00000000-0000-0000-0000-000000000000' }, codes: ['P0002'] },
  { name: 'save_agenda_attendance_bulk', body: { p_agenda_id: '00000000-0000-0000-0000-000000000000', p_records: [] }, codes: ['P0002'] },
  { name: 'issue_agenda_qr_token', body: { p_agenda_id: '00000000-0000-0000-0000-000000000000' }, codes: ['P0002'] },
  { name: 'submit_agenda_checkin_request', body: { p_agenda_slug: 'schema-probe', p_qr_token: 'invalid', p_house_number: 'D0', p_honeypot: null }, codes: ['P0002', '22023'] },
  { name: 'review_agenda_checkin_request', body: { p_request_id: '00000000-0000-0000-0000-000000000000', p_accept: false }, codes: ['P0002'] },
  {
    name: 'save_announcement',
    body: {
      p_title: '',
      p_slug: '',
      p_content: '',
      p_attachment_media_id: null,
      p_is_pinned: false,
      p_is_published: false,
      p_publish_from: null,
      p_publish_until: null,
      p_announcement_id: null,
    },
    codes: ['22023'],
  },
  { name: 'soft_delete_announcement', body: { p_announcement_id: '00000000-0000-0000-0000-000000000000' }, codes: ['P0002'] },
  {
    name: 'save_fund_activity',
    body: {
      p_title: 'Schema probe',
      p_slug: 'schema-probe',
      p_description: '',
      p_target_amount: null,
      p_deadline: null,
      p_payment_config_override: null,
      p_is_public: false,
      p_activity_id: '00000000-0000-0000-0000-000000000000',
    },
    codes: ['P0002'],
  },
  {
    name: 'save_fund_transaction',
    body: {
      p_activity_id: '00000000-0000-0000-0000-000000000000',
      p_direction: 'invalid',
      p_amount: 1,
      p_description: 'Schema probe',
      p_public_source_category: null,
      p_receipt_media_id: null,
      p_is_receipt_public: false,
      p_internal_note: null,
      p_transaction_at: null,
      p_transaction_id: null,
    },
    codes: ['22023'],
  },
  { name: 'soft_delete_fund_activity', body: { p_activity_id: '00000000-0000-0000-0000-000000000000' }, codes: ['P0002'] },
  { name: 'soft_delete_fund_transaction', body: { p_transaction_id: '00000000-0000-0000-0000-000000000000' }, codes: ['P0002'] },
]

function loadDotEnv(filename) {
  const path = resolve(filename)
  if (!existsSync(path)) return {}

  return Object.fromEntries(readFileSync(path, 'utf8')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && line.includes('='))
    .map((line) => {
      const separator = line.indexOf('=')
      const key = line.slice(0, separator).trim()
      const rawValue = line.slice(separator + 1).trim()
      const quoted = rawValue.match(/^(['"])(.*)\1$/)
      return [key, quoted ? quoted[2] : rawValue]
    }))
}

const fileEnvironment = loadDotEnv('.env')
const environment = (key) => process.env[key]?.trim() || fileEnvironment[key]?.trim() || ''
const supabaseUrl = environment('VITE_SUPABASE_URL').replace(/\/$/, '')
const anonKey = environment('VITE_SUPABASE_ANON_KEY')
const testOrigin = environment('D_CONNECT_TEST_ORIGIN') || environment('VITE_SITE_URL') || 'http://localhost:5173'

function currentWibPeriod() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).formatToParts(new Date())
  const year = Number(parts.find((part) => part.type === 'year')?.value)
  const month = Number(parts.find((part) => part.type === 'month')?.value)
  return { year, month }
}

function expectedWibPeriods() {
  const { year, month } = currentWibPeriod()
  return [-1, 0, 1].map((offset) => new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 10))
}

const results = []

function record(status, label, detail = '') {
  results.push({ status, label, detail })
  const suffix = detail ? ` - ${detail}` : ''
  process.stdout.write(`${status.padEnd(4)} ${label}${suffix}\n`)
}

async function request(path, { token = anonKey, method = 'GET', body, headers = {} } = {}) {
  const response = await fetch(`${supabaseUrl}${path}`, {
    method,
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  })
  const text = await response.text()
  let payload = null
  if (text) {
    try {
      payload = JSON.parse(text)
    } catch {
      payload = text
    }
  }
  return { response, payload }
}

async function check(label, operation, validate, failureDetail = (result) => `HTTP ${result.response.status}`) {
  try {
    const result = await operation()
    if (validate(result)) record('PASS', label)
    else record('FAIL', label, failureDetail(result))
  } catch (error) {
    record('FAIL', label, error instanceof Error ? error.message : 'Request gagal')
  }
}

function httpDetail({ response, payload }) {
  const code = typeof payload === 'object' && payload?.code ? `/${payload.code}` : ''
  return `HTTP ${response.status}${code}`
}

async function signIn() {
  const suppliedToken = environment('D_CONNECT_TEST_ACCESS_TOKEN')
  if (suppliedToken) return suppliedToken

  const email = environment('D_CONNECT_TEST_EMAIL')
  const password = environment('D_CONNECT_TEST_PASSWORD')
  if (!email || !password) return null

  const { response, payload } = await request('/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: { email, password },
  })
  if (!response.ok || typeof payload !== 'object' || !payload?.access_token) {
    record('FAIL', 'Login akun pengujian', `HTTP ${response.status}`)
    return null
  }
  record('PASS', 'Login akun pengujian')
  return payload.access_token
}

async function openApiPaths(token) {
  const { response, payload } = await request('/rest/v1/', {
    token,
    headers: { Accept: 'application/openapi+json' },
  })
  if ([401, 403].includes(response.status)) return { status: 'unavailable' }
  if (!response.ok || typeof payload !== 'object' || !payload?.paths) return { status: 'error' }
  return { status: 'available', paths: new Set(Object.keys(payload.paths)) }
}

async function run() {
  process.stdout.write('D-Connect Supabase remote smoke test\n')
  process.stdout.write('Mode aman: seluruh pemeriksaan bersifat read-only atau OPTIONS.\n\n')

  if (!supabaseUrl || !anonKey) {
    record('FAIL', 'Konfigurasi Supabase', 'VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY wajib tersedia')
    process.exitCode = 1
    return
  }
  record('PASS', 'Konfigurasi Supabase')

  const anonymousSchema = await openApiPaths(anonKey)
  if (anonymousSchema.status === 'unavailable') {
    record('SKIP', 'OpenAPI schema anon', 'project membatasi introspeksi; ACL exact diperiksa oleh verifier SQL')
  } else if (anonymousSchema.status === 'error') {
    record('FAIL', 'OpenAPI schema anon', 'schema PostgREST tidak dapat dibaca')
  } else {
    record('PASS', 'OpenAPI schema anon')
    const expectedRpcPaths = ANON_RPC_ALLOWLIST.map((name) => `/rpc/${name}`).sort()
    const actualRpcPaths = [...anonymousSchema.paths]
      .filter((path) => path.startsWith('/rpc/'))
      .sort()
    const missing = expectedRpcPaths.filter((path) => !actualRpcPaths.includes(path))
    const unexpected = actualRpcPaths.filter((path) => !expectedRpcPaths.includes(path))
    record(
      missing.length === 0 && unexpected.length === 0 ? 'PASS' : 'FAIL',
      'RPC anon sesuai allowlist',
      missing.length || unexpected.length
        ? `hilang: ${missing.join(', ') || '-'}; tidak diizinkan: ${unexpected.join(', ') || '-'}`
        : '',
    )
  }

  for (const view of PUBLIC_VIEWS) {
    await check(
      `View publik ${view}`,
      () => request(`/rest/v1/${view}?select=*&limit=1`),
      ({ response, payload }) => response.ok && Array.isArray(payload),
    )
  }

  await check(
    'View Data Warga memuat tiga periode D1-D56',
    () => request('/rest/v1/public_dues_status?select=house_number,period,waste_eligible,cash_paid,waste_paid'),
    ({ response, payload }) => {
      if (!response.ok || !Array.isArray(payload) || payload.length !== 165) return false
      const expectedKeys = ['cash_paid', 'house_number', 'period', 'waste_eligible', 'waste_paid']
      const periods = new Set(payload.map((row) => row?.period))
      const housesByPeriod = [...periods].map((period) => payload.filter((row) => row?.period === period))
      const expectedPeriods = expectedWibPeriods()
      return periods.size === 3
        && expectedPeriods.every((period) => periods.has(period))
        && housesByPeriod.every((rows) => rows.length === 55)
        && payload.every((row) => row && typeof row === 'object'
        && Object.keys(row).sort().join('|') === expectedKeys.join('|')
        && typeof row.house_number === 'string'
        && /^D(?:[1-9]|[1-5][0-9]|56)$/.test(row.house_number))
        && !payload.some((row) => row?.house_number === 'D13')
    },
    httpDetail,
  )

  await check(
    'Schema projection internal tidak terekspos melalui PostgREST',
    () => request('/rest/v1/public_media?select=id&limit=1', {
      headers: { 'Accept-Profile': 'dconnect_public_projection' },
    }),
    ({ response }) => [400, 401, 403, 404, 406].includes(response.status),
    httpDetail,
  )

  await check(
    'Event realtime publik hanya membawa payload minimum',
    () => request('/rest/v1/public_change_events?select=id,module,entity_id,action,occurred_at&limit=1'),
    ({ response, payload }) => response.ok && Array.isArray(payload)
      && payload.every((row) => row && typeof row === 'object'
        && Object.keys(row).every((key) => ['id', 'module', 'entity_id', 'action', 'occurred_at'].includes(key))),
    httpDetail,
  )

  await check(
    'Helper internal is_media_publicly_referenced tidak tersedia untuk anon',
    () => request('/rest/v1/rpc/is_media_publicly_referenced', {
      method: 'POST',
      body: { p_media_id: '00000000-0000-0000-0000-000000000000' },
    }),
    ({ response }) => [401, 403, 404].includes(response.status),
    httpDetail,
  )

  await check(
    'RPC anon can_read_media_object',
    () => request('/rest/v1/rpc/can_read_media_object', {
      method: 'POST',
      body: { p_bucket_id: 'dconnect-public', p_object_name: 'schema-probe/not-found.webp' },
    }),
    ({ response, payload }) => response.ok && typeof payload === 'boolean',
    httpDetail,
  )

  await check(
    'RPC anon cast_aspiration_vote validation',
    () => request('/rest/v1/rpc/cast_aspiration_vote', {
      method: 'POST',
      body: {
        p_aspiration_id: '00000000-0000-0000-0000-000000000000',
        p_anonymous_token: 'schema-probe',
        p_vote: 1,
      },
    }),
    ({ response, payload }) => !response.ok && typeof payload === 'object' && ['P0002', '22023'].includes(payload?.code),
    httpDetail,
  )

  await check(
    'RPC dashboard_overview tidak tersedia untuk anon',
    () => request('/rest/v1/rpc/dashboard_overview', { method: 'POST', body: {} }),
    ({ response }) => [401, 403, 404].includes(response.status),
    httpDetail,
  )

  await check(
    'RPC publik public_homepage_statistics',
    () => request('/rest/v1/rpc/public_homepage_statistics', { method: 'POST', body: {} }),
    ({ response, payload }) => response.ok && payload !== null,
    httpDetail,
  )

  await check(
    'Migration 015 kolom fund_kind',
    () => request('/rest/v1/public_fund_activities?select=id,fund_kind&limit=1'),
    ({ response, payload }) => response.ok && Array.isArray(payload),
    httpDetail,
  )

  await check(
    'Migration 017 kolom aset sistem',
    () => request('/rest/v1/public_system_settings?select=logo_storage_bucket,logo_storage_path,default_qris_storage_bucket,default_qris_storage_path&limit=1'),
    ({ response, payload }) => response.ok && Array.isArray(payload),
    httpDetail,
  )

  await check(
    'RPC anon submit_agenda_checkin_request validation',
    () => request('/rest/v1/rpc/submit_agenda_checkin_request', {
      method: 'POST',
      body: {
        p_agenda_slug: 'schema-probe',
        p_qr_token: 'invalid',
        p_house_number: 'D0',
        p_honeypot: null,
      },
    }),
    ({ response, payload }) => !response.ok && typeof payload === 'object' && ['P0002', '22023'].includes(payload?.code),
    httpDetail,
  )

  for (const table of PRIVATE_TABLES) {
    await check(
      `Anon tidak membaca ${table}`,
      () => request(`/rest/v1/${table}?select=*&limit=1`),
      ({ response, payload }) => [401, 403].includes(response.status) || (response.ok && Array.isArray(payload) && payload.length === 0),
      ({ response, payload }) => response.ok && Array.isArray(payload) && payload.length > 0
        ? 'Data privat bocor ke role anon'
        : `HTTP ${response.status}`,
    )
  }

  await check(
    'CORS Edge Function admin-users',
    () => request('/functions/v1/admin-users', {
      method: 'OPTIONS',
      headers: {
        Origin: testOrigin,
        'Access-Control-Request-Method': 'POST',
      },
    }),
    ({ response }) => response.ok && response.headers.get('access-control-allow-origin') === testOrigin,
  )

  await check(
    'CORS Edge Function submit-aspiration',
    () => request('/functions/v1/submit-aspiration', {
      method: 'OPTIONS',
      headers: {
        Origin: testOrigin,
        'Access-Control-Request-Method': 'POST',
      },
    }),
    ({ response }) => response.ok && response.headers.get('access-control-allow-origin') === testOrigin,
  )

  await check(
    'Handler Edge Function admin-users',
    () => request('/functions/v1/admin-users', {
      method: 'POST',
      body: { action: 'probe' },
      headers: { Origin: testOrigin },
    }),
    ({ response }) => response.status === 401,
    httpDetail,
  )

  await check(
    'Handler Edge Function submit-aspiration',
    () => request('/functions/v1/submit-aspiration', {
      method: 'POST',
      body: {},
      headers: { Origin: testOrigin },
    }),
    ({ response }) => response.status === 400,
    httpDetail,
  )

  const accessToken = await signIn()
  if (!accessToken) {
    record('SKIP', 'Pemeriksaan authenticated', 'set D_CONNECT_TEST_ACCESS_TOKEN atau email/password pengujian sementara')
  } else {
    for (const rpc of AUTHENTICATED_READ_RPCS) {
      await check(
        `RPC authenticated ${rpc.name}`,
        () => request(`/rest/v1/rpc/${rpc.name}`, { token: accessToken, method: 'POST', body: rpc.body }),
        ({ response }) => response.ok,
        httpDetail,
      )
    }

    for (const probe of BULK_VALIDATION_PROBES) {
      await check(
        `Schema cache bulk ${probe.name}`,
        () => request(`/rest/v1/rpc/${probe.name}`, { token: accessToken, method: 'POST', body: probe.body }),
        ({ response, payload }) => response.status === 400 && typeof payload === 'object' && payload?.code === '22023',
        httpDetail,
      )
    }

    await check(
      'RPC authenticated list_agenda_checkin_requests',
      () => request('/rest/v1/rpc/list_agenda_checkin_requests', {
        token: accessToken,
        method: 'POST',
        body: { p_agenda_id: '00000000-0000-0000-0000-000000000000' },
      }),
      ({ response, payload }) => response.ok && Array.isArray(payload),
      httpDetail,
    )

    for (const probe of NON_MUTATING_ERROR_PROBES) {
      await check(
        `Schema cache safe ${probe.name}`,
        () => request(`/rest/v1/rpc/${probe.name}`, { token: accessToken, method: 'POST', body: probe.body }),
        ({ response, payload }) => !response.ok && typeof payload === 'object' && probe.codes.includes(payload?.code),
        httpDetail,
      )
    }

    await check(
      'Helper internal is_media_publicly_referenced tidak tersedia untuk authenticated',
      () => request('/rest/v1/rpc/is_media_publicly_referenced', {
        token: accessToken,
        method: 'POST',
        body: { p_media_id: '00000000-0000-0000-0000-000000000000' },
      }),
      ({ response }) => [401, 403, 404].includes(response.status),
      httpDetail,
    )

    const schema = await openApiPaths(accessToken)
    if (schema.status === 'unavailable') {
      record('SKIP', 'OpenAPI schema authenticated', 'endpoint hanya tersedia untuk service_role pada project ini')
    } else if (schema.status === 'error') {
      record('FAIL', 'OpenAPI schema authenticated', 'schema PostgREST tidak dapat dibaca')
    } else {
      record('PASS', 'OpenAPI schema authenticated')
      for (const rpc of REQUIRED_SCHEMA_RPCS) {
        const path = `/rpc/${rpc}`
        record(schema.paths.has(path) ? 'PASS' : 'FAIL', `Schema cache RPC ${rpc}`, schema.paths.has(path) ? '' : 'RPC belum tersedia di OpenAPI PostgREST')
      }
      record(
        !schema.paths.has('/rpc/is_media_publicly_referenced') ? 'PASS' : 'FAIL',
        'Schema cache helper is_media_publicly_referenced tersembunyi',
        schema.paths.has('/rpc/is_media_publicly_referenced') ? 'helper internal masih terekspos' : '',
      )
    }
  }

  const summary = results.reduce((totals, result) => ({
    ...totals,
    [result.status]: (totals[result.status] ?? 0) + 1,
  }), {})
  process.stdout.write(`\nRingkasan: ${summary.PASS ?? 0} PASS, ${summary.FAIL ?? 0} FAIL, ${summary.SKIP ?? 0} SKIP\n`)
  if (summary.FAIL) process.exitCode = 1
}

await run()
