import { useCallback, useEffect, useState } from 'react'
import {
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Database,
  Loader2,
  RefreshCw,
  Server,
  Settings,
  X,
  XCircle,
} from 'lucide-react'
import {
  CAPTURE_API_STORAGE_KEY,
  checkCaptureHealth,
  type CaptureHealthResponse,
} from '../../utils/captureClient'
import { pullFromCloudD1, pushToCloudD1 } from '../../utils/cloudSync'

interface SettingsModalProps {
  isOpen: boolean
  onClose: () => void
  onCloudPulled: () => Promise<void>
}

interface StatusFeedback {
  type: 'success' | 'error'
  message: string
}

export function SettingsModal({
  isOpen,
  onClose,
  onCloudPulled,
}: SettingsModalProps) {
  const [captureUrl, setCaptureUrl] = useState(() => {
    try {
      return localStorage.getItem(CAPTURE_API_STORAGE_KEY) ?? ''
    } catch {
      return ''
    }
  })
  const [health, setHealth] = useState<CaptureHealthResponse | null>(null)
  const [healthError, setHealthError] = useState<string | null>(null)
  const [isCheckingHealth, setIsCheckingHealth] = useState(false)

  const [isSyncingD1, setIsSyncingD1] = useState<'push' | 'pull' | null>(null)
  const [d1Feedback, setD1Feedback] = useState<StatusFeedback | null>(null)

  const refreshHealth = useCallback(async () => {
    setIsCheckingHealth(true)
    setHealthError(null)
    try {
      const res = await checkCaptureHealth()
      setHealth(res)
    } catch (err) {
      setHealth(null)
      setHealthError(
        err instanceof Error
          ? err.message
          : 'Servidor de captura indisponível.',
      )
    } finally {
      setIsCheckingHealth(false)
    }
  }, [])

  useEffect(() => {
    if (!isOpen) return
    void refreshHealth()
  }, [isOpen, refreshHealth])

  useEffect(() => {
    if (!isOpen) return
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  function handleCaptureUrlChange(value: string) {
    setCaptureUrl(value)
    try {
      const trimmed = value.trim()
      if (trimmed) {
        localStorage.setItem(CAPTURE_API_STORAGE_KEY, trimmed)
      } else {
        localStorage.removeItem(CAPTURE_API_STORAGE_KEY)
      }
    } catch {
      // ignore storage errors
    }
  }

  async function handlePushD1() {
    setIsSyncingD1('push')
    setD1Feedback(null)
    try {
      const res = await pushToCloudD1()
      setD1Feedback({
        type: res.ok ? 'success' : 'error',
        message: res.message,
      })
    } finally {
      setIsSyncingD1(null)
    }
  }

  async function handlePullD1() {
    setIsSyncingD1('pull')
    setD1Feedback(null)
    try {
      const res = await pullFromCloudD1()
      if (res.ok) {
        await onCloudPulled()
      }
      setD1Feedback({
        type: res.ok ? 'success' : 'error',
        message: res.message,
      })
    } finally {
      setIsSyncingD1(null)
    }
  }

  const capabilities = health?.capabilities
  const statusBadges: Array<{ label: string; active: boolean | undefined }> = [
    { label: 'Playwright', active: capabilities?.playwright },
    { label: 'yt-dlp', active: capabilities?.ytdlp },
    { label: 'FFmpeg', active: capabilities?.ffmpeg },
    { label: 'Cloudflare R2', active: capabilities?.r2 },
  ]

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Configurações do Workspace"
        className="w-full max-w-2xl bg-[#131318] border border-white/12 rounded-2xl shadow-[0_24px_70px_rgba(0,0,0,0.8)] overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center text-indigo-300">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[14px] font-semibold text-zinc-100">
                Configurações & Nuvem
              </h2>
              <p className="text-[11.5px] text-zinc-400">
                Servidor de captura, armazenamento R2 e sincronização D1.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar configurações"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 flex flex-col gap-5 max-h-[75vh] overflow-y-auto note-textarea">
          {/* 1. Servidor de Captura URL */}
          <section className="rounded-xl bg-white/[0.025] border border-white/[0.08] p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-indigo-300" />
                <h3 className="text-[13px] font-semibold text-zinc-100">
                  Servidor de Captura URL
                </h3>
              </div>
              <button
                type="button"
                onClick={() => void refreshHealth()}
                disabled={isCheckingHealth}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-[11px] font-medium text-zinc-300 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3 h-3 ${isCheckingHealth ? 'animate-spin' : ''}`}
                />
                Verificar status
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <input
                type="url"
                value={captureUrl}
                onChange={(e) => handleCaptureUrlChange(e.target.value)}
                placeholder="/api/capture (padrão local) ou https://seu-servidor.trycloudflare.com/api/capture"
                className="w-full rounded-lg bg-[#0d0d10] border border-white/[0.1] focus:border-indigo-400/50 px-3 py-2 text-[12px] text-zinc-100 placeholder:text-zinc-600 outline-none font-mono"
              />
              <p className="text-[11px] text-zinc-500">
                Salvo automaticamente em{' '}
                <code className="text-zinc-400">localStorage</code> (
                <code className="text-zinc-400">{CAPTURE_API_STORAGE_KEY}</code>
                ). Deixe vazio para usar <code className="text-zinc-400">/api/capture</code>.
              </p>
            </div>

            {/* Live Health Badges */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {statusBadges.map((badge) => {
                const active = Boolean(badge.active)
                return (
                  <span
                    key={badge.label}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium ${
                      health
                        ? active
                          ? 'bg-emerald-500/12 border-emerald-400/30 text-emerald-300'
                          : 'bg-zinc-800/70 border-white/10 text-zinc-400'
                        : 'bg-rose-500/10 border-rose-400/20 text-rose-300/80'
                    }`}
                  >
                    {health && active ? (
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <XCircle className="w-3 h-3 opacity-70" />
                    )}
                    {badge.label}
                  </span>
                )
              })}
            </div>

            {healthError && (
              <p className="text-[11px] text-rose-300/90 bg-rose-500/10 border border-rose-400/20 rounded-lg px-3 py-1.5">
                {healthError}
              </p>
            )}
          </section>

          {/* 2. Cloudflare D1 */}
          <section className="rounded-xl bg-white/[0.025] border border-white/[0.08] p-4 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-300" />
              <div>
                <h3 className="text-[13px] font-semibold text-zinc-100">
                  Cloudflare D1 (Sincronizar Boards)
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Sincronize todo o workspace (boards, cartões e conexões) com o banco D1.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handlePushD1()}
                disabled={isSyncingD1 !== null}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-[12px] font-medium text-emerald-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSyncingD1 === 'push' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CloudUpload className="w-3.5 h-3.5" />
                )}
                Enviar para Nuvem (Push)
              </button>

              <button
                type="button"
                onClick={() => void handlePullD1()}
                disabled={isSyncingD1 !== null}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/12 text-[12px] font-medium text-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSyncingD1 === 'pull' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CloudDownload className="w-3.5 h-3.5" />
                )}
                Baixar da Nuvem (Pull)
              </button>
            </div>

            {d1Feedback && (
              <p
                className={`text-[11.5px] rounded-lg px-3 py-1.5 border ${
                  d1Feedback.type === 'success'
                    ? 'bg-emerald-500/10 border-emerald-400/25 text-emerald-300'
                    : 'bg-amber-500/10 border-amber-400/25 text-amber-200'
                }`}
              >
                {d1Feedback.message}
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
