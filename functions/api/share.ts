interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>
  run<T = Record<string, unknown>>(): Promise<{ success: boolean; results?: T[] }>
}

interface D1Database {
  prepare(query: string): D1PreparedStatement
}

interface Env {
  DB?: D1Database
}

interface EventContext {
  request: Request
  env: Env
}

type SharePermission = 'view' | 'download' | 'edit'

const VALID_PERMISSIONS: ReadonlySet<string> = new Set<SharePermission>([
  'view',
  'download',
  'edit',
])

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  })
}

function dbMissingResponse(): Response {
  return jsonResponse(
    {
      ok: false,
      error:
        'Banco D1 não vinculado (binding "DB" ausente). Configure [[d1_databases]] no wrangler.toml ou no painel do Cloudflare Pages.',
    },
    503,
  )
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS })
}

export async function onRequestPost(context: EventContext): Promise<Response> {
  const db = context.env.DB
  if (!db) return dbMissingResponse()

  let body: unknown
  try {
    body = await context.request.json()
  } catch {
    return jsonResponse({ ok: false, error: 'JSON inválido no corpo da requisição.' }, 400)
  }

  if (!body || typeof body !== 'object') {
    return jsonResponse({ ok: false, error: 'Corpo da requisição inválido.' }, 400)
  }

  const { boardId, title, permission, payload } = body as {
    boardId?: unknown
    title?: unknown
    permission?: unknown
    payload?: unknown
  }

  if (typeof boardId !== 'string' || !boardId.trim()) {
    return jsonResponse({ ok: false, error: 'Campo "boardId" inválido.' }, 400)
  }

  if (typeof permission !== 'string' || !VALID_PERMISSIONS.has(permission)) {
    return jsonResponse(
      { ok: false, error: 'Permissão inválida. Use "view", "download" ou "edit".' },
      400,
    )
  }

  if (payload === undefined || payload === null) {
    return jsonResponse({ ok: false, error: 'Campo "payload" ausente.' }, 400)
  }

  try {
    const token = crypto.randomUUID().replace(/-/g, '').slice(0, 12)
    const safeTitle = typeof title === 'string' && title.trim() ? title.trim() : 'Board Compartilhado'
    const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload)
    const createdAt = Date.now()

    await db
      .prepare(
        `INSERT INTO shared_boards (token, board_id, title, permission, payload, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(token, boardId.trim(), safeTitle, permission, serialized, createdAt)
      .run()

    return jsonResponse({ ok: true, token }, 200)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao criar link de compartilhamento.'
    return jsonResponse({ ok: false, error: message }, 500)
  }
}

export async function onRequestGet(context: EventContext): Promise<Response> {
  const db = context.env.DB
  if (!db) return dbMissingResponse()

  const token = new URL(context.request.url).searchParams.get('token')?.trim() ?? ''
  if (!token) {
    return jsonResponse({ ok: false, error: 'Parâmetro "token" obrigatório.' }, 400)
  }

  try {
    const row = await db
      .prepare(
        'SELECT token, board_id, title, permission, payload, created_at FROM shared_boards WHERE token = ?',
      )
      .bind(token)
      .first<{
        token: string
        board_id: string
        title: string
        permission: SharePermission
        payload: string
        created_at: number
      }>()

    if (!row) {
      return jsonResponse({ ok: false, error: 'Link de compartilhamento não encontrado.' }, 404)
    }

    let parsedPayload: unknown = row.payload
    try {
      parsedPayload = JSON.parse(row.payload)
    } catch {
      // Preserve raw string if not valid JSON
    }

    return jsonResponse(
      {
        ok: true,
        token: row.token,
        boardId: row.board_id,
        title: row.title,
        permission: row.permission,
        payload: parsedPayload,
      },
      200,
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao carregar board compartilhado.'
    return jsonResponse({ ok: false, error: message }, 500)
  }
}

export async function onRequestPut(context: EventContext): Promise<Response> {
  const db = context.env.DB
  if (!db) return dbMissingResponse()

  const token = new URL(context.request.url).searchParams.get('token')?.trim() ?? ''
  if (!token) {
    return jsonResponse({ ok: false, error: 'Parâmetro "token" obrigatório.' }, 400)
  }

  let body: unknown
  try {
    body = await context.request.json()
  } catch {
    return jsonResponse({ ok: false, error: 'JSON inválido no corpo da requisição.' }, 400)
  }

  const payload =
    body && typeof body === 'object' && 'payload' in body
      ? (body as { payload: unknown }).payload
      : body

  if (payload === undefined || payload === null) {
    return jsonResponse({ ok: false, error: 'Campo "payload" ausente.' }, 400)
  }

  try {
    const existing = await db
      .prepare('SELECT permission FROM shared_boards WHERE token = ?')
      .bind(token)
      .first<{ permission: string }>()

    if (!existing) {
      return jsonResponse({ ok: false, error: 'Link de compartilhamento não encontrado.' }, 404)
    }

    if (existing.permission !== 'edit') {
      return jsonResponse(
        { ok: false, error: 'Este link não possui permissão de edição.' },
        403,
      )
    }

    const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload)
    await db
      .prepare('UPDATE shared_boards SET payload = ? WHERE token = ?')
      .bind(serialized, token)
      .run()

    return jsonResponse({ ok: true, token }, 200)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao atualizar board compartilhado.'
    return jsonResponse({ ok: false, error: message }, 500)
  }
}
