// WHOOP OAuth + sync Edge Function.
//
// Routes (base: /functions/v1/whoop):
//   POST /connect     auth   → { url } WHOOP authorize URL to redirect the user to
//   GET  /callback    public → OAuth redirect target; stores tokens, bounces to APP_URL
//   POST /sync        auth   → { connected, days? } pulls the last 14 days into whoop_daily
//   POST /disconnect  auth   → { ok } revokes + deletes the stored tokens
//
// Deployed with verify_jwt=false (see supabase/config.toml) because WHOOP's
// browser redirect to /callback carries no Supabase JWT — /connect, /sync and
// /disconnect verify the caller's JWT themselves.
//
// Required secrets (supabase secrets set …): WHOOP_CLIENT_ID, WHOOP_CLIENT_SECRET,
// APP_URL. SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are injected automatically.

import { createClient } from 'jsr:@supabase/supabase-js@2'
import { aggregateDays, needsRefresh } from './aggregate.ts'
import type { WhoopCycle, WhoopDayRow, WhoopRecovery, WhoopSleep, WhoopWorkout } from './aggregate.ts'

const WHOOP_AUTH_URL = 'https://api.prod.whoop.com/oauth/oauth2/auth'
const WHOOP_TOKEN_URL = 'https://api.prod.whoop.com/oauth/oauth2/token'
const WHOOP_API = 'https://api.prod.whoop.com/developer/v2'
const SCOPES = 'offline read:recovery read:cycles read:sleep read:workout'
const SYNC_DAYS = 14
const STATE_TTL_MS = 10 * 60_000
const PAGE_LIMIT = 25
const MAX_PAGES = 10

const env = (name: string): string => {
  const v = Deno.env.get(name)
  if (!v) throw new Error(`Missing required secret: ${name}`)
  return v
}

const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false },
})

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

const redirect = (to: string): Response =>
  new Response(null, { status: 302, headers: { ...corsHeaders, Location: to } })

const callbackUrl = (): string => `${env('SUPABASE_URL')}/functions/v1/whoop/callback`

/** Resolve the signed-in user from the request's Supabase JWT, or null. */
const userFrom = async (req: Request): Promise<{ id: string } | null> => {
  const header = req.headers.get('Authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (!token) return null
  const { data, error } = await admin.auth.getUser(token)
  return error || !data.user ? null : { id: data.user.id }
}

interface TokenResponse {
  access_token: string
  refresh_token: string
  expires_in: number
}

const tokenRequest = async (params: Record<string, string>): Promise<TokenResponse> => {
  const res = await fetch(WHOOP_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env('WHOOP_CLIENT_ID'),
      client_secret: env('WHOOP_CLIENT_SECRET'),
      ...params,
    }),
  })
  if (!res.ok) throw new Error(`WHOOP token endpoint: ${res.status} ${await res.text()}`)
  return (await res.json()) as TokenResponse
}

const saveTokens = async (userId: string, t: TokenResponse): Promise<void> => {
  const { error } = await admin.from('whoop_connections').upsert({
    user_id: userId,
    access_token: t.access_token,
    refresh_token: t.refresh_token,
    expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(),
  })
  if (error) throw new Error(error.message)
}

/** Fetch one WHOOP collection since `start`, following nextToken pagination. */
const fetchAll = async <T>(path: string, accessToken: string, start: string): Promise<T[]> => {
  const records: T[] = []
  let nextToken: string | undefined
  for (let page = 0; page < MAX_PAGES; page++) {
    const url = new URL(`${WHOOP_API}${path}`)
    url.searchParams.set('start', start)
    url.searchParams.set('limit', String(PAGE_LIMIT))
    if (nextToken) url.searchParams.set('nextToken', nextToken)
    const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } })
    if (!res.ok) throw new Error(`WHOOP ${path}: ${res.status} ${await res.text()}`)
    const body = (await res.json()) as { records?: T[]; next_token?: string | null }
    records.push(...(body.records ?? []))
    if (!body.next_token) break
    nextToken = body.next_token
  }
  return records
}

// ---- routes ---------------------------------------------------------------

const connect = async (req: Request): Promise<Response> => {
  const user = await userFrom(req)
  if (!user) return json({ error: 'Not signed in' }, 401)

  // Opportunistic cleanup of stale states, then create a fresh one
  await admin
    .from('whoop_oauth_states')
    .delete()
    .lt('created_at', new Date(Date.now() - STATE_TTL_MS).toISOString())
  const state = crypto.randomUUID()
  const { error } = await admin.from('whoop_oauth_states').insert({ state, user_id: user.id })
  if (error) return json({ error: error.message }, 500)

  const url = new URL(WHOOP_AUTH_URL)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('client_id', env('WHOOP_CLIENT_ID'))
  url.searchParams.set('redirect_uri', callbackUrl())
  url.searchParams.set('scope', SCOPES)
  url.searchParams.set('state', state)
  return json({ url: url.toString() })
}

const callback = async (req: Request): Promise<Response> => {
  const app = env('APP_URL')
  const params = new URL(req.url).searchParams
  const code = params.get('code')
  const state = params.get('state')
  if (!code || !state) return redirect(`${app}?whoop=error`)

  const { data: stateRow } = await admin
    .from('whoop_oauth_states')
    .select('user_id, created_at')
    .eq('state', state)
    .maybeSingle()
  if (stateRow) await admin.from('whoop_oauth_states').delete().eq('state', state)
  if (!stateRow || Date.now() - Date.parse(stateRow.created_at) >= STATE_TTL_MS)
    return redirect(`${app}?whoop=error`)

  try {
    const tokens = await tokenRequest({
      grant_type: 'authorization_code',
      code,
      redirect_uri: callbackUrl(),
    })
    await saveTokens(stateRow.user_id, tokens)
    return redirect(`${app}?whoop=connected`)
  } catch (err) {
    console.error('whoop callback:', err)
    return redirect(`${app}?whoop=error`)
  }
}

const sync = async (req: Request): Promise<Response> => {
  const user = await userFrom(req)
  if (!user) return json({ error: 'Not signed in' }, 401)

  const { data: conn, error: connErr } = await admin
    .from('whoop_connections')
    .select('access_token, refresh_token, expires_at')
    .eq('user_id', user.id)
    .maybeSingle()
  if (connErr) return json({ error: connErr.message }, 500)
  if (!conn) return json({ connected: false })

  let accessToken = conn.access_token
  if (needsRefresh(conn.expires_at, Date.now())) {
    try {
      const tokens = await tokenRequest({
        grant_type: 'refresh_token',
        refresh_token: conn.refresh_token,
        scope: 'offline',
      })
      await saveTokens(user.id, tokens)
      accessToken = tokens.access_token
    } catch (err) {
      // Refresh token rejected → the WHOOP grant is gone; user must reconnect
      console.error('whoop refresh:', err)
      await admin.from('whoop_connections').delete().eq('user_id', user.id)
      return json({ connected: false, reason: 'reauth' })
    }
  }

  const start = new Date(Date.now() - SYNC_DAYS * 86_400_000).toISOString()
  try {
    const [cycles, recoveries, sleeps, workouts] = await Promise.all([
      fetchAll<WhoopCycle>('/cycle', accessToken, start),
      fetchAll<WhoopRecovery>('/recovery', accessToken, start),
      fetchAll<WhoopSleep>('/activity/sleep', accessToken, start),
      fetchAll<WhoopWorkout>('/activity/workout', accessToken, start),
    ])
    const days: WhoopDayRow[] = aggregateDays({ cycles, recoveries, sleeps, workouts })
    if (days.length > 0) {
      const { error } = await admin
        .from('whoop_daily')
        .upsert(
          days.map((d) => ({ ...d, user_id: user.id, updated_at: new Date().toISOString() })),
          { onConflict: 'user_id,day' },
        )
      if (error) throw new Error(error.message)
    }
    return json({ connected: true, days })
  } catch (err) {
    console.error('whoop sync:', err)
    return json({ error: 'WHOOP sync failed' }, 502)
  }
}

const disconnect = async (req: Request): Promise<Response> => {
  const user = await userFrom(req)
  if (!user) return json({ error: 'Not signed in' }, 401)

  const { data: conn } = await admin
    .from('whoop_connections')
    .select('access_token')
    .eq('user_id', user.id)
    .maybeSingle()
  if (conn) {
    // Best effort — losing the revoke call still leaves our tokens deleted
    await fetch(`${WHOOP_API}/user/access`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${conn.access_token}` },
    }).catch(() => undefined)
  }
  const { error } = await admin.from('whoop_connections').delete().eq('user_id', user.id)
  if (error) return json({ error: error.message }, 500)
  return json({ ok: true })
}

Deno.serve((req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const route = new URL(req.url).pathname.split('/').pop()
  if (route === 'connect' && req.method === 'POST') return connect(req)
  if (route === 'callback' && req.method === 'GET') return callback(req)
  if (route === 'sync' && req.method === 'POST') return sync(req)
  if (route === 'disconnect' && req.method === 'POST') return disconnect(req)
  return json({ error: 'Not found' }, 404)
})
