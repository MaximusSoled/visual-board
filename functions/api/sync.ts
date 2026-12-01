interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>
  run<T = Record<string, unknown>>(): Promise<{ success: boolean; results?: T[] }>
}

interface D1Database {
  prepare(query: string): D1PreparedStatement
}

interface R2BucketBinding {
  put: (
    key: string,
    value: string | ArrayBuffer | ReadableStream,
    options?: { httpMetadata?: { contentType?: string } },
  ) => Promise<unknown>
  get: (key: string) => Promise<{ body: ReadableStream; text: () => Promise<string> } | null>
}

interface Env {
  DB?: D1Database
  MEDIA_BUCKET?: R2BucketBinding
}

interface EventContext {
  request: Request
  env: Env
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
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

function getWorkspaceId(request: Request): string {
  const url = new URL(request.url)
  const rawId = (url.searchParams.get('id') || 'default').trim()
  return rawId.slice(0, 128) || 'default'
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS })
}

export async function onRequestGet(context: EventContext): Promise<Response> {
  const db = context.env.DB
  if (!db) {
    return jsonResponse(
      {
        ok: false,
        error:
          'Banco D1 não vinculado (binding "DB" ausente). Configure [[d1_databases]] no wrangler.toml ou no painel do Cloudflare Pages.',
      },
      503,
    )
  }

  try {
    const id = getWorkspaceId(context.request)
    const row = await db
      .prepare('SELECT payload, updated_at FROM workspace_snapshots WHERE id = ?')
      .bind(id)
      .first<{ payload: string; updated_at: number }>()

    if (!row) {
      return jsonResponse({ ok: true, updatedAt: null, payload: null }, 200)
    }

    let parsedPayload: unknown = row.payload
    try {
      parsedPayload = JSON.parse(row.payload)
    } catch {
      // Preserve raw string if not valid JSON
    }

    // If payload is an R2 pointer, stream the JSON directly from R2 (zero JSON.parse/stringify memory overhead!)
    if (
      parsedPayload &&
      typeof parsedPayload === 'object' &&
      (parsedPayload as { storage?: string }).storage === 'r2' &&
      typeof (parsedPayload as { key?: string }).key === 'string' &&
      context.env.MEDIA_BUCKET
    ) {
      const r2Key = (parsedPayload as { key: string }).key
      const obj = await context.env.MEDIA_BUCKET.get(r2Key)
      if (!obj) {
        return jsonResponse({ ok: true, updatedAt: null, payload: null }, 200)
      }
      return new Response(obj.body, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'X-Workspace-Updated-At': String(row.updated_at),
          ...CORS_HEADERS,
        },
      })
    }

    return jsonResponse(
      {
        ok: true,
        updatedAt: row.updated_at,
        payload: parsedPayload,
      },
      200,
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao ler snapshot no D1.'
    return jsonResponse({ ok: false, error: message }, 500)
  }
}

export async function onRequestPost(context: EventContext): Promise<Response> {
  const db = context.env.DB
  if (!db) {
    return jsonResponse(
      {
        ok: false,
        error:
          'Banco D1 não vinculado (binding "DB" ausente). Configure [[d1_databases]] no wrangler.toml ou no painel do Cloudflare Pages.',
      },
      503,
    )
  }

  let bodyText = ''
  try {
    bodyText = await context.request.text()
  } catch {
    return jsonResponse({ ok: false, error: 'Corpo da requisição ilegível.' }, 400)
  }

  let bodyObj: unknown
  try {
    bodyObj = JSON.parse(bodyText)
  } catch {
    return jsonResponse({ ok: false, error: 'JSON inválido.' }, 400)
  }

  const rawPayload =
    bodyObj && typeof bodyObj === 'object' && 'payload' in bodyObj
      ? JSON.stringify((bodyObj as { payload: unknown }).payload)
      : bodyText

  try {
    const id = getWorkspaceId(context.request)
    const updatedAt = Date.now()

    // Store large payloads (> 400 KB) in R2 (up to 5 GB per object) and keep a tiny pointer in D1
    let storedInD1 = rawPayload
    if (context.env.MEDIA_BUCKET && rawPayload.length > 400_000) {
      const r2Key = `sync/${id}.json`
      await context.env.MEDIA_BUCKET.put(r2Key, rawPayload, {
        httpMetadata: { contentType: 'application/json; charset=utf-8' },
      })
      storedInD1 = JSON.stringify({ storage: 'r2', key: r2Key, updatedAt })
    }

    await db
      .prepare(
        `INSERT INTO workspace_snapshots (id, payload, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           payload = excluded.payload,
           updated_at = excluded.updated_at`,
      )
      .bind(id, storedInD1, updatedAt)
      .run()

    return jsonResponse(
      {
        ok: true,
        updatedAt,
        message: 'Workspace sincronizado com Cloudflare D1 + R2.',
      },
      200,
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao salvar snapshot no D1.'
    return jsonResponse({ ok: false, error: message }, 500)
  }
}
