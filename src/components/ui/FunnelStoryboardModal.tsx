import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  GitBranch,
  X,
} from 'lucide-react'
import type { BoardEdge, BoardNode } from '../../types/board'
import { resolveCaptureFileUrl } from '../../utils/captureClient'

interface FunnelStoryboardModalProps {
  open: boolean
  rootNodeId: string | null
  nodes: BoardNode[]
  edges: BoardEdge[]
  onClose: () => void
}

function getStageBadge(node: BoardNode): { label: string; colorClass: string } {
  if (node.type === 'adcreative') {
    return {
      label: 'Anúncio / Criativo',
      colorClass: 'bg-indigo-500/15 border-indigo-400/30 text-indigo-200',
    }
  }
  if (node.type === 'link') {
    const stage = node.data.funnelStage || 'vsl'
    if (stage === 'presell') {
      return {
        label: 'Quiz / Presell',
        colorClass: 'bg-amber-500/15 border-amber-400/30 text-amber-200',
      }
    }
    if (stage === 'checkout') {
      return {
        label: 'Checkout',
        colorClass: 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200',
      }
    }
    return {
      label: 'Página / VSL',
      colorClass: 'bg-violet-500/15 border-violet-400/30 text-violet-200',
    }
  }
  return {
    label: node.type,
    colorClass: 'bg-zinc-500/15 border-zinc-400/30 text-zinc-200',
  }
}

function StoryboardStepViewer({ node }: { node: BoardNode }) {
  const [stepIdx, setStepIdx] = useState(0)

  if (node.type === 'adcreative') {
    const isImage = node.data.mediaType === 'image'
    const mediaUrl = resolveCaptureFileUrl(
      isImage ? node.data.imageUrl || node.data.videoUrl : node.data.videoUrl,
    )
    return (
      <div className="space-y-2.5">
        <div className="flex flex-wrap gap-1.5 text-[11px] tabular-nums">
          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/25 text-amber-200 font-semibold">
            {node.data.duplicateCount >= 2 ? `${node.data.duplicateCount}x ativos` : '1 ativo'}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/25 text-sky-200 font-semibold">
            {node.data.daysOnline}d online
          </span>
        </div>
        {mediaUrl &&
          (isImage ? (
            <img
              src={mediaUrl}
              alt={node.data.advertiserName || 'Criativo'}
              className="w-full h-56 object-contain rounded-xl bg-black/70 border border-white/[0.08]"
            />
          ) : (
            <video
              src={mediaUrl}
              controls
              preload="metadata"
              className="w-full h-56 rounded-xl bg-black border border-white/[0.08]"
            />
          ))}
        {node.data.adText && (
          <p className="text-[11.5px] leading-relaxed text-zinc-300 bg-white/[0.03] border border-white/[0.06] rounded-xl p-2.5 max-h-28 overflow-y-auto whitespace-pre-wrap">
            {node.data.adText}
          </p>
        )}
        {node.data.ctaUrl && (
          <a
            href={node.data.ctaUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-[11px] text-indigo-300 hover:text-indigo-200 truncate max-w-full"
          >
            <ExternalLink className="w-3 h-3 shrink-0" />
            <span className="truncate">{node.data.ctaUrl}</span>
          </a>
        )}
      </div>
    )
  }

  if (node.type === 'link') {
    const shots =
      node.data.screenshots && node.data.screenshots.length > 0
        ? node.data.screenshots
        : []
    const safeIdx = Math.min(stepIdx, Math.max(0, shots.length - 1))
    const currentShot = shots[safeIdx] ? resolveCaptureFileUrl(shots[safeIdx]) : undefined
    const vslUrl = node.data.capturedVideoUrl
      ? resolveCaptureFileUrl(node.data.capturedVideoUrl)
      : undefined
    const displayPrice = node.data.checkoutPrice || node.data.price

    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-zinc-100 truncate">
            {node.data.title || node.data.url}
          </span>
          {displayPrice && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-[11px] font-semibold tabular-nums shrink-0">
              {displayPrice}
            </span>
          )}
        </div>

        {currentShot ? (
          <div className="relative rounded-xl overflow-hidden bg-black/70 border border-white/[0.08]">
            <img
              src={currentShot}
              alt={`Passo ${safeIdx + 1}`}
              className="w-full h-56 object-contain"
            />
            {shots.length > 1 && (
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-full bg-black/80 border border-white/15 px-2.5 py-1 text-[11px] text-zinc-100 tabular-nums">
                <button
                  type="button"
                  onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                  disabled={safeIdx === 0}
                  className="disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span>
                  {safeIdx + 1} / {shots.length}
                </span>
                <button
                  type="button"
                  onClick={() => setStepIdx((i) => Math.min(shots.length - 1, i + 1))}
                  disabled={safeIdx === shots.length - 1}
                  className="disabled:opacity-35 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="h-36 rounded-xl bg-black/40 border border-white/[0.06] flex items-center justify-center text-xs text-zinc-500">
            Sem captura visual ainda
          </div>
        )}

        {vslUrl && (
          <video
            src={vslUrl}
            controls
            preload="metadata"
            className="w-full max-h-40 rounded-xl bg-black border border-white/[0.08]"
          />
        )}

        <a
          href={node.data.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400 hover:text-zinc-200 truncate max-w-full font-mono"
        >
          <ExternalLink className="w-3 h-3 shrink-0" />
          <span className="truncate">{node.data.url}</span>
        </a>
      </div>
    )
  }

  return null
}

export function FunnelStoryboardModal({
  open,
  rootNodeId,
  nodes,
  edges,
  onClose,
}: FunnelStoryboardModalProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const orderedChain = useMemo(() => {
    if (!rootNodeId) return []
    const nodeMap = new Map(nodes.map((n) => [n.id, n]))
    if (!nodeMap.has(rootNodeId)) return []

    // Collect connected component
    const visited = new Set<string>([rootNodeId])
    const queue = [rootNodeId]
    while (queue.length > 0) {
      const curr = queue.shift()!
      for (const edge of edges) {
        if (edge.source === curr && !visited.has(edge.target)) {
          visited.add(edge.target)
          queue.push(edge.target)
        }
        if (edge.target === curr && !visited.has(edge.source)) {
          visited.add(edge.source)
          queue.push(edge.source)
        }
      }
    }

    const rank = (n: BoardNode) => {
      if (n.type === 'adcreative') return 0
      if (n.type === 'link') {
        if (n.data.funnelStage === 'presell') return 1
        if (n.data.funnelStage === 'checkout') return 3
        return 2
      }
      return 4
    }

    return Array.from(visited)
      .map((id) => nodeMap.get(id)!)
      .filter((n) => n && (n.type === 'adcreative' || n.type === 'link'))
      .sort((a, b) => rank(a) - rank(b) || a.position.x - b.position.x)
  }, [rootNodeId, nodes, edges])

  if (!open || !rootNodeId) return null

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl rounded-2xl border border-white/12 bg-[#111116] shadow-[0_24px_80px_rgba(0,0,0,0.75)] flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <GitBranch className="w-4 h-4 text-indigo-300" />
            <h2 className="text-sm font-semibold text-zinc-100">
              Jornada Completa do Funil ({orderedChain.length}{' '}
              {orderedChain.length === 1 ? 'etapa' : 'etapas'})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] cursor-pointer"
            aria-label="Fechar storyboard"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-x-auto overflow-y-auto">
          <div className="flex items-stretch gap-4 min-w-max">
            {orderedChain.map((node, index) => {
              const badge = getStageBadge(node)
              return (
                <div key={node.id} className="flex items-center gap-4">
                  <div className="w-[320px] rounded-2xl border border-white/[0.09] bg-[#18181f] p-4 flex flex-col gap-3 shrink-0">
                    <div className="flex items-center justify-between">
                      <span
                        className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${badge.colorClass}`}
                      >
                        {badge.label}
                      </span>
                      <span className="text-[11px] font-mono text-zinc-500">
                        Etapa {index + 1}
                      </span>
                    </div>
                    <StoryboardStepViewer node={node} />
                  </div>
                  {index < orderedChain.length - 1 && (
                    <ArrowRight className="w-5 h-5 text-zinc-500 shrink-0" />
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
