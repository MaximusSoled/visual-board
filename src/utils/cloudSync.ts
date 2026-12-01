import { exportWorkspaceJson, importWorkspaceJson } from '../db/boardDb'

export interface CloudSyncResult {
  ok: boolean
  message: string
  syncedAt?: number
}

const LOCAL_D1_UNAVAILABLE_MSG =
  'Sincronização D1 indisponível localmente (endpoint /api/sync requer Cloudflare Pages + Wrangler D1).'

export const D1_LAST_SYNC_KEY = 'vb_last_d1_sync'

function recordLastSync(ts: number) {
  try {
    localStorage.setItem(D1_LAST_SYNC_KEY, String(ts))
  } catch {
    // ignore storage errors
  }
}

export function getLastSyncTimestamp(): number {
  try {
    return Number(localStorage.getItem(D1_LAST_SYNC_KEY) || 0)
  } catch {
    return 0
  }
}

export async function pushToCloudD1(): Promise<CloudSyncResult> {
  const payload = await exportWorkspaceJson()

  let response: Response
  try {
    response = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (response.status === 404 || response.status === 405) {
      // On localhost dev server, relay through local capture-server to Cloudflare Pages D1
      response = await fetch('/api/capture/sync-to-cloud', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload }),
      })
    }
  } catch {
    return {
      ok: false,
      message: LOCAL_D1_UNAVAILABLE_MSG,
    }
  }

  if (response.status === 404 || response.status === 503) {
    return {
      ok: false,
      message: LOCAL_D1_UNAVAILABLE_MSG,
    }
  }

  const contentType = response.headers.get('content-type') || ''
  if (!contentType.includes('application/json')) {
    return {
      ok: false,
      message: LOCAL_D1_UNAVAILABLE_MSG,
    }
  }

  try {
    const data = (await response.json()) as {
      ok?: boolean
      error?: string
      message?: string
      syncedAt?: number
    }
    if (!response.ok || data.ok === false) {
      return {
        ok: false,
        message:
          data.error || `Falha ao enviar para nuvem (HTTP ${response.status}).`,
      }
    }
    const syncedAt = data.syncedAt ?? Date.now()
    recordLastSync(syncedAt)
    return {
      ok: true,
      message: data.message || 'Workspace sincronizado com Cloudflare D1.',
      syncedAt,
    }
  } catch {
    return {
      ok: false,
      message: `Resposta inválida do servidor (HTTP ${response.status}).`,
    }
  }
}

export async function pullFromCloudD1(): Promise<CloudSyncResult> {
  let response: Response
  try {
    response = await fetch('/api/sync', { method: 'GET' })
  } catch {
    return {
      ok: false,
      message: LOCAL_D1_UNAVAILABLE_MSG,
    }
  }

  if (response.status === 404 || response.status === 503) {
    return {
      ok: false,
      message: LOCAL_D1_UNAVAILABLE_MSG,
    }
  }

  const contentType = response.headers.get('content-type') || ''
  if (!contentType.includes('application/json')) {
    return {
      ok: false,
      message: LOCAL_D1_UNAVAILABLE_MSG,
    }
  }

  let parsed: unknown
  try {
    parsed = await response.json()
  } catch {
    return {
      ok: false,
      message: `Resposta inválida do servidor (HTTP ${response.status}).`,
    }
  }

  if (!response.ok) {
    const errMsg =
      parsed &&
      typeof parsed === 'object' &&
      'error' in parsed &&
      typeof (parsed as { error?: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : `Falha ao baixar da nuvem (HTTP ${response.status}).`
    return { ok: false, message: errMsg }
  }

  const envelope = parsed as Record<string, unknown> | null
  if (envelope && envelope.ok === false) {
    return {
      ok: false,
      message:
        typeof envelope.error === 'string'
          ? envelope.error
          : 'Nenhum backup encontrado na nuvem.',
    }
  }

  const workspacePayload =
    envelope && 'payload' in envelope && envelope.payload
      ? envelope.payload
      : envelope && 'workspace' in envelope && envelope.workspace
        ? envelope.workspace
        : envelope && 'data' in envelope && envelope.data
          ? envelope.data
          : parsed

  try {
    await importWorkspaceJson(workspacePayload)
    const headerTs = Number(response.headers.get('x-workspace-updated-at') || 0)
    const remoteTs =
      envelope && typeof envelope.updatedAt === 'number'
        ? envelope.updatedAt
        : headerTs > 0
          ? headerTs
          : Date.now()
    recordLastSync(remoteTs)
    return {
      ok: true,
      message: 'Workspace restaurado da nuvem (Cloudflare D1).',
      syncedAt: remoteTs,
    }
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : 'Falha ao importar dados recebidos da nuvem.',
    }
  }
}

export async function pullFromCloudD1IfNewer(): Promise<boolean> {
  try {
    const response = await fetch('/api/sync', { method: 'GET' })
    if (!response.ok) return false
    const contentType = response.headers.get('content-type') || ''
    if (!contentType.includes('application/json')) return false
    const envelope = (await response.json()) as Record<string, unknown> | null
    if (!envelope || envelope.ok === false) return false

    const headerTs = Number(response.headers.get('x-workspace-updated-at') || 0)
    const remoteTs =
      typeof envelope.updatedAt === 'number' ? envelope.updatedAt : headerTs
    const localTs = getLastSyncTimestamp()
    if (localTs > 0 && remoteTs > 0 && remoteTs <= localTs) {
      return false
    }

    const workspacePayload =
      'payload' in envelope && envelope.payload
        ? envelope.payload
        : 'workspace' in envelope && envelope.workspace
          ? envelope.workspace
          : 'data' in envelope && envelope.data
            ? envelope.data
            : envelope
    await importWorkspaceJson(workspacePayload)
    recordLastSync(remoteTs || Date.now())
    return true
  } catch {
    return false
  }
}
