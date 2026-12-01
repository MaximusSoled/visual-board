import { useEffect, useState } from 'react'
import {
  Check,
  Copy,
  Download,
  Eye,
  Link2,
  Loader2,
  Pencil,
  Share2,
  X,
} from 'lucide-react'
import type { SharePermission } from '../../types/board'
import {
  collectBoardSubtreePayload,
  createShareLink,
} from '../../utils/shareClient'

interface ShareModalProps {
  isOpen: boolean
  onClose: () => void
  boardId: string
  boardTitle: string
}

const PERMISSION_OPTIONS: Array<{
  value: SharePermission
  label: string
  description: string
  icon: typeof Eye
}> = [
  {
    value: 'view',
    label: 'Só Visualizar',
    description: 'Bloqueia edição e downloads de mídias e arquivos.',
    icon: Eye,
  },
  {
    value: 'download',
    label: 'Visualizar + Baixar',
    description: 'Permite navegar e baixar vídeos, prints e arquivos.',
    icon: Download,
  },
  {
    value: 'edit',
    label: 'Pode Editar',
    description: 'Permite editar cards, mover nós e salvar alterações.',
    icon: Pencil,
  },
]

export function ShareModal({
  isOpen,
  onClose,
  boardId,
  boardTitle,
}: ShareModalProps) {
  const [permission, setPermission] = useState<SharePermission>('view')
  const [isGenerating, setIsGenerating] = useState(false)
  const [shareUrl, setShareUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    setShareUrl(null)
    setCopied(false)
    setErrorMessage(null)

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, boardId, onClose])

  if (!isOpen) return null

  async function handleGenerate() {
    setIsGenerating(true)
    setErrorMessage(null)
    setCopied(false)
    try {
      const payload = await collectBoardSubtreePayload(boardId)
      const { token } = await createShareLink({
        boardId,
        title: boardTitle || 'Board Compartilhado',
        permission,
        payload,
      })
      setShareUrl(`${window.location.origin}/?share=${token}`)
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Erro ao gerar link de compartilhamento.',
      )
    } finally {
      setIsGenerating(false)
    }
  }

  async function handleCopy() {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2200)
    } catch {
      setErrorMessage('Não foi possível copiar automaticamente.')
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Compartilhar board"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className="no-print fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#141419] border border-white/12 shadow-[0_24px_60px_rgba(0,0,0,0.8)] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center shrink-0">
              <Share2 className="w-4 h-4 text-indigo-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[14px] font-semibold text-zinc-100 truncate">
                Compartilhar Funil / Board
              </h2>
              <p className="text-[11.5px] text-zinc-400 truncate">
                {boardTitle || 'Visual Board'} (inclui sub-boards)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Nível de permissão
            </span>

            <div className="flex flex-col gap-2">
              {PERMISSION_OPTIONS.map((opt) => {
                const Icon = opt.icon
                const active = permission === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setPermission(opt.value)
                      setShareUrl(null)
                      setCopied(false)
                    }}
                    className={`flex items-start gap-3 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-indigo-500/15 border-indigo-400/45 shadow-[0_0_0_1px_rgba(129,140,248,0.2)]'
                        : 'bg-white/[0.025] border-white/[0.08] hover:bg-white/[0.05] hover:border-white/15'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        active
                          ? 'bg-indigo-500/25 text-indigo-200'
                          : 'bg-white/[0.05] text-zinc-400'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] font-medium text-zinc-100">
                        {opt.label}
                      </div>
                      <div className="text-[11px] text-zinc-400 leading-snug mt-0.5">
                        {opt.description}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {errorMessage && (
            <div className="px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-400/30 text-[12px] text-rose-200">
              {errorMessage}
            </div>
          )}

          <button
            type="button"
            disabled={isGenerating}
            onClick={() => void handleGenerate()}
            className="w-full h-10 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 text-white text-[13px] font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-wait"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Gerando link...</span>
              </>
            ) : (
              <>
                <Link2 className="w-4 h-4" />
                <span>Gerar Link de Compartilhamento</span>
              </>
            )}
          </button>

          {shareUrl && (
            <div className="flex flex-col gap-2 pt-2 border-t border-white/[0.08]">
              <span className="text-[11px] font-medium text-emerald-300">
                Link pronto para compartilhar
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-[#0d0d11] border border-white/12 text-[12px] font-mono text-zinc-200 outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className={`h-9 px-3 rounded-lg border text-[12px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                    copied
                      ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                      : 'bg-white/[0.07] hover:bg-white/[0.12] border-white/12 text-zinc-100'
                  }`}
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
