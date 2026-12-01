import { memo, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Handle, Position, useViewport, type NodeProps } from '@xyflow/react'
import {
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileVideo,
  GitBranch,
  GripHorizontal,
  Image as ImageIcon,
  Maximize2,
  Trash2,
  X,
} from 'lucide-react'
import { HANDLE_CLASS } from '../../constants/accents'
import { useBoardActions } from '../../context/BoardActionsContext'
import type { AdCreativeNode } from '../../types/board'
import { resolveCaptureFileUrl } from '../../utils/captureClient'

function extractDomain(rawUrl?: string): string {
  if (!rawUrl) return ''
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '')
  } catch {
    return rawUrl
  }
}

function normalizeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`
  try {
    const parsed = new URL(withProtocol)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href
    }
    return null
  } catch {
    return null
  }
}

function AdCreativeCardComponent({ id, data, selected }: NodeProps<AdCreativeNode>) {
  const {
    updateNodeData,
    deleteNode,
    mapAdLandingPage,
    openFunnelStoryboard,
    canEdit,
    canDownload,
  } = useBoardActions()
  const isZoomedOut = useViewport().zoom < 0.48
  const [copyExpanded, setCopyExpanded] = useState(false)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [showLpInput, setShowLpInput] = useState(false)
  const [lpDraft, setLpDraft] = useState('')

  const isImage = data.mediaType === 'image'
  const resolvedVideoUrl = resolveCaptureFileUrl(data.videoUrl)
  const resolvedImageUrl = resolveCaptureFileUrl(data.imageUrl || data.videoUrl)
  const activeMediaUrl = isImage ? resolvedImageUrl : resolvedVideoUrl

  const downloadHref = activeMediaUrl
    ? `${activeMediaUrl}${activeMediaUrl.includes('?') ? '&' : '?'}download=1`
    : ''

  const ctaDomain = extractDomain(data.ctaUrl)

  useEffect(() => {
    if (!lightboxOpen) return
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        setLightboxOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [lightboxOpen])

  function handleMapLpClick() {
    if (data.ctaUrl) {
      mapAdLandingPage?.(data.ctaUrl, id)
      return
    }
    setLpDraft('')
    setShowLpInput((prev) => !prev)
  }

  function handleConfirmLpInput(e: React.FormEvent) {
    e.preventDefault()
    const normalized = normalizeHttpUrl(lpDraft)
    if (!normalized) return
    updateNodeData(id, { ctaUrl: normalized })
    mapAdLandingPage?.(normalized, id)
    setShowLpInput(false)
    setLpDraft('')
  }

  const isTopWinner = data.rank <= 3
  const rankBadgeClass =
    data.rank === 1
      ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
      : isTopWinner
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
        : 'bg-white/[0.06] text-zinc-300 border-white/15'

  const duplicatesClass =
    data.duplicateCount >= 2
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
      : 'bg-amber-500/12 text-amber-200 border-amber-400/25'

  return (
    <div
      className={`group relative w-[310px] rounded-2xl bg-[#141416] border transition-all duration-150 ${
        selected
          ? 'border-indigo-400/60 ring-2 ring-indigo-500/20 shadow-[0_14px_38px_rgba(0,0,0,0.65)]'
          : 'border-white/[0.08] hover:border-white/[0.15] shadow-[0_10px_30px_rgba(0,0,0,0.5)]'
      }`}
    >
      <Handle
        type="target"
        position={Position.Top}
        id="top"
        className={HANDLE_CLASS}
      />
      <Handle
        type="source"
        position={Position.Right}
        id="right"
        className={HANDLE_CLASS}
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom"
        className={HANDLE_CLASS}
      />
      <Handle
        type="target"
        position={Position.Left}
        id="left"
        className={HANDLE_CLASS}
      />

      {/* Drag Header */}
      <div className="note-drag-handle flex items-center justify-between gap-2 px-3 py-2.5 border-b border-white/[0.06] cursor-grab active:cursor-grabbing">
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
          <span
            className={`inline-flex items-center px-1.5 py-0.5 rounded-md border text-[10.5px] font-semibold tracking-tight shrink-0 ${rankBadgeClass}`}
          >
            #{data.rank}
          </span>
          <span
            className="text-[12px] font-medium text-zinc-200 truncate"
            title={data.advertiserName}
          >
            {data.advertiserName || 'Anunciante'}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {openFunnelStoryboard && (
            <button
              type="button"
              onClick={() => openFunnelStoryboard(id)}
              className={`nodrag inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10.5px] font-medium text-indigo-200 hover:bg-indigo-500/15 border border-indigo-400/20 transition-opacity cursor-pointer ${
                selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
              }`}
              title="Ver jornada completa do funil"
            >
              <GitBranch className="w-3 h-3" />
              Jornada
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => deleteNode(id)}
              className={`nodrag p-1 rounded-md text-zinc-500 hover:text-rose-300 hover:bg-rose-500/10 transition-opacity cursor-pointer shrink-0 ${
                selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
              }`}
              title="Remover criativo"
              aria-label="Remover criativo"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {isZoomedOut ? (
        <div className="p-4 space-y-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
            Criativo #{data.rank}
          </div>
          <div className="text-lg font-bold text-zinc-100 leading-snug line-clamp-2">
            {data.advertiserName || 'Anunciante'}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums">
            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/25 text-amber-200">
              {data.duplicateCount >= 2 ? `${data.duplicateCount}x ativos` : '1 ativo'}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/25 text-sky-200">
              {data.daysOnline}d online
            </span>
          </div>
        </div>
      ) : (
      /* Body */
      <div className="p-3.5 space-y-2.5">
        {/* Winner Metrics Strip */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold tabular-nums ${duplicatesClass}`}
          >
            {data.duplicateCount >= 2
              ? `🔥 ${data.duplicateCount}x ativos`
              : '1 ativo'}
          </span>

          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-sky-400/25 bg-sky-500/12 text-sky-100 text-[11px] font-semibold tabular-nums"
            title={data.startedAtText || undefined}
          >
            ⏱ {data.daysOnline}d online
          </span>

          {data.libraryId && (
            <span className="ml-auto text-[10px] font-mono text-zinc-500">
              ID {data.libraryId}
            </span>
          )}
        </div>

        {data.startedAtText && (
          <p className="text-[10.5px] text-zinc-400 leading-tight px-0.5">
            {data.startedAtText}
          </p>
        )}

        {/* Embedded Media (Video or Image) */}
        {isImage ? (
          resolvedImageUrl ? (
            <div className="nodrag relative group/img">
              <img
                src={resolvedImageUrl}
                alt={data.advertiserName ? `Criativo ${data.advertiserName}` : 'Criativo do anúncio'}
                draggable={false}
                onContextMenu={!canDownload ? (e) => e.preventDefault() : undefined}
                onClick={() => setLightboxOpen(true)}
                className="w-full max-h-[260px] object-contain rounded-lg bg-black/60 border border-white/[0.06] cursor-zoom-in"
              />
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                title="Ampliar imagem"
                aria-label="Ampliar imagem"
                className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/70 hover:bg-black/90 text-zinc-200 border border-white/15 shadow-lg opacity-0 group-hover/img:opacity-100 transition-opacity duration-150 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="w-full h-28 rounded-lg bg-black/50 border border-white/[0.06] flex items-center justify-center text-[11px] text-zinc-500">
              Imagem indisponível
            </div>
          )
        ) : resolvedVideoUrl ? (
          <video
            src={resolvedVideoUrl}
            controls
            preload="metadata"
            controlsList={!canDownload ? 'nodownload noplaybackrate' : undefined}
            disablePictureInPicture={!canDownload}
            onContextMenu={!canDownload ? (e) => e.preventDefault() : undefined}
            className="nodrag w-full max-h-[260px] rounded-lg bg-black border border-white/[0.06]"
          />
        ) : (
          <div className="w-full h-28 rounded-lg bg-black/50 border border-white/[0.06] flex items-center justify-center text-[11px] text-zinc-500">
            Vídeo indisponível
          </div>
        )}

        {/* File name & Download */}
        <div className="nodrag flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] border border-white/[0.06] px-2.5 py-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            {isImage ? (
              <ImageIcon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            ) : (
              <FileVideo className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            )}
            <span
              className="text-[10.5px] text-zinc-300 font-mono truncate"
              title={data.fileName}
            >
              {data.fileName || (isImage ? 'criativo.jpg' : 'criativo.mp4')}
            </span>
          </div>

          {canDownload && downloadHref && (
            <a
              href={downloadHref}
              download={data.fileName || (isImage ? 'criativo.jpg' : 'criativo.mp4')}
              className="inline-flex items-center gap-1 h-6 px-2 rounded-md bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/30 text-indigo-200 text-[10.5px] font-medium transition-colors shrink-0"
              title={isImage ? 'Baixar imagem' : 'Baixar vídeo em .mp4'}
            >
              <Download className="w-3 h-3" />
              {isImage ? 'Baixar' : 'Baixar .mp4'}
            </a>
          )}
        </div>

        {/* CTA URL & Mapear LP */}
        <div className="nodrag flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.025] border border-white/[0.06] px-2.5 py-1.5">
            {data.ctaUrl ? (
              <a
                href={data.ctaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 min-w-0 text-[10.5px] text-zinc-300 hover:text-indigo-300 transition-colors truncate"
                title={data.ctaUrl}
              >
                <ExternalLink className="w-3 h-3 text-zinc-500 shrink-0" />
                <span className="truncate">{ctaDomain}</span>
              </a>
            ) : (
              <span className="text-[10.5px] text-zinc-500 truncate">
                LP não detectada
              </span>
            )}

            {canEdit && (
              <button
                type="button"
                onClick={handleMapLpClick}
                className="inline-flex items-center gap-1 h-6 px-2 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-200 text-[10.5px] font-medium transition-colors shrink-0 cursor-pointer"
                title={
                  data.ctaUrl
                    ? `Mapear Landing Page (${ctaDomain})`
                    : 'Informar URL e mapear Landing Page'
                }
              >
                <GitBranch className="w-3 h-3" />
                Mapear LP
              </button>
            )}
          </div>

          {canEdit && showLpInput && !data.ctaUrl && (
            <form
              onSubmit={handleConfirmLpInput}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={lpDraft}
                onChange={(e) => setLpDraft(e.target.value)}
                placeholder="https://exemplo.com/oferta"
                autoFocus
                className="flex-1 min-w-0 rounded-md bg-[#0d0d0f] border border-white/[0.1] focus:border-emerald-400/50 px-2 py-1 text-[11px] text-zinc-200 placeholder:text-zinc-600 outline-none"
              />
              <button
                type="submit"
                className="h-6 px-2 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-[10.5px] font-medium transition-colors cursor-pointer shrink-0"
              >
                Mapear
              </button>
            </form>
          )}
        </div>

        {/* Collapsible & Editable Ad Copy (hidden when empty) */}
        {data.adText?.trim() && (
          <div className="nodrag nowheel flex flex-col gap-1">
            <button
              type="button"
              onClick={() => setCopyExpanded((v) => !v)}
              className="flex items-center justify-between w-full text-left px-1 py-0.5 text-[11px] font-medium text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
            >
              <span>Copy do anúncio</span>
              {copyExpanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {copyExpanded ? (
              <textarea
                readOnly={!canEdit}
                value={data.adText}
                onChange={(e) => updateNodeData(id, { adText: e.target.value })}
                rows={5}
                placeholder="Texto principal do anúncio..."
                className="nodrag nowheel w-full rounded-lg bg-[#0d0d0f] border border-white/[0.08] focus:border-indigo-400/50 px-2.5 py-2 text-[11.5px] leading-relaxed text-zinc-200 placeholder:text-zinc-600 outline-none resize-y"
              />
            ) : (
              <p
                onClick={() => setCopyExpanded(true)}
                className="px-1 text-[11px] leading-snug text-zinc-400 line-clamp-2 cursor-pointer hover:text-zinc-300"
              >
                {data.adText}
              </p>
            )}
          </div>
        )}
      </div>
      )}

      {/* Full-Screen Image Lightbox */}
      {lightboxOpen &&
        isImage &&
        resolvedImageUrl &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={data.advertiserName || 'Criativo ampliado'}
            onClick={(e) => {
              if (e.target === e.currentTarget) setLightboxOpen(false)
            }}
            className="fixed inset-0 z-[9999] bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-6 sm:p-10"
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              title="Fechar (Esc)"
              aria-label="Fechar visualização"
              className="fixed top-5 right-5 p-2 rounded-full bg-white/10 hover:bg-white/20 text-zinc-200 border border-white/15 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <img
              src={resolvedImageUrl}
              alt={data.advertiserName || 'Criativo ampliado'}
              draggable={false}
              onContextMenu={!canDownload ? (e) => e.preventDefault() : undefined}
              className="max-w-[92vw] max-h-[84vh] object-contain rounded-lg shadow-2xl border border-white/10 select-none"
            />

            {(data.advertiserName || data.fileName) && (
              <div className="mt-3 px-4 py-1.5 rounded-full bg-white/10 border border-white/10 text-[12.5px] text-zinc-200 max-w-[80vw] truncate">
                #{data.rank} • {data.advertiserName || data.fileName}
              </div>
            )}
          </div>,
          document.body,
        )}
    </div>
  )
}

export const AdCreativeCard = memo(AdCreativeCardComponent)
