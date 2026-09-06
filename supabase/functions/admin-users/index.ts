import { createClient } from 'npm:@supabase/supabase-js@2'

const defaultLocalOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173']
const allowedOrigins = (Deno.env.get('ALLOWED_ORIGINS') ?? defaultLocalOrigins.join(','))
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function corsHeaders(origin: string | null) {
  const allowedOrigin = origin && allowedOrigins.includes(origin) ? origin : allowedOrigins[0]
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
    'Vary': 'Origin',
  }
}

function respond(origin: string | null, status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders(origin) })
}

function validPassword(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 8 && value.length <= 128
}

function validRoleIds(value: unknown): value is string[] {
  return Array.isArray(value)
    && value.length > 0
    && value.length <= 20
    && value.every((roleId) => typeof roleId === 'string' && uuidPattern.test(roleId))
}

Deno.serve(async (request) => {
  const origin = request.headers.get('Origin')

  if (origin && !allowedOrigins.includes(origin)) {
    return respond(null, 403, { error: 'Origin tidak diizinkan.' })
  }

  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders(origin) })
  }

  if (request.method !== 'POST') {
    return respond(origin, 405, { error: 'Metode tidak didukung.' })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error('Missing required Supabase Edge Function secrets.')
    return respond(origin, 500, { error: 'Konfigurasi server belum lengkap.' })
  }

  const authorization = request.headers.get('Authorization')
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return respond(origin, 401, { error: 'Sesi login tidak ditemukan.' })

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: userData, error: userError } = await callerClient.auth.getUser(token)
  if (userError || !userData.user) return respond(origin, 401, { error: 'Sesi login tidak valid.' })

  const { data: accessData, error: accessError } = await callerClient.rpc('my_access_context')
  const access = accessData as { is_active?: boolean; is_superadmin?: boolean } | null
  if (accessError || !access?.is_active || !access.is_superadmin) {
    return respond(origin, 403, { error: 'Hanya Superadmin aktif yang dapat mengelola akun.' })
  }

  let payload: Record<string, unknown>
  try {
    payload = await request.json()
  } catch {
    return respond(origin, 400, { error: 'Payload JSON tidak valid.' })
  }

  const action = payload.action
  if (action === 'create') {
    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : ''
    const displayName = typeof payload.display_name === 'string' ? payload.display_name.trim() : ''
    const password = payload.password
    const roleIds = payload.role_ids

    if (!emailPattern.test(email) || email.length > 254) {
      return respond(origin, 400, { error: 'Email pengurus tidak valid.' })
    }
    if (displayName.length < 2 || displayName.length > 80) {
      return respond(origin, 400, { error: 'Nama pengurus harus terdiri dari 2 sampai 80 karakter.' })
    }
    if (!validPassword(password)) {
      return respond(origin, 400, { error: 'Password harus terdiri dari 8 sampai 128 karakter.' })
    }
    if (!validRoleIds(roleIds)) {
      return respond(origin, 400, { error: 'Pilih minimal satu role yang valid.' })
    }

    const uniqueRoleIds = [...new Set(roleIds)]
    const { data: roles, error: rolesError } = await serviceClient
      .from('roles')
      .select('id')
      .in('id', uniqueRoleIds)
    if (rolesError || (roles?.length ?? 0) !== uniqueRoleIds.length) {
      return respond(origin, 400, { error: 'Satu atau beberapa role tidak ditemukan.' })
    }

    const { data: created, error: createError } = await serviceClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: displayName },
    })
    if (createError || !created.user) {
      console.error('admin.createUser failed', createError)
      return respond(origin, 400, { error: 'Akun gagal dibuat. Pastikan email belum digunakan.' })
    }

    const { error: assignmentError } = await serviceClient.from('user_roles').insert(
      uniqueRoleIds.map((roleId) => ({
        user_id: created.user.id,
        role_id: roleId,
        assigned_by: userData.user.id,
      })),
    )
    if (assignmentError) {
      console.error('Role assignment failed; compensating auth user creation.', assignmentError)
      await serviceClient.auth.admin.deleteUser(created.user.id)
      return respond(origin, 500, { error: 'Role akun gagal disimpan. Pembuatan akun dibatalkan.' })
    }

    const { error: auditError } = await serviceClient.from('audit_logs').insert({
      actor_user_id: userData.user.id,
      action: 'create_auth_user',
      module: 'users',
      entity_id: created.user.id,
      before_data: null,
      after_data: { email, display_name: displayName, role_ids: uniqueRoleIds },
    })
    if (auditError) console.error('Auth user audit write failed', auditError)

    return respond(origin, 201, {
      user: { id: created.user.id, email, display_name: displayName, role_ids: uniqueRoleIds },
    })
  }

  if (action === 'reset_password') {
    const userId = typeof payload.user_id === 'string' ? payload.user_id : ''
    const password = payload.password
    if (!uuidPattern.test(userId) || !validPassword(password)) {
      return respond(origin, 400, { error: 'Akun atau password baru tidak valid.' })
    }

    const { data: profile, error: profileError } = await serviceClient
      .from('profiles')
      .select('id,email')
      .eq('id', userId)
      .maybeSingle()
    if (profileError || !profile) return respond(origin, 404, { error: 'Akun pengurus tidak ditemukan.' })

    const { error: resetError } = await serviceClient.auth.admin.updateUserById(userId, { password })
    if (resetError) {
      console.error('admin.updateUserById failed', resetError)
      return respond(origin, 500, { error: 'Password akun gagal direset.' })
    }

    const { error: auditError } = await serviceClient.from('audit_logs').insert({
      actor_user_id: userData.user.id,
      action: 'reset_password',
      module: 'users',
      entity_id: userId,
      before_data: null,
      after_data: { password_reset: true, email: profile.email },
    })
    if (auditError) console.error('Password reset audit write failed', auditError)

    return respond(origin, 200, { success: true })
  }

  return respond(origin, 400, { error: 'Aksi admin tidak dikenali.' })
})
