import { Fragment, useEffect, useRef, useState } from 'react'
import {
  Archive,
  ChevronDown,
  ChevronRight,
  Download,
  FileCode2,
  FileJson,
  Image as ImageIcon,
  Inbox,
  LayoutTemplate,
  Printer,
  Redo2,
  Search,
  Settings,
  Share2,
  Undo2,
  Upload,
} from 'lucide-react'
import type { BoardRecord, SaveStatus, SharePermission } from '../../types/board'

interface TopBarProps {
  breadcrumbs: BoardRecord[]
  onNavigate: (boardId: string) => void
  saveStatus: SaveStatus
  nodeCount: number
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  onOpenSearch: () => void
  onOpenTemplates: () => void
  unsortedCount: number
  isUnsortedOpen: boolean
  onToggleUnsorted: () => void
  onExportPng: () => void
  onExportMarkdown: () => void
  onExportPdf: () => void
  onExportBackup: () => void
  onExportZip: () => void
  onImportBackup: (file: File) => void
  onOpenSettings: () => void
  onOpenShare?: () => void
  sharePermission?: SharePermission | null
}

export function TopBar({
  breadcrumbs,
  onNavigate,
  saveStatus,
  nodeCount,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onOpenSearch,
  onOpenTemplates,
  unsortedCount,
  isUnsortedOpen,
  onToggleUnsorted,
  onExportPng,
  onExportMarkdown,
  onExportPdf,
  onExportBackup,
  onExportZip,
  onImportBackup,
  onOpenSettings,
  onOpenShare,
  sharePermission = null,
}: TopBarProps) {
  const canEdit = !sharePermission || sharePermission === 'edit'
  const canDownload =
    !sharePermission || sharePermission === 'download' || sharePermission === 'edit'
  const shareModeLabel =
    sharePermission === 'view'
      ? 'Modo Visualização'
      : sharePermission === 'download'
        ? 'Visualização + Download'
        : sharePermission === 'edit'
          ? 'Edição Compartilhada'
          : null
  const itemLabel = nodeCount === 1 ? '1 item' : `${nodeCount} itens`
  const importInputRef = useRef<HTMLInputElement | null>(null)
  const exportMenuRef = useRef<HTMLDivElement | null>(null)
  const [isExportOpen, setIsExportOpen] = useState(false)

  useEffect(() => {
    if (!isExportOpen) return
    function handleOutsideClick(e: MouseEvent) {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(e.target as Node)
      ) {
        setIsExportOpen(false)
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setIsExportOpen(false)
      }
    }
    window.addEventListener('mousedown', handleOutsideClick, true)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('mousedown', handleOutsideClick, true)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isExportOpen])

  function handleImportFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) {
      onImportBackup(file)
    }
    e.target.value = ''
  }

  return (
    <header className="no-print pointer-events-auto flex items-center justify-between gap-3 px-3 py-2 bg-[#111115]/85 backdrop-blur-md border border-white/10 rounded-xl shadow-[0_12px_32px_rgba(0,0,0,0.45)] w-full max-w-full">
      {/* Left: App Mark & Breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={() => {
            if (breadcrumbs.length > 1 && breadcrumbs[0]) {
              onNavigate(breadcrumbs[0].id)
            }
          }}
          className="flex items-center gap-2 shrink-0 cursor-pointer group"
        >
          <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-indigo-500/90 to-violet-600/90 border border-white/15 flex items-center justify-center shadow-inner">
            <svg
              viewBox="0 0 16 16"
              fill="none"
              className="w-3.5 h-3.5 text-white"
              aria-hidden="true"
            >
              <rect
                x="2"
                y="2"
                width="5"
                height="5"
                rx="1.2"
                fill="currentColor"
                fillOpacity="0.95"
              />
              <rect
                x="9"
                y="2"
                width="5"
                height="3.5"
                rx="1"
                fill="currentColor"
                fillOpacity="0.55"
              />
              <rect
                x="2"
                y="9"
                width="5"
                height="5"
                rx="1.2"
                fill="currentColor"
                fillOpacity="0.55"
              />
              <rect
                x="9"
                y="7.5"
                width="5"
                height="6.5"
                rx="1.2"
                fill="currentColor"
                fillOpacity="0.9"
              />
            </svg>
          </div>
          <span className="text-[13px] font-semibold tracking-[-0.01em] text-zinc-100 group-hover:text-white transition-colors">
            Visual Board
          </span>
        </button>

        <ChevronRight className="w-3.5 h-3.5 text-zinc-600 shrink-0" />

        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1 min-w-0"
        >
          {(() => {
            const visibleCrumbs: Array<
              { type: 'crumb'; crumb: BoardRecord } | { type: 'ellipsis' }
            > =
              breadcrumbs.length > 3
                ? [
                    { type: 'crumb', crumb: breadcrumbs[0]! },
                    { type: 'ellipsis' },
                    {
                      type: 'crumb',
                      crumb: breadcrumbs[breadcrumbs.length - 2]!,
                    },
                    {
                      type: 'crumb',
                      crumb: breadcrumbs[breadcrumbs.length - 1]!,
                    },
                  ]
                : breadcrumbs.map((crumb) => ({ type: 'crumb', crumb }))

            return visibleCrumbs.map((entry, index) => {
              if (entry.type === 'ellipsis') {
                return (
                  <Fragment key="ellipsis">
                    <ChevronRight className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
                    <span
                      className="px-1 text-[12px] text-zinc-500 select-none"
                      title={breadcrumbs
                        .slice(1, -2)
                        .map((b) => b.title || 'Sem título')
                        .join(' / ')}
                    >
                      …
                    </span>
                  </Fragment>
                )
              }

              const { crumb } = entry
              const isLast = index === visibleCrumbs.length - 1
              return (
                <Fragment key={crumb.id}>
                  {index > 0 && (
                    <ChevronRight className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
                  )}
                  {isLast ? (
                    <span className="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/[0.08] text-[12px] font-medium text-zinc-100 whitespace-nowrap truncate max-w-[180px]">
                      {crumb.title || 'Sem título'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigate(crumb.id)}
                      className="px-2 py-0.5 rounded-md text-[12px] font-medium text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] transition-colors whitespace-nowrap truncate max-w-[140px] cursor-pointer"
                    >
                      {crumb.title || 'Sem título'}
                    </button>
                  )}
                </Fragment>
              )
            })
          })()}

          <span className="text-[11px] font-mono text-zinc-500 ml-1.5 tabular-nums whitespace-nowrap shrink-0">
            {itemLabel}
          </span>
        </nav>
      </div>

      {/* Right: Actions, Templates, Exportar, Unsorted & Save Indicator */}
      <div className="flex items-center gap-1.5 shrink-0">
        <input
          ref={importInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={handleImportFileChange}
        />

        {/* Share Mode Pill */}
        {shareModeLabel && (
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full border text-[11px] font-medium whitespace-nowrap ${
              sharePermission === 'edit'
                ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
                : sharePermission === 'download'
                  ? 'bg-sky-500/15 border-sky-400/30 text-sky-200'
                  : 'bg-amber-500/15 border-amber-400/30 text-amber-200'
            }`}
          >
            {shareModeLabel}
          </span>
        )}

        {/* Undo / Redo */}
        {canEdit && (
          <div className="flex items-center gap-0.5 pr-1 mr-0.5 border-r border-white/[0.07]">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Desfazer (Ctrl+Z)"
              aria-label="Desfazer"
              className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Refazer (Ctrl+Shift+Z)"
              aria-label="Refazer"
              className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Global Search */}
        <button
          type="button"
          onClick={onOpenSearch}
          title="Buscar (Ctrl+K)"
          aria-label="Busca global"
          className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[11.5px] text-zinc-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <span className="hidden sm:inline">Buscar</span>
          <kbd className="hidden md:inline px-1 py-0.2 rounded bg-white/[0.06] font-mono text-[10px] text-zinc-400">
            Ctrl+K
          </kbd>
        </button>

        {/* Templates */}
        {canEdit && (
          <button
            type="button"
            onClick={onOpenTemplates}
            title="Templates prontos"
            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[11.5px] text-zinc-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <LayoutTemplate className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
            <span className="hidden md:inline">Templates</span>
          </button>
        )}

        {/* Compartilhar */}
        {canEdit && onOpenShare && (
          <button
            type="button"
            onClick={onOpenShare}
            title="Compartilhar funil ou board"
            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-indigo-500/18 hover:bg-indigo-500/28 border border-indigo-400/35 text-[11.5px] font-medium text-indigo-100 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <Share2 className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
            <span className="hidden sm:inline">Compartilhar</span>
          </button>
        )}

        {/* Export Dropdown */}
        {canDownload && (
          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setIsExportOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[11.5px] text-zinc-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <span className="hidden sm:inline">Exportar</span>
              <ChevronDown className="w-3 h-3 text-zinc-500 shrink-0" />
            </button>

            {isExportOpen && (
              <div className="absolute right-0 mt-2 w-52 py-1.5 bg-[#16161C] border border-white/12 rounded-xl shadow-[0_16px_40px_rgba(0,0,0,0.75)] z-50">
                <button
                  type="button"
                  onClick={() => {
                    setIsExportOpen(false)
                    onExportPng()
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[12px] text-zinc-200 hover:bg-white/[0.07] transition-colors cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-indigo-300" />
                  <span>Imagem PNG</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsExportOpen(false)
                    onExportMarkdown()
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[12px] text-zinc-200 hover:bg-white/[0.07] transition-colors cursor-pointer"
                >
                  <FileCode2 className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Markdown (.md)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsExportOpen(false)
                    onExportPdf()
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[12px] text-zinc-200 hover:bg-white/[0.07] transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-amber-300" />
                  <span>PDF / Imprimir</span>
                </button>

                <div className="my-1 border-t border-white/[0.08]" />

                <button
                  type="button"
                  onClick={() => {
                    setIsExportOpen(false)
                    onExportZip()
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[12px] text-zinc-200 hover:bg-white/[0.07] transition-colors cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5 text-indigo-300" />
                  <span>Pacote Completo (.zip)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsExportOpen(false)
                    onExportBackup()
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[12px] text-zinc-200 hover:bg-white/[0.07] transition-colors cursor-pointer"
                >
                  <FileJson className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Backup JSON</span>
                </button>

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsExportOpen(false)
                      importInputRef.current?.click()
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[12px] text-zinc-200 hover:bg-white/[0.07] transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Importar JSON</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Unsorted Pill */}
        {canEdit && (
          <button
            type="button"
            onClick={onToggleUnsorted}
            className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              isUnsortedOpen
                ? 'bg-indigo-500/20 border-indigo-400/40 text-indigo-200'
                : 'bg-white/[0.05] hover:bg-white/[0.09] border-white/10 text-zinc-200'
            }`}
          >
            <Inbox className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
            <span>Unsorted ({unsortedCount})</span>
          </button>
        )}

        {/* Settings Button */}
        {canEdit && (
          <button
            type="button"
            onClick={onOpenSettings}
            title="Configurações & Nuvem"
            aria-label="Configurações & Nuvem"
            className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-300 hover:text-white transition-colors cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Live Save Indicator */}
        <div className="flex items-center gap-2 pl-2.5 ml-0.5 border-l border-white/[0.07]">
          <span
            className={`w-1.5 h-1.5 rounded-full transition-colors duration-200 ${
              saveStatus === 'saving'
                ? 'bg-amber-400 animate-pulse'
                : 'bg-emerald-400'
            }`}
          />
          <span className="hidden lg:inline text-[11.5px] font-medium text-zinc-400 whitespace-nowrap">
            {saveStatus === 'saving'
              ? 'Salvando...'
              : sharePermission === 'edit'
                ? 'Salvo na nuvem'
                : sharePermission
                  ? 'Somente leitura'
                  : 'Salvo localmente'}
          </span>
        </div>
      </div>
    </header>
  )
}
