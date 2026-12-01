import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Handle, Position, useViewport, type NodeProps } from '@xyflow/react'
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  GitBranch,
  Globe,
  GripHorizontal,
  ImagePlus,
  Loader2,
  Maximize2,
  Monitor,
  Plus,
  RotateCcw,
  Smartphone,
  Trash2,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import {
  ACCENT_OPTIONS,
  HANDLE_CLASS,
  getAccentOption,
} from '../../constants/accents'
import { useBoardActions } from '../../context/BoardActionsContext'
import type { FunnelStage, LinkNode, LinkNodeData } from '../../types/board'
import {
  captureAdLibrary,
  capturePage,
  captureQuiz,
  isAdLibraryUrl,
  isQuizUrl,
  resolveCaptureFileUrl,
} from '../../utils/captureClient'
import { parseVideoEmbed } from '../../utils/videoEmbed'

const FUNNEL_STAGES: Array<{
  value: FunnelStage
  label: string
  pillClass: string
}> = [
  {
    value: 'ad',
    label: 'Anúncio',
    pillClass: 'text-sky-300 bg-sky-500/15 border-sky-400/25 hover:bg-sky-500/25',
  },
  {
    value: 'presell',
    label: 'Presell',
    pillClass: 'text-amber-300 bg-amber-500/15 border-amber-400/25 hover:bg-amber-500/25',
  },
  {
    value: 'vsl',
    label: 'LP / VSL',
    pillClass: 'text-indigo-300 bg-indigo-500/15 border-indigo-400/25 hover:bg-indigo-500/25',
  },
  {
    value: 'checkout',
    label: 'Checkout',
    pillClass: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/25 hover:bg-emerald-500/25',
  },
  {
    value: 'upsell',
    label: 'Upsell',
    pillClass: 'text-orange-300 bg-orange-500/15 border-orange-400/25 hover:bg-orange-500/25',
  },
  {
    value: 'thankyou',
    label: 'Obrigado',
    pillClass: 'text-zinc-300 bg-white/[0.08] border-white/15 hover:bg-white/[0.14]',
  },
]

function parseSafeUrl(raw: string): { safeUrl: string | null; hostname: string } {
  const trimmed = raw.trim()
  if (!trimmed) return { safeUrl: null, hostname: '' }

  const candidate =
    trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? trimmed
      : `https://${trimmed}`

  try {
    const parsed = new URL(candidate)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { safeUrl: null, hostname: '' }
    }
    return {
      safeUrl: parsed.href,
      hostname: parsed.hostname.replace(/^www\./, ''),
    }
  } catch {
    return { safeUrl: null, hostname: '' }
  }
}

function readImageAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Falha ao ler imagem'))
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      if (!result) {
        reject(new Error('DataURL vazio'))
        return
      }
      resolve(result)
    }
    reader.readAsDataURL(file)
  })
}

function LinkCardComponent({ id, data, selected }: NodeProps<LinkNode>) {
  const {
    updateNodeData,
    deleteNode,
    spawnConnectedCheckout,
    openFunnelStoryboard,
    canEdit,
    canDownload,
  } = useBoardActions()
  const isZoomedOut = useViewport().zoom < 0.48
  const [faviconError, setFaviconError] = useState(false)
  const [mediaTab, setMediaTab] = useState<'print' | 'video'>('print')
  const [viewMode, setViewMode] = useState<'desktop' | 'mobile'>('desktop')
  const [stageMenuOpen, setStageMenuOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [lightboxZoom, setLightboxZoom] = useState(1)
  const [lightboxPan, setLightboxPan] = useState({ x: 0, y: 0 })
  const [isDragOver, setIsDragOver] = useState(false)
  const [isNoteOpen, setIsNoteOpen] = useState(false)

  const cardRef = useRef<HTMLDivElement>(null)
  const panDragRef = useRef<{
    startX: number
    startY: number
    originX: number
    originY: number
  } | null>(null)
  const stageMenuRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const activeAccent = getAccentOption(data.accent)
  const { safeUrl, hostname } = parseSafeUrl(data.url)
  const faviconUrl = hostname
    ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`
    : null

  const videoEmbed = useMemo(() => parseVideoEmbed(data.url), [data.url])
  const screenshots = useMemo(() => data.screenshots ?? [], [data.screenshots])
  const mobileScreenshots = useMemo(
    () => data.mobileScreenshots ?? [],
    [data.mobileScreenshots],
  )
  const hasMobileScreenshots = mobileScreenshots.length > 0
  const effectiveViewMode: 'desktop' | 'mobile' =
    viewMode === 'mobile' && hasMobileScreenshots ? 'mobile' : 'desktop'
  const activeScreenshotsList =
    effectiveViewMode === 'mobile' && mobileScreenshots.length > 0
      ? mobileScreenshots
      : screenshots
  const safeIndex =
    activeScreenshotsList.length > 0
      ? Math.min(activeIndex, activeScreenshotsList.length - 1)
      : 0
  const activeScreenshot = activeScreenshotsList[safeIndex] ?? null

  const hasPrint = screenshots.length > 0 || mobileScreenshots.length > 0
  const hasVideo = Boolean(data.capturedVideoUrl || videoEmbed)
  const hasBothMedia = hasPrint && hasVideo
  const activeMediaTab: 'print' | 'video' | null = hasBothMedia
    ? mediaTab
    : hasPrint
      ? 'print'
      : hasVideo
        ? 'video'
        : null

  const isCapturing = data.captureStatus === 'capturing'
  const isQuizTarget =
    data.funnelStage === 'presell' || Boolean(safeUrl && isQuizUrl(safeUrl))
  const hasCapturedBefore = Boolean(
    hasPrint ||
      data.capturedVideoUrl ||
      data.capturedSnapshotUrl ||
      data.captureStatus === 'done',
  )

  const isLargeWidth = (data.width ?? 300) >= 360
  const widthClass = isLargeWidth ? 'w-[380px]' : 'w-[300px]'

  const activeStage = FUNNEL_STAGES.find((s) => s.value === data.funnelStage)

  // Auto-resize description textarea to fit content without scrollbar
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [data.description, isLargeWidth])

  // Close stage popover on outside click or Escape
  useEffect(() => {
    if (!stageMenuOpen) return
    const handlePointerDown = (e: MouseEvent) => {
      if (
        stageMenuRef.current &&
        !stageMenuRef.current.contains(e.target as Node)
      ) {
        setStageMenuOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStageMenuOpen(false)
    }
    window.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [stageMenuOpen])

  const appendImageFiles = useCallback(
    async (files: File[]) => {
      const imageFiles = files.filter((f) => f.type.startsWith('image/'))
      if (imageFiles.length === 0) return

      const dataUrls = await Promise.all(
        imageFiles.map((file) => readImageAsDataUrl(file).catch(() => null)),
      )
      const validUrls = dataUrls.filter((u): u is string => Boolean(u))
      if (validUrls.length === 0) return

      const next = [...screenshots, ...validUrls]
      updateNodeData(id, { screenshots: next })
      setActiveIndex(screenshots.length)
      setMediaTab('print')
    },
    [id, screenshots, updateNodeData],
  )

  const handleRemoveActiveScreenshot = useCallback(() => {
    if (activeScreenshotsList.length === 0) return
    const next = activeScreenshotsList.filter((_, idx) => idx !== safeIndex)
    if (effectiveViewMode === 'mobile') {
      updateNodeData(id, {
        mobileScreenshots: next.length > 0 ? next : undefined,
      })
      if (next.length === 0) {
        setViewMode('desktop')
        setActiveIndex(0)
        if (screenshots.length === 0) {
          setLightboxOpen(false)
        }
      } else if (safeIndex >= next.length) {
        setActiveIndex(next.length - 1)
      }
      return
    }

    updateNodeData(id, {
      screenshots: next.length > 0 ? next : undefined,
    })
    if (next.length === 0) {
      if (mobileScreenshots.length === 0) {
        setLightboxOpen(false)
      }
      setActiveIndex(0)
    } else if (safeIndex >= next.length) {
      setActiveIndex(next.length - 1)
    }
  }, [
    activeScreenshotsList,
    effectiveViewMode,
    id,
    mobileScreenshots.length,
    safeIndex,
    screenshots.length,
    updateNodeData,
  ])

  const handlePrevScreenshot = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation()
      if (activeScreenshotsList.length <= 1) return
      setActiveIndex(
        (safeIndex - 1 + activeScreenshotsList.length) %
          activeScreenshotsList.length,
      )
    },
    [activeScreenshotsList.length, safeIndex],
  )

  const handleNextScreenshot = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation()
      if (activeScreenshotsList.length <= 1) return
      setActiveIndex((safeIndex + 1) % activeScreenshotsList.length)
    },
    [activeScreenshotsList.length, safeIndex],
  )

  const handleCapture = useCallback(async () => {
    if (!safeUrl || data.captureStatus === 'capturing') return

    if (isAdLibraryUrl(safeUrl)) {
      updateNodeData(id, {
        captureStatus: 'capturing',
        captureNote: 'Extraindo vídeos da Biblioteca de Anúncios...',
      })

      try {
        const result = await captureAdLibrary(safeUrl)
        const topWinner = result.uniqueVideos[0]
        const patch: Partial<LinkNodeData> = {
          captureStatus: 'done',
          captureNote:
            result.uniqueVideos.length > 0
              ? `${result.uniqueVideos.length} vídeos extraídos (${result.totalAdsFound} anúncios).`
              : `Nenhum vídeo encontrado (${result.totalAdsFound} anúncios).`,
        }
        if (
          result.advertiserName &&
          (!data.title.trim() || data.title.trim() === hostname)
        ) {
          patch.title = `Spy: ${result.advertiserName}`
        }
        if (topWinner?.downloadUrl) {
          patch.capturedVideoUrl = resolveCaptureFileUrl(topWinner.downloadUrl)
          setMediaTab('video')
        }
        updateNodeData(id, patch)
      } catch (err) {
        updateNodeData(id, {
          captureStatus: 'error',
          captureNote:
            err instanceof Error
              ? err.message
              : 'Erro ao extrair Biblioteca de Anúncios.',
        })
      }
      return
    }

    if (data.funnelStage === 'presell' || isQuizUrl(safeUrl)) {
      updateNodeData(id, {
        captureStatus: 'capturing',
        captureNote: 'Capturando quiz multi-etapas...',
      })

      try {
        const result = await captureQuiz(safeUrl, 120, (progress) => {
          updateNodeData(id, {
            captureNote: progress.phase || `Capturando passo ${progress.step}...`,
          })
        })
        const patch: Partial<LinkNodeData> = {
          captureStatus: 'done',
          captureNote: '',
        }

        if (
          result.title &&
          (!data.title.trim() || data.title.trim() === hostname)
        ) {
          patch.title = result.title
        }

        const desktopShots = (result.desktopScreenshots ?? []).filter(
          (s): s is string => Boolean(s),
        )
        if (desktopShots.length > 0) {
          patch.screenshots = desktopShots
          setActiveIndex(0)
        }

        const mobileShots = (result.mobileScreenshots ?? []).filter(
          (s): s is string => Boolean(s),
        )
        if (mobileShots.length > 0) {
          patch.mobileScreenshots = mobileShots
        }

        if (result.snapshotUrl) {
          patch.capturedSnapshotUrl = resolveCaptureFileUrl(result.snapshotUrl)
        }

        if (result.vsl?.status === 'downloaded' && result.vsl.downloadUrl) {
          patch.capturedVideoUrl = resolveCaptureFileUrl(result.vsl.downloadUrl)
        }
        updateNodeData(id, patch)
        if (result.checkoutUrl) {
          spawnConnectedCheckout?.(id, result.checkoutUrl)
        }
      } catch (err) {
        updateNodeData(id, {
          captureStatus: 'error',
          captureNote:
            err instanceof Error ? err.message : 'Erro ao capturar quiz.',
        })
      }
      return
    }

    updateNodeData(id, {
      captureStatus: 'capturing',
      captureNote: 'Capturando LP e buscando VSL...',
    })

    try {
      const result = await capturePage(safeUrl, true)
      const patch: Partial<LinkNodeData> = {
        captureStatus: 'done',
      }

      if (
        result.title &&
        (!data.title.trim() || data.title.trim() === hostname)
      ) {
        patch.title = result.title
      }

      if (result.screenshotDataUrl) {
        patch.screenshots = [result.screenshotDataUrl]
        setActiveIndex(0)
      }

      if (result.screenshotMobileDataUrl) {
        patch.mobileScreenshots = [result.screenshotMobileDataUrl]
      }

      if (result.snapshotUrl) {
        patch.capturedSnapshotUrl = resolveCaptureFileUrl(result.snapshotUrl)
      }

      if (result.checkoutOffer) {
        const { productName, productPrice, orderBumpName, orderBumpPrice } =
          result.checkoutOffer
        if (productName && !data.checkoutProduct?.trim()) {
          patch.checkoutProduct = productName
        }
        if (productPrice && !data.checkoutPrice?.trim()) {
          patch.checkoutPrice = productPrice
        }
        if (orderBumpName && !data.orderBumpName?.trim()) {
          patch.orderBumpName = orderBumpName
        }
        if (orderBumpPrice && !data.orderBumpPrice?.trim()) {
          patch.orderBumpPrice = orderBumpPrice
        }
        if (!data.funnelStage) {
          patch.funnelStage = 'checkout'
        }
      }

      if (result.vsl.status === 'downloaded' && result.vsl.downloadUrl) {
        patch.capturedVideoUrl = resolveCaptureFileUrl(result.vsl.downloadUrl)
        patch.captureNote = 'Print + VSL (.mp4) capturados'
      } else if (result.vsl.status === 'detected') {
        patch.captureNote =
          result.vsl.message || 'Print capturado • VSL detectada'
      } else if (result.vsl.status === 'error') {
        patch.captureNote =
          result.vsl.message || 'Print capturado • Erro ao baixar VSL'
      } else {
        patch.captureNote = 'Print capturado • Nenhuma VSL detectada'
      }

      updateNodeData(id, patch)
      if (result.checkoutUrl && data.funnelStage !== 'checkout') {
        spawnConnectedCheckout?.(id, result.checkoutUrl)
      }
    } catch (err) {
      updateNodeData(id, {
        captureStatus: 'error',
        captureNote:
          err instanceof Error ? err.message : 'Erro ao capturar página.',
      })
    }
  }, [
    data.captureStatus,
    data.checkoutPrice,
    data.checkoutProduct,
    data.funnelStage,
    data.orderBumpName,
    data.orderBumpPrice,
    data.title,
    hostname,
    id,
    mobileScreenshots,
    safeUrl,
    screenshots,
    spawnConnectedCheckout,
    updateNodeData,
  ])

  // Keyboard navigation in Lightbox
  useEffect(() => {
    if (!lightboxOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        handlePrevScreenshot()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        handleNextScreenshot()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lightboxOpen, handlePrevScreenshot, handleNextScreenshot])

  // Support Ctrl+V paste when LinkCard is selected on the canvas
  useEffect(() => {
    if (!selected) return
    const handleWindowPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null
      if (cardRef.current && target && cardRef.current.contains(target)) {
        return
      }
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return
      }

      const items = Array.from(e.clipboardData?.items ?? [])
      const imageFiles = items
        .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
        .map((item) => item.getAsFile())
        .filter((f): f is File => Boolean(f))

      if (imageFiles.length > 0) {
        e.preventDefault()
        e.stopImmediatePropagation()
        void appendImageFiles(imageFiles)
      }
    }

    window.addEventListener('paste', handleWindowPaste, true)
    return () => window.removeEventListener('paste', handleWindowPaste, true)
  }, [selected, appendImageFiles])

  const handleCardPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.clipboardData?.items ?? [])
    const imageFiles = items
      .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter((f): f is File => Boolean(f))

    if (imageFiles.length > 0) {
      e.preventDefault()
      e.stopPropagation()
      e.nativeEvent.stopImmediatePropagation()
      void appendImageFiles(imageFiles)
    }
  }

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    e.stopPropagation()
    setIsDragOver(true)
  }

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (
      e.currentTarget &&
      e.relatedTarget &&
      e.currentTarget.contains(e.relatedTarget as Node)
    ) {
      return
    }
    setIsDragOver(false)
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    const files = Array.from(e.dataTransfer.files ?? [])
    const imageFiles = files.filter((f) => f.type.startsWith('image/'))
    if (imageFiles.length === 0) {
      setIsDragOver(false)
      return
    }
    e.preventDefault()
    e.stopPropagation()
    setIsDragOver(false)
    void appendImageFiles(imageFiles)
  }

  const showStatusLine =
    Boolean(data.captureNote) &&
    (data.captureStatus === 'error' || isCapturing)

  return (
    <div
      ref={cardRef}
      tabIndex={0}
      onPaste={canEdit ? handleCardPaste : undefined}
      onDragOver={canEdit ? handleDragOver : undefined}
      onDragLeave={canEdit ? handleDragLeave : undefined}
      onDrop={canEdit ? handleDrop : undefined}
      className={`group relative ${widthClass} rounded-xl border transition-all duration-150 outline-none ${activeAccent.tintClass} ${
        isDragOver
          ? 'border-indigo-400 ring-2 ring-indigo-400/50 bg-indigo-500/10 shadow-[0_14px_40px_-10px_rgba(0,0,0,0.85)]'
          : selected
            ? 'border-indigo-400/50 ring-1 ring-indigo-500/30 shadow-[0_14px_40px_-10px_rgba(0,0,0,0.85)]'
            : 'border-white/[0.08] hover:border-white/[0.16] shadow-[0_10px_30px_-10px_rgba(0,0,0,0.75)]'
      }`}
    >
      {/* Hidden multi-file image input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          if (files.length > 0) {
            void appendImageFiles(files)
          }
          e.target.value = ''
        }}
      />

      {/* Connection Handles */}
      <Handle
        id="top"
        type="source"
        position={Position.Top}
        className={`${HANDLE_CLASS} !-top-1.5`}
      />
      <Handle
        id="right"
        type="source"
        position={Position.Right}
        className={`${HANDLE_CLASS} !-right-1.5`}
      />
      <Handle
        id="bottom"
        type="source"
        position={Position.Bottom}
        className={`${HANDLE_CLASS} !-bottom-1.5`}
      />
      <Handle
        id="left"
        type="source"
        position={Position.Left}
        className={`${HANDLE_CLASS} !-left-1.5`}
      />

      {/* Top Accent Bar */}
      <div
        className={`h-[2px] w-full rounded-t-xl transition-colors duration-200 ${activeAccent.barClass}`}
      />

      {/* Compact Header */}
      <div className="note-drag-handle flex items-center justify-between px-3 pt-2 pb-1.5 cursor-grab active:cursor-grabbing select-none">
        <div className="flex items-center gap-1.5 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 shrink-0 text-zinc-600 group-hover:text-zinc-400 transition-colors" />

          {/* Clickable Etapa Pill */}
          <div ref={stageMenuRef} className="nodrag relative">
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => {
                if (canEdit) setStageMenuOpen((prev) => !prev)
              }}
              aria-label="Definir etapa do funil"
              aria-expanded={stageMenuOpen}
              className={`inline-flex items-center gap-1 h-5 px-2 rounded-full border text-[10px] font-semibold tracking-wide transition-colors whitespace-nowrap ${
                canEdit ? 'cursor-pointer' : 'cursor-default'
              } ${
                activeStage
                  ? activeStage.pillClass
                  : 'text-zinc-400 bg-white/[0.04] border-white/[0.08] hover:border-white/20 hover:text-zinc-200 uppercase tracking-wider'
              }`}
            >
              <span>{activeStage ? activeStage.label : 'LINK'}</span>
              {canEdit && <ChevronDown className="w-2.5 h-2.5 opacity-70" />}
            </button>

            {stageMenuOpen && (
              <div
                role="menu"
                className="absolute left-0 top-full mt-1.5 z-50 w-36 rounded-lg bg-[#18181F] border border-white/12 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.9)] p-1 flex flex-col gap-0.5"
              >
                {FUNNEL_STAGES.map((stage) => {
                  const isCurrent = stage.value === data.funnelStage
                  return (
                    <button
                      key={stage.value}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        updateNodeData(id, {
                          funnelStage: isCurrent ? undefined : stage.value,
                        })
                        setStageMenuOpen(false)
                      }}
                      className={`w-full text-left px-2 py-1 rounded-md text-[11px] font-medium flex items-center justify-between transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-white/10 text-white'
                          : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      <span>{stage.label}</span>
                      {isCurrent && (
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
                      )}
                    </button>
                  )
                })}
                {data.funnelStage && (
                  <>
                    <div className="my-0.5 h-px bg-white/[0.08]" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        updateNodeData(id, { funnelStage: undefined })
                        setStageMenuOpen(false)
                      }}
                      className="w-full text-left px-2 py-1 rounded-md text-[10.5px] text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05] transition-colors cursor-pointer"
                    >
                      Limpar etapa
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Controls (revealed cleanly on hover/selected) */}
        <div className="nodrag flex items-center gap-1.5 shrink-0">
          {canEdit && (
            <>
              {/* Width Toggle M (300px) / L (380px) */}
              <button
                type="button"
                title={isLargeWidth ? 'Largura M (300px)' : 'Largura L (380px)'}
                aria-label="Alternar largura do card"
                onClick={() =>
                  updateNodeData(id, { width: isLargeWidth ? 300 : 380 })
                }
                className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono font-semibold border transition-all cursor-pointer ${
                  selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                } ${
                  isLargeWidth
                    ? 'bg-indigo-500/20 text-indigo-300 border-indigo-400/30'
                    : 'bg-white/[0.04] text-zinc-400 border-white/10 hover:text-zinc-200'
                }`}
              >
                {isLargeWidth ? 'L' : 'M'}
              </button>

              {/* Color Picker Dots */}
              <div
                className={`flex items-center gap-1 transition-opacity duration-150 ${
                  selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                }`}
              >
                {ACCENT_OPTIONS.map((option) => {
                  const isActive = option.id === activeAccent.id
                  return (
                    <button
                      key={option.id}
                      type="button"
                      title={option.label}
                      aria-label={`Cor ${option.label}`}
                      onClick={() => updateNodeData(id, { accent: option.id })}
                      className={`w-2 h-2 rounded-full transition-transform duration-150 cursor-pointer ${option.dotClass} ${
                        isActive
                          ? 'scale-125 ring-2 ring-white/40 ring-offset-1 ring-offset-[#141418]'
                          : 'opacity-65 hover:opacity-100 hover:scale-110'
                      }`}
                    />
                  )
                })}
              </div>
            </>
          )}

          {/* Open Funnel Storyboard */}
          {openFunnelStoryboard && (
            <button
              type="button"
              onClick={() => openFunnelStoryboard(id)}
              title="Ver jornada completa do funil"
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10.5px] font-medium text-indigo-200 hover:bg-indigo-500/15 border border-indigo-400/20 transition-opacity cursor-pointer ${
                selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
              }`}
            >
              <GitBranch className="w-3 h-3" />
              Jornada
            </button>
          )}

          {/* Open External Link */}
          {safeUrl && (
            <a
              href={safeUrl}
              target="_blank"
              rel="noreferrer"
              title="Abrir link em nova aba"
              aria-label="Abrir link em nova aba"
              className={`p-1 rounded-md text-zinc-400 hover:text-indigo-300 hover:bg-indigo-500/15 transition-all cursor-pointer ${
                selected ? 'opacity-100' : 'opacity-65 group-hover:opacity-100'
              }`}
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}

          {/* Delete Button */}
          {canEdit && (
            <button
              type="button"
              title="Excluir link"
              aria-label="Excluir link"
              onClick={() => deleteNode(id)}
              className={`p-1 rounded-md text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-all duration-150 cursor-pointer ${
                selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {isZoomedOut ? (
        <div className="p-4 space-y-2.5">
          <div className="text-base font-bold text-zinc-100 leading-snug line-clamp-2">
            {data.title || hostname || data.url}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums">
            {(data.checkoutPrice || data.price) && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-200">
                {data.checkoutPrice || data.price}
              </span>
            )}
            {screenshots.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-white/[0.08] border border-white/15 text-zinc-200">
                {screenshots.length} {screenshots.length === 1 ? 'tela' : 'telas'}
              </span>
            )}
          </div>
          {hostname && (
            <div className="text-[11px] font-mono text-zinc-400 truncate">
              {hostname}
            </div>
          )}
        </div>
      ) : (
      /* Main Content */
      <div className="p-3.5 space-y-2.5">
        {/* Title & URL */}
        <div className="flex items-start gap-2">
          <div className="shrink-0 w-6 h-6 rounded-md bg-white/[0.05] border border-white/10 flex items-center justify-center overflow-hidden mt-0.5">
            {faviconUrl && !faviconError ? (
              <img
                src={faviconUrl}
                alt={hostname}
                onError={() => setFaviconError(true)}
                className="w-4 h-4 rounded-sm object-contain"
              />
            ) : (
              <Globe className="w-3.5 h-3.5 text-zinc-400" />
            )}
          </div>

          <div className="min-w-0 flex-1 flex flex-col">
            <input
              type="text"
              readOnly={!canEdit}
              value={data.title}
              onChange={(e) => updateNodeData(id, { title: e.target.value })}
              placeholder="Título do link..."
              className="nodrag w-full bg-transparent text-[13.5px] font-semibold tracking-[-0.01em] text-zinc-100 placeholder:text-zinc-600 outline-none border-none leading-snug"
            />
            <input
              type="url"
              readOnly={!canEdit}
              value={data.url}
              onChange={(e) => {
                setFaviconError(false)
                updateNodeData(id, { url: e.target.value })
              }}
              placeholder="https://exemplo.com"
              className="nodrag w-full bg-transparent text-[11px] font-mono text-zinc-500 focus:text-zinc-300 placeholder:text-zinc-600 outline-none border-none truncate transition-colors"
            />
          </div>
        </div>

        {/* Unified Media Stage */}
        {activeMediaTab && (
          <div className="nodrag flex flex-col gap-1.5">
            {/* Media Header: Print | Vídeo / VSL + Desktop | Mobile */}
            {(hasBothMedia || (activeMediaTab === 'print' && hasMobileScreenshots)) && (
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                {hasBothMedia && (
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-white/[0.05] border border-white/[0.09]">
                    <button
                      type="button"
                      onClick={() => setMediaTab('print')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        activeMediaTab === 'print'
                          ? 'bg-white/[0.16] text-white border border-white/15 shadow-sm'
                          : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                      }`}
                    >
                      Print ({activeScreenshotsList.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMediaTab('video')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        activeMediaTab === 'video'
                          ? 'bg-white/[0.16] text-white border border-white/15 shadow-sm'
                          : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                      }`}
                    >
                      <Video className="w-3 h-3 opacity-85" />
                      Vídeo / VSL
                    </button>
                  </div>
                )}

                {activeMediaTab === 'print' && hasMobileScreenshots && (
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-white/[0.05] border border-white/[0.09]">
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode('desktop')
                        setActiveIndex(0)
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        effectiveViewMode === 'desktop'
                          ? 'bg-white/[0.16] text-white border border-white/15 shadow-sm'
                          : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                      }`}
                    >
                      <Monitor className="w-3 h-3 opacity-85" />
                      Desktop
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode('mobile')
                        setActiveIndex(0)
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        effectiveViewMode === 'mobile'
                          ? 'bg-white/[0.16] text-white border border-white/15 shadow-sm'
                          : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                      }`}
                    >
                      <Smartphone className="w-3 h-3 opacity-85" />
                      Mobile
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Print View */}
            {activeMediaTab === 'print' && activeScreenshot && (
              <div className="relative group/img rounded-lg overflow-hidden bg-black/40 border border-white/[0.06]">
                <img
                  src={activeScreenshot}
                  alt={`${data.title || 'Tela'} ${safeIndex + 1}`}
                  draggable={false}
                  onContextMenu={!canDownload ? (e) => e.preventDefault() : undefined}
                  onClick={() => setLightboxOpen(true)}
                  onDoubleClick={() => setLightboxOpen(true)}
                  className="w-full h-auto max-h-[220px] object-contain cursor-zoom-in select-none block mx-auto"
                />

                {/* Hover-only Expandir & Remover buttons */}
                <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover/img:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    title="Expandir tela"
                    aria-label="Expandir tela"
                    className="p-1.5 rounded-md bg-black/70 hover:bg-black/90 text-zinc-200 border border-white/15 transition-colors cursor-pointer backdrop-blur-sm"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={handleRemoveActiveScreenshot}
                      title="Remover tela"
                      aria-label="Remover tela"
                      className="p-1.5 rounded-md bg-black/70 hover:bg-rose-950/90 text-zinc-200 hover:text-rose-300 border border-white/15 hover:border-rose-400/30 transition-colors cursor-pointer backdrop-blur-sm"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Compact Floating Pagination Pill */}
                {activeScreenshotsList.length > 1 && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="nodrag absolute bottom-2 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/80 border border-white/15 backdrop-blur-sm"
                  >
                    <button
                      type="button"
                      onClick={handlePrevScreenshot}
                      title="Tela anterior"
                      aria-label="Tela anterior"
                      className="p-0.5 rounded-full hover:bg-white/15 text-zinc-200 transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-3 h-3" />
                    </button>
                    <span className="text-[10.5px] font-mono text-zinc-200 tabular-nums px-1">
                      {safeIndex + 1} / {activeScreenshotsList.length}
                    </span>
                    <button
                      type="button"
                      onClick={handleNextScreenshot}
                      title="Próxima tela"
                      aria-label="Próxima tela"
                      className="p-0.5 rounded-full hover:bg-white/15 text-zinc-200 transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Video View */}
            {activeMediaTab === 'video' && (
              <div className="flex flex-col gap-1">
                <div className="aspect-video w-full rounded-lg overflow-hidden bg-black border border-white/[0.06]">
                  {data.capturedVideoUrl ? (
                    <video
                      src={data.capturedVideoUrl}
                      controls
                      playsInline
                      preload="metadata"
                      controlsList={!canDownload ? 'nodownload noplaybackrate' : undefined}
                      disablePictureInPicture={!canDownload}
                      onContextMenu={!canDownload ? (e) => e.preventDefault() : undefined}
                      className="w-full h-full object-contain"
                    />
                  ) : videoEmbed?.kind === 'mp4' ? (
                    <video
                      src={videoEmbed.embedUrl}
                      controls
                      playsInline
                      preload="metadata"
                      controlsList={!canDownload ? 'nodownload noplaybackrate' : undefined}
                      disablePictureInPicture={!canDownload}
                      onContextMenu={!canDownload ? (e) => e.preventDefault() : undefined}
                      className="w-full h-full object-contain"
                    />
                  ) : videoEmbed ? (
                    <iframe
                      src={videoEmbed.embedUrl}
                      title={data.title || 'Preview de vídeo'}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="w-full h-full border-0"
                    />
                  ) : null}
                </div>

                {canDownload && data.capturedVideoUrl && (
                  <a
                    href={data.capturedVideoUrl}
                    download
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 self-start text-[11px] font-medium text-zinc-400 hover:text-emerald-300 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    Baixar VSL (.mp4)
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {/* Single Compact Action Row */}
        {(canEdit || data.capturedSnapshotUrl || showStatusLine) && (
          <div className="nodrag flex flex-col gap-1">
            {(canEdit || data.capturedSnapshotUrl) && (
              <div
                className={`flex flex-wrap items-center gap-1.5 transition-opacity duration-150 ${
                  screenshots.length > 0 && !isCapturing && !selected
                    ? 'opacity-65 group-hover:opacity-100 group-focus-within:opacity-100'
                    : 'opacity-100'
                }`}
              >
                {canEdit && safeUrl && (
                  <button
                    type="button"
                    disabled={isCapturing}
                    onClick={() => void handleCapture()}
                    className={`inline-flex items-center justify-center gap-1 h-7 px-2 rounded-lg border text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer disabled:opacity-70 disabled:cursor-wait ${
                      isCapturing
                        ? 'bg-indigo-500/20 border-indigo-400/35 text-indigo-200'
                        : 'bg-indigo-500/12 hover:bg-indigo-500/22 border-indigo-400/25 hover:border-indigo-400/45 text-indigo-200'
                    }`}
                  >
                    {isCapturing ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                        Capturando...
                      </>
                    ) : (
                      <>
                        <Camera className="w-3 h-3 shrink-0" />
                        {hasCapturedBefore
                          ? 'Atualizar'
                          : isQuizTarget && data.captureStatus !== 'done'
                            ? 'Capturar Quiz'
                            : 'Capturar'}
                      </>
                    )}
                  </button>
                )}

                {data.capturedSnapshotUrl && (
                  <div className="inline-flex items-center gap-1 min-w-0">
                    <a
                      href={data.capturedSnapshotUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-1 h-7 px-2 rounded-lg border bg-white/[0.04] hover:bg-white/[0.09] border-white/[0.09] hover:border-white/20 text-[11px] font-medium text-zinc-200 whitespace-nowrap transition-colors cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0 text-emerald-300" />
                      Cópia Offline
                    </a>
                    {canDownload && (
                      <a
                        href={`${data.capturedSnapshotUrl}${data.capturedSnapshotUrl.includes('?') ? '&' : '?'}download=1`}
                        download
                        target="_blank"
                        rel="noreferrer"
                        title="Baixar cópia offline (.html)"
                        aria-label="Baixar cópia offline (.html)"
                        className="inline-flex items-center justify-center w-7 h-7 rounded-lg border bg-white/[0.04] hover:bg-white/[0.09] border-white/[0.09] hover:border-white/20 text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer shrink-0"
                      >
                        <Download className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                )}

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Adicionar print(s) ou telas de Quiz (também aceita arrastar ou Ctrl+V)"
                    className="ml-auto inline-flex items-center justify-center gap-1 h-7 px-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] hover:border-white/20 text-[11px] font-medium text-zinc-300 whitespace-nowrap transition-colors cursor-pointer shrink-0"
                  >
                    <ImagePlus className="w-3 h-3 text-indigo-300 shrink-0" />
                    + Print
                  </button>
                )}
              </div>
            )}

            {showStatusLine && (
              <p
                title={data.captureNote}
                className={`text-[10.5px] leading-snug truncate px-0.5 ${
                  data.captureStatus === 'error'
                    ? 'text-rose-300/90'
                    : 'text-zinc-400'
                }`}
              >
                {data.captureNote}
              </p>
            )}
          </div>
        )}

        {/* Optional Note & Ticket Footer */}
        {(() => {
          const hasNote = Boolean(data.description?.trim())
          const showNoteBox = hasNote || isNoteOpen
          const showAddNoteBtn = canEdit && !showNoteBox
          const showTicket = canEdit || Boolean(data.price?.trim())

          if (!showNoteBox && !showAddNoteBtn && !showTicket) {
            return null
          }

          const showCheckoutOffer =
            data.funnelStage === 'checkout' ||
            Boolean(
              data.checkoutProduct?.trim() ||
                data.checkoutPrice?.trim() ||
                data.orderBumpName?.trim() ||
                data.orderBumpPrice?.trim(),
            )

          return (
            <div className="nodrag flex flex-col gap-2">
              {showCheckoutOffer && (
                <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.04] p-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300/90">
                      Oferta do Checkout (à vista)
                    </span>
                  </div>
                  <div className="grid grid-cols-[1fr_84px] gap-1.5">
                    <input
                      type="text"
                      readOnly={!canEdit}
                      value={data.checkoutProduct ?? ''}
                      onChange={(e) =>
                        updateNodeData(id, {
                          checkoutProduct: e.target.value || undefined,
                        })
                      }
                      placeholder="Nome do produto"
                      className="h-7 rounded-md bg-black/30 border border-white/[0.08] focus:border-emerald-400/50 px-2 text-[11.5px] text-zinc-100 placeholder:text-zinc-600 outline-none"
                    />
                    <input
                      type="text"
                      readOnly={!canEdit}
                      value={data.checkoutPrice ?? ''}
                      onChange={(e) =>
                        updateNodeData(id, {
                          checkoutPrice: e.target.value || undefined,
                        })
                      }
                      placeholder="R$ cheio"
                      className="h-7 rounded-md bg-black/30 border border-white/[0.08] focus:border-emerald-400/50 px-2 text-[11.5px] font-mono text-emerald-300 placeholder:text-zinc-600 outline-none text-right"
                    />
                  </div>
                  <div className="grid grid-cols-[1fr_84px] gap-1.5">
                    <input
                      type="text"
                      readOnly={!canEdit}
                      value={data.orderBumpName ?? ''}
                      onChange={(e) =>
                        updateNodeData(id, {
                          orderBumpName: e.target.value || undefined,
                        })
                      }
                      placeholder="Order bump (opcional)"
                      className="h-7 rounded-md bg-black/30 border border-white/[0.08] focus:border-amber-400/50 px-2 text-[11.5px] text-zinc-200 placeholder:text-zinc-600 outline-none"
                    />
                    <input
                      type="text"
                      readOnly={!canEdit}
                      value={data.orderBumpPrice ?? ''}
                      onChange={(e) =>
                        updateNodeData(id, {
                          orderBumpPrice: e.target.value || undefined,
                        })
                      }
                      placeholder="R$ bump"
                      className="h-7 rounded-md bg-black/30 border border-white/[0.08] focus:border-amber-400/50 px-2 text-[11.5px] font-mono text-amber-300 placeholder:text-zinc-600 outline-none text-right"
                    />
                  </div>
                </div>
              )}

              {showNoteBox && (
                <textarea
                  ref={textareaRef}
                  readOnly={!canEdit}
                  value={data.description}
                  onChange={(e) =>
                    updateNodeData(id, { description: e.target.value })
                  }
                  onBlur={() => {
                    if (!data.description.trim()) {
                      setIsNoteOpen(false)
                    }
                  }}
                  placeholder="Adicionar nota sobre este link..."
                  rows={2}
                  className="w-full resize-none overflow-hidden bg-white/[0.03] rounded-lg px-2.5 py-2 text-[12px] leading-relaxed text-zinc-200 placeholder:text-zinc-600 outline-none border border-white/[0.07] focus:border-white/20 transition-colors"
                />
              )}

              {(showAddNoteBtn || showTicket) && (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    {showAddNoteBtn && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsNoteOpen(true)
                          requestAnimationFrame(() => {
                            textareaRef.current?.focus()
                          })
                        }}
                        className="inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11px] font-medium text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05] transition-colors cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        Nota
                      </button>
                    )}
                  </div>

                  {showTicket && (
                    <label
                      className={`inline-flex items-center gap-1.5 px-2 h-6 rounded-md border transition-colors ${
                        canEdit
                          ? 'bg-white/[0.03] border-white/[0.07] focus-within:border-white/20'
                          : 'bg-white/[0.02] border-white/[0.05]'
                      }`}
                    >
                      <span className="text-[10px] font-medium text-zinc-500 select-none">
                        Ticket
                      </span>
                      <input
                        type="text"
                        readOnly={!canEdit}
                        value={data.price ?? ''}
                        onChange={(e) =>
                          updateNodeData(id, {
                            price: e.target.value || undefined,
                          })
                        }
                        placeholder="R$ 0"
                        aria-label="Ticket ou preço"
                        className="w-16 bg-transparent text-[10.5px] font-mono text-zinc-200 placeholder:text-zinc-600 outline-none text-right"
                      />
                    </label>
                  )}
                </div>
              )}
            </div>
          )
        })()}
      </div>
      )}

      {/* Full-Screen Lightbox Modal */}
      {lightboxOpen &&
        activeScreenshot &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={data.title || 'Visualização de tela'}
            onClick={(e) => {
              if (e.target === e.currentTarget) setLightboxOpen(false)
            }}
            className="fixed inset-0 z-[9999] bg-black/88 backdrop-blur-sm flex flex-col items-center justify-center p-4 sm:p-8"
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

            <div className="relative flex items-center justify-center gap-3 w-full max-w-[94vw] flex-1 min-h-0">
              {activeScreenshotsList.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setLightboxZoom(1)
                    setLightboxPan({ x: 0, y: 0 })
                    handlePrevScreenshot()
                  }}
                  title="Tela anterior (←)"
                  aria-label="Tela anterior"
                  className="z-20 p-2.5 rounded-full bg-[#141418]/90 hover:bg-[#1C1C22] text-zinc-100 border border-white/10 shadow-xl transition-colors cursor-pointer shrink-0"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}

              <div
                onWheel={(e) => {
                  e.preventDefault()
                  const delta = e.deltaY < 0 ? 0.25 : -0.25
                  setLightboxZoom((prev) => {
                    const next = Math.min(4, Math.max(0.5, Number((prev + delta).toFixed(2))))
                    if (next <= 1) setLightboxPan({ x: 0, y: 0 })
                    return next
                  })
                }}
                onPointerDown={(e) => {
                  if (lightboxZoom <= 1) return
                  e.currentTarget.setPointerCapture(e.pointerId)
                  panDragRef.current = {
                    startX: e.clientX,
                    startY: e.clientY,
                    originX: lightboxPan.x,
                    originY: lightboxPan.y,
                  }
                }}
                onPointerMove={(e) => {
                  if (!panDragRef.current) return
                  setLightboxPan({
                    x: panDragRef.current.originX + (e.clientX - panDragRef.current.startX),
                    y: panDragRef.current.originY + (e.clientY - panDragRef.current.startY),
                  })
                }}
                onPointerUp={() => {
                  panDragRef.current = null
                }}
                onPointerCancel={() => {
                  panDragRef.current = null
                }}
                className={`relative flex items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-[#0A0A0C]/80 max-w-[84vw] max-h-[72vh] ${
                  lightboxZoom > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'
                }`}
                onClick={() => {
                  if (lightboxZoom === 1) {
                    setLightboxZoom(1.75)
                  }
                }}
              >
                <img
                  src={activeScreenshot}
                  alt={`${data.title || 'Tela'} ${safeIndex + 1}`}
                  draggable={false}
                  onContextMenu={!canDownload ? (e) => e.preventDefault() : undefined}
                  style={{
                    transform: `translate(${lightboxPan.x}px, ${lightboxPan.y}px) scale(${lightboxZoom})`,
                    transformOrigin: 'center center',
                  }}
                  className="max-w-[84vw] max-h-[72vh] object-contain select-none transition-transform duration-100 ease-out"
                />
              </div>

              {activeScreenshotsList.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setLightboxZoom(1)
                    setLightboxPan({ x: 0, y: 0 })
                    handleNextScreenshot()
                  }}
                  title="Próxima tela (→)"
                  aria-label="Próxima tela"
                  className="z-20 p-2.5 rounded-full bg-[#141418]/90 hover:bg-[#1C1C22] text-zinc-100 border border-white/10 shadow-xl transition-colors cursor-pointer shrink-0"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* Lightbox Bottom Bar (matching workspace Dark Mode) */}
            <div className="mt-4 flex flex-col items-center gap-2">
              <div className="flex flex-wrap items-center justify-center gap-2">
                {hasMobileScreenshots && (
                  <div className="inline-flex items-center p-0.5 rounded-xl bg-[#141418]/95 border border-white/10 shadow-xl backdrop-blur-md">
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode('desktop')
                        setActiveIndex(0)
                        setLightboxZoom(1)
                        setLightboxPan({ x: 0, y: 0 })
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        effectiveViewMode === 'desktop'
                          ? 'bg-white/[0.12] text-zinc-100 border border-white/10'
                          : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                      }`}
                    >
                      <Monitor className="w-3.5 h-3.5 opacity-85" />
                      Desktop ({screenshots.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode('mobile')
                        setActiveIndex(0)
                        setLightboxZoom(1)
                        setLightboxPan({ x: 0, y: 0 })
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        effectiveViewMode === 'mobile'
                          ? 'bg-white/[0.12] text-zinc-100 border border-white/10'
                          : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                      }`}
                    >
                      <Smartphone className="w-3.5 h-3.5 opacity-85" />
                      Mobile ({mobileScreenshots.length})
                    </button>
                  </div>
                )}

                {/* Zoom Controls */}
                <div className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-[#141418]/95 border border-white/10 shadow-xl backdrop-blur-md">
                  <button
                    type="button"
                    onClick={() => {
                      setLightboxZoom((z) => {
                        const next = Math.max(0.5, Number((z - 0.25).toFixed(2)))
                        if (next <= 1) setLightboxPan({ x: 0, y: 0 })
                        return next
                      })
                    }}
                    title="Diminuir zoom"
                    aria-label="Diminuir zoom"
                    className="p-1 rounded-lg hover:bg-white/[0.08] text-zinc-300 transition-colors cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] font-mono text-zinc-200 tabular-nums min-w-[42px] text-center">
                    {Math.round(lightboxZoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))
                    }
                    title="Aumentar zoom"
                    aria-label="Aumentar zoom"
                    className="p-1 rounded-lg hover:bg-white/[0.08] text-zinc-300 transition-colors cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  {(lightboxZoom !== 1 || lightboxPan.x !== 0 || lightboxPan.y !== 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        setLightboxZoom(1)
                        setLightboxPan({ x: 0, y: 0 })
                      }}
                      title="Resetar zoom"
                      aria-label="Resetar zoom"
                      className="p-1 rounded-lg hover:bg-white/[0.08] text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {activeScreenshotsList.length > 1 && (
                <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#141418]/95 border border-white/10 shadow-xl backdrop-blur-md">
                  <button
                    type="button"
                    onClick={() => {
                      setLightboxZoom(1)
                      setLightboxPan({ x: 0, y: 0 })
                      handlePrevScreenshot()
                    }}
                    aria-label="Tela anterior"
                    className="p-1 rounded-lg hover:bg-white/[0.08] text-zinc-300 transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <span className="text-[11.5px] font-mono text-zinc-200 tabular-nums">
                    {safeIndex + 1} / {activeScreenshotsList.length}
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      setLightboxZoom(1)
                      setLightboxPan({ x: 0, y: 0 })
                      handleNextScreenshot()
                    }}
                    aria-label="Próxima tela"
                    className="p-1 rounded-lg hover:bg-white/[0.08] text-zinc-300 transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <div className="h-4 w-px bg-white/10" />

                  <div className="flex items-center gap-1.5 max-w-[46vw] overflow-x-auto no-scrollbar py-0.5">
                    {activeScreenshotsList.map((src, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setActiveIndex(idx)
                          setLightboxZoom(1)
                          setLightboxPan({ x: 0, y: 0 })
                        }}
                        aria-label={`Ir para tela ${idx + 1}`}
                        className={`w-8 h-8 rounded-md overflow-hidden border transition-all cursor-pointer shrink-0 ${
                          idx === safeIndex
                            ? 'border-indigo-400 ring-1 ring-indigo-400/50 opacity-100'
                            : 'border-white/10 opacity-55 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={src}
                          alt={`Miniatura ${idx + 1}`}
                          draggable={false}
                          onContextMenu={!canDownload ? (e) => e.preventDefault() : undefined}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>

                  {canEdit && (
                    <>
                      <div className="h-4 w-px bg-white/10" />

                      <button
                        type="button"
                        onClick={handleRemoveActiveScreenshot}
                        className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/25 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Remover tela
                      </button>
                    </>
                  )}
                </div>
              )}

              {data.title && (
                <div className="px-3.5 py-1 rounded-full bg-[#141418]/90 border border-white/10 text-[11.5px] text-zinc-300 max-w-[80vw] truncate">
                  {data.title}
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}

export const LinkCard = memo(LinkCardComponent)
