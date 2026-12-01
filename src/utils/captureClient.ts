export interface CaptureHealthResponse {
  ok: boolean
  capabilities: {
    playwright: boolean
    ytdlp: boolean
    ffmpeg: boolean
    r2?: boolean
  }
}

export interface R2ConfigPayload {
  accountId: string
  accessKeyId: string
  secretAccessKey: string
  bucketName: string
  publicUrl: string
}

export interface CaptureVslResult {
  status: 'downloaded' | 'detected' | 'none' | 'error'
  streamUrl?: string
  downloadUrl?: string
  fileName?: string
  message?: string
}

export interface CapturePageResponse {
  ok: boolean
  url: string
  title: string
  metaDescription: string
  screenshotDataUrl: string
  screenshotMobileDataUrl?: string
  snapshotUrl?: string
  checkoutUrl?: string
  checkoutOffer?: {
    productName?: string
    productPrice?: string
    orderBumpName?: string
    orderBumpPrice?: string
  }
  vsl: CaptureVslResult
  error?: string
}

export interface AdLibraryCreativeItem {
  id: string
  rank: number
  libraryId: string
  duplicateCount: number
  daysOnline: number
  startedAtText: string
  adText: string
  pageName: string
  mediaType?: 'video' | 'image'
  ctaUrl?: string
  originalFileName: string
  fileName: string
  downloadUrl: string
  imageUrl?: string
  sourceVideoUrl?: string
  sourceMediaUrl?: string
}

export type CapturedAdVideo = AdLibraryCreativeItem

export interface AdLibraryFunnelGroup {
  funnelIndex: number
  funnelKey: string
  funnelUrl: string | null
  funnelDomain: string
  totalActiveCopies: number
  creatives: AdLibraryCreativeItem[]
}

export interface CaptureAdLibraryResponse {
  ok: boolean
  advertiserName: string
  totalAdsFound: number
  uniqueVideos: AdLibraryCreativeItem[]
  uniqueCreatives?: AdLibraryCreativeItem[]
  funnels?: AdLibraryFunnelGroup[]
  error?: string
}

export interface CaptureQuizResponse {
  ok: boolean
  title: string
  mobileScreenshots: string[]
  desktopScreenshots: string[]
  snapshotUrl?: string
  checkoutUrl?: string
  stepsCount: number
  vsl?: CapturePageResponse['vsl']
  error?: string
}

const TRACKING_QUERY_PARAMS = new Set([
  'fbclid',
  'gclid',
  'ref',
  'src',
  'sck',
  'xcod',
  'mc_cid',
  'mc_eid',
  'igshid',
])

export function normalizeFunnelUrl(rawUrl?: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return ''
  try {
    const parsed = new URL(rawUrl.trim())
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return ''
    for (const key of Array.from(parsed.searchParams.keys())) {
      const lowerKey = key.toLowerCase()
      if (lowerKey.startsWith('utm_') || TRACKING_QUERY_PARAMS.has(lowerKey)) {
        parsed.searchParams.delete(key)
      }
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '')
    const searchStr = parsed.searchParams.toString()
    return `${parsed.origin}${cleanPath}${searchStr ? `?${searchStr}` : ''}`
  } catch {
    return ''
  }
}

export function isQuizUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false
  try {
    const parsed = new URL(rawUrl.trim())
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
    const target = `${parsed.hostname}${parsed.pathname}`.toLowerCase()
    return /quiz|inlead|typeform|xquiz|cakto|perspective/i.test(target)
  } catch {
    return false
  }
}

export function isAdLibraryUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false
  try {
    const parsed = new URL(rawUrl.trim())
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
    const host = parsed.hostname.toLowerCase()
    const pathname = parsed.pathname.toLowerCase()
    return (
      (host === 'facebook.com' ||
        host.endsWith('.facebook.com') ||
        host === 'meta.com' ||
        host.endsWith('.meta.com')) &&
      pathname.includes('/ads/library')
    )
  } catch {
    return false
  }
}

export const CAPTURE_API_STORAGE_KEY = 'visual_board_capture_api'
const LOCAL_CAPTURE_API_URL = 'http://localhost:5174/api/capture'

let cachedAutoBase: { base: string; checkedAt: number } | null = null

async function isLocalCaptureAlive(): Promise<boolean> {
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 900)
    const res = await fetch(`${LOCAL_CAPTURE_API_URL}/health`, {
      method: 'GET',
      signal: controller.signal,
    })
    clearTimeout(timer)
    if (!res.ok) return false
    const data = (await res.json()) as { ok?: boolean }
    return Boolean(data?.ok)
  } catch {
    return false
  }
}

export async function resolveCaptureApiBase(): Promise<string> {
  try {
    const custom = localStorage.getItem(CAPTURE_API_STORAGE_KEY)?.trim()
    if (custom) {
      return custom.replace(/\/+$/, '')
    }
  } catch {
    // Ignore storage access errors
  }

  const now = Date.now()
  if (cachedAutoBase && now - cachedAutoBase.checkedAt < 10_000) {
    return cachedAutoBase.base
  }

  if (await isLocalCaptureAlive()) {
    cachedAutoBase = { base: LOCAL_CAPTURE_API_URL, checkedAt: now }
    return LOCAL_CAPTURE_API_URL
  }

  const envBase =
    import.meta.env.VITE_CAPTURE_API_URL?.trim().replace(/\/+$/, '') || '/api/capture'
  cachedAutoBase = { base: envBase, checkedAt: now }
  return envBase
}

export function getCaptureApiBase(): string {
  try {
    const custom = localStorage.getItem(CAPTURE_API_STORAGE_KEY)?.trim()
    if (custom) {
      return custom.replace(/\/+$/, '')
    }
  } catch {
    // Ignore storage access errors
  }
  if (cachedAutoBase) {
    return cachedAutoBase.base
  }
  return import.meta.env.VITE_CAPTURE_API_URL?.trim().replace(/\/+$/, '') || '/api/capture'
}

/**
 * Resolves a returned `/api/capture/file/<name>` URL against a custom capture server origin
 * when running on a static host (e.g. Cloudflare Pages) pointing to a remote/local capture server.
 */
export function resolveCaptureFileUrl(downloadUrl: string): string {
  if (!downloadUrl) return ''
  if (downloadUrl.startsWith('http://') || downloadUrl.startsWith('https://')) {
    return downloadUrl
  }
  const base = getCaptureApiBase()
  if (base.startsWith('http://') || base.startsWith('https://')) {
    try {
      const origin = new URL(base).origin
      return `${origin}${downloadUrl.startsWith('/') ? '' : '/'}${downloadUrl}`
    } catch {
      return downloadUrl
    }
  }
  return downloadUrl
}

export async function checkCaptureHealth(): Promise<CaptureHealthResponse> {
  const base = await resolveCaptureApiBase()
  const response = await fetch(`${base}/health`, { method: 'GET' })
  if (!response.ok) {
    throw new Error(`Servidor de captura indisponível (HTTP ${response.status}).`)
  }
  return (await response.json()) as CaptureHealthResponse
}

export async function capturePage(
  url: string,
  downloadVsl = true,
): Promise<CapturePageResponse> {
  const base = await resolveCaptureApiBase()
  let response: Response
  try {
    response = await fetch(`${base}/page`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, downloadVsl }),
    })
  } catch {
    throw new Error(
      'Servidor de captura offline. Rode "npm run dev" localmente ou configure visual_board_capture_api.',
    )
  }

  const contentType = response.headers.get('content-type') || ''
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Servidor de captura offline (modo estático). Rode "npm run dev" localmente ou configure visual_board_capture_api.',
    )
  }

  const payload = (await response.json()) as CapturePageResponse
  if (!response.ok || !payload.ok) {
    throw new Error(payload.error || `Falha na captura (HTTP ${response.status}).`)
  }

  return payload
}

export async function captureAdLibrary(
  url: string,
  maxScrolls = 5,
): Promise<CaptureAdLibraryResponse> {
  const base = await resolveCaptureApiBase()
  let response: Response
  try {
    response = await fetch(`${base}/ad-library`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, maxScrolls }),
    })
  } catch {
    throw new Error(
      'Servidor de captura offline. Rode "npm run dev" localmente ou configure visual_board_capture_api.',
    )
  }

  const contentType = response.headers.get('content-type') || ''
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Servidor de captura offline (modo estático). Rode "npm run dev" localmente ou configure visual_board_capture_api.',
    )
  }

  const payload = (await response.json()) as CaptureAdLibraryResponse
  if (!response.ok || !payload.ok) {
    throw new Error(
      payload.error || `Falha na extração da Biblioteca de Anúncios (HTTP ${response.status}).`,
    )
  }

  const normalizedCreatives = payload.uniqueCreatives ?? payload.uniqueVideos ?? []
  return {
    ...payload,
    uniqueCreatives: normalizedCreatives,
    uniqueVideos: normalizedCreatives,
  }
}

export async function captureQuiz(
  url: string,
  maxSteps = 120,
): Promise<CaptureQuizResponse> {
  const base = await resolveCaptureApiBase()
  let startRes: Response
  try {
    startRes = await fetch(`${base}/quiz/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, maxSteps }),
    })
  } catch {
    throw new Error(
      'Servidor de captura offline. Rode "npm run dev" localmente ou configure visual_board_capture_api.',
    )
  }

  if (startRes.status === 404) {
    // Fallback for older capture-server versions without /quiz/start
    const legacyRes = await fetch(`${base}/quiz`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, maxSteps }),
    })
    const legacyCt = legacyRes.headers.get('content-type') || ''
    if (!legacyCt.includes('application/json')) {
      throw new Error(
        'Servidor de captura offline (modo estático). Rode "npm run dev" localmente ou configure visual_board_capture_api.',
      )
    }
    const legacyPayload = (await legacyRes.json()) as CaptureQuizResponse
    if (!legacyRes.ok || !legacyPayload.ok) {
      throw new Error(
        legacyPayload.error || `Falha na captura do quiz (HTTP ${legacyRes.status}).`,
      )
    }
    return legacyPayload
  }

  const startCt = startRes.headers.get('content-type') || ''
  if (!startCt.includes('application/json')) {
    throw new Error(
      'Servidor de captura offline (modo estático). Rode "npm run dev" localmente ou configure visual_board_capture_api.',
    )
  }

  const startPayload = (await startRes.json()) as {
    ok: boolean
    jobId?: string
    error?: string
  }
  if (!startRes.ok || !startPayload.ok || !startPayload.jobId) {
    throw new Error(
      startPayload.error || `Falha ao iniciar captura do quiz (HTTP ${startRes.status}).`,
    )
  }

  const pollDeadline = Date.now() + 210_000
  while (Date.now() < pollDeadline) {
    await new Promise((r) => setTimeout(r, 2000))
    const statusRes = await fetch(
      `${base}/quiz/status?id=${encodeURIComponent(startPayload.jobId)}`,
    )
    const statusCt = statusRes.headers.get('content-type') || ''
    if (!statusCt.includes('application/json')) continue

    const statusPayload = (await statusRes.json()) as CaptureQuizResponse & {
      status?: 'running' | 'done' | 'error'
    }
    if (statusPayload.status === 'running') continue
    if (!statusRes.ok || !statusPayload.ok || statusPayload.status === 'error') {
      throw new Error(
        statusPayload.error || `Falha na captura do quiz (HTTP ${statusRes.status}).`,
      )
    }
    return statusPayload
  }

  throw new Error('Tempo limite excedido ao capturar o quiz completo.')
}

export async function saveCaptureConfig(
  r2Config: R2ConfigPayload,
): Promise<{ ok: boolean; message?: string }> {
  const base = getCaptureApiBase()
  let response: Response
  try {
    response = await fetch(`${base}/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(r2Config),
    })
  } catch {
    throw new Error(
      'Servidor de captura offline. Verifique a URL configurada ou rode "npm run dev" localmente.',
    )
  }

  const contentType = response.headers.get('content-type') || ''
  if (!contentType.includes('application/json')) {
    throw new Error(
      `Servidor de captura não respondeu JSON válido (HTTP ${response.status}).`,
    )
  }

  const payload = (await response.json()) as {
    ok?: boolean
    error?: string
    message?: string
  }
  if (!response.ok || payload.ok === false) {
    throw new Error(
      payload.error || `Falha ao salvar configuração R2 (HTTP ${response.status}).`,
    )
  }

  return {
    ok: true,
    message: payload.message || 'Configuração Cloudflare R2 salva no servidor.',
  }
}
