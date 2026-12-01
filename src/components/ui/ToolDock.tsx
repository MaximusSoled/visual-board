import { useEffect, useRef, useState } from 'react'
import {
  CheckSquare,
  Columns3,
  FilePlus2,
  FileText,
  FolderKanban,
  Image as ImageIcon,
  Keyboard,
  LayoutTemplate,
  Link2,
  Maximize2,
  MessageSquarePlus,
  Palette,
  PenTool,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react'

interface ToolDockProps {
  onAddNote: () => void
  onAddDocument: () => void
  onAddLink: () => void
  onAddTodo: () => void
  onAddSubboard: () => void
  onAddColumn: () => void
  onAddSwatch: () => void
  onAddComment: () => void
  onAddImages: (files: FileList | File[]) => void
  onAddFiles: (files: FileList | File[]) => void
  onOpenTemplates: () => void
  onFitView: () => void
  isDrawMode: boolean
  onToggleDrawMode: () => void
  trashCount: number
  isTrashOpen: boolean
  onToggleTrash: () => void
}

const SHORTCUTS = [
  { key: 'N', label: 'Nova nota no centro' },
  { key: 'L', label: 'Novo link no centro' },
  { key: 'T', label: 'Nova lista de tarefas' },
  { key: 'B', label: 'Novo sub-board no centro' },
  { key: 'C', label: 'Nova coluna no centro' },
  { key: 'D', label: 'Modo desenho livre' },
  { key: 'Ctrl+K', label: 'Busca global' },
  { key: 'Ctrl+D', label: 'Duplicar seleção' },
  { key: 'Ctrl+Z', label: 'Desfazer / Refazer' },
  { key: 'Ctrl+V', label: 'Colar imagem ou link' },
  { key: 'Del', label: 'Excluir seleção' },
]

export function ToolDock({
  onAddNote,
  onAddDocument,
  onAddLink,
  onAddTodo,
  onAddSubboard,
  onAddColumn,
  onAddSwatch,
  onAddComment,
  onAddImages,
  onAddFiles,
  onOpenTemplates,
  onFitView,
  isDrawMode,
  onToggleDrawMode,
  trashCount,
  isTrashOpen,
  onToggleTrash,
}: ToolDockProps) {
  const [showShortcuts, setShowShortcuts] = useState(false)
  const dockRef = useRef<HTMLDivElement | null>(null)
  const imageInputRef = useRef<HTMLInputElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!showShortcuts) return
    function handleOutsideClick(e: MouseEvent) {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setShowShortcuts(false)
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setShowShortcuts(false)
      }
    }
    window.addEventListener('mousedown', handleOutsideClick, true)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('mousedown', handleOutsideClick, true)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [showShortcuts])

  function handleImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files
    if (files && files.length > 0) {
      onAddImages(files)
    }
    e.target.value = ''
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files
    if (files && files.length > 0) {
      onAddFiles(files)
    }
    e.target.value = ''
  }

  return (
    <div
      ref={dockRef}
      className="no-print pointer-events-auto relative flex items-start gap-2.5"
    >
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={handleImageChange}
      />
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFileChange}
      />

      <aside
        aria-label="Ferramentas do board"
        className="flex flex-col items-center gap-0.5 px-2 py-2 max-h-[calc(100vh-90px)] overflow-y-auto no-scrollbar bg-[#111115]/90 backdrop-blur-md border border-white/10 rounded-xl shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
      >
        <DockButton label="Nota" shortcut="N" onClick={onAddNote} accent>
          <StickyNote className="w-4 h-4" />
        </DockButton>

        <DockButton label="Documento" onClick={onAddDocument}>
          <FileText className="w-4 h-4" />
        </DockButton>

        <DockButton label="Link" shortcut="L" onClick={onAddLink}>
          <Link2 className="w-4 h-4" />
        </DockButton>

        <DockButton label="To-do" shortcut="T" onClick={onAddTodo}>
          <CheckSquare className="w-4 h-4" />
        </DockButton>

        <DockButton label="Board" shortcut="B" onClick={onAddSubboard}>
          <FolderKanban className="w-4 h-4" />
        </DockButton>

        <DockButton label="Coluna" shortcut="C" onClick={onAddColumn}>
          <Columns3 className="w-4 h-4" />
        </DockButton>

        <DockButton label="Cor (Swatch)" onClick={onAddSwatch}>
          <Palette className="w-4 h-4" />
        </DockButton>

        <DockButton label="Comentário" onClick={onAddComment}>
          <MessageSquarePlus className="w-4 h-4" />
        </DockButton>

        <DockButton
          label="Imagem"
          onClick={() => imageInputRef.current?.click()}
        >
          <ImageIcon className="w-4 h-4" />
        </DockButton>

        <DockButton
          label="Arquivo"
          onClick={() => fileInputRef.current?.click()}
        >
          <FilePlus2 className="w-4 h-4" />
        </DockButton>

        <DockButton
          label="Desenhar"
          shortcut="D"
          active={isDrawMode}
          onClick={onToggleDrawMode}
        >
          <PenTool className="w-4 h-4" />
        </DockButton>

        <DockButton label="Templates" onClick={onOpenTemplates}>
          <LayoutTemplate className="w-4 h-4" />
        </DockButton>

        <div className="w-5 h-px bg-white/[0.08] my-0.5 shrink-0" />

        <DockButton label="Centralizar" onClick={onFitView}>
          <Maximize2 className="w-4 h-4" />
        </DockButton>

        <DockButton
          label="Atalhos"
          active={showShortcuts}
          onClick={() => setShowShortcuts((prev) => !prev)}
        >
          <Keyboard className="w-4 h-4" />
        </DockButton>

        <DockButton
          label="Lixeira"
          active={isTrashOpen}
          badge={trashCount > 0 ? trashCount : undefined}
          onClick={onToggleTrash}
        >
          <Trash2 className="w-4 h-4" />
        </DockButton>
      </aside>

      {/* Shortcuts Popover */}
      {showShortcuts && (
        <div className="w-64 p-3 bg-[#141418]/95 backdrop-blur-md border border-white/10 rounded-xl shadow-[0_16px_40px_rgba(0,0,0,0.65)]">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[12px] font-medium text-zinc-200">
              Atalhos & Navegação
            </span>
            <button
              type="button"
              onClick={() => setShowShortcuts(false)}
              aria-label="Fechar atalhos"
              className="p-0.5 rounded text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex flex-col gap-2">
            {SHORTCUTS.map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between text-[11.5px]"
              >
                <span className="text-zinc-400">{item.label}</span>
                <kbd className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10 font-mono text-[10.5px] text-zinc-200">
                  {item.key}
                </kbd>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

interface DockButtonProps {
  label: string
  shortcut?: string
  accent?: boolean
  active?: boolean
  badge?: number
  onClick: () => void
  children: React.ReactNode
}

function DockButton({
  label,
  shortcut,
  accent,
  active,
  badge,
  onClick,
  children,
}: DockButtonProps) {
  const fullTitle = shortcut ? `${label} (${shortcut})` : label
  return (
    <button
      type="button"
      onClick={onClick}
      title={fullTitle}
      aria-label={fullTitle}
      className={`group relative shrink-0 flex items-center justify-center w-8 h-8 rounded-lg transition-all duration-150 cursor-pointer ${
        accent
          ? 'text-indigo-300 bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/20 hover:border-indigo-400/40'
          : active
            ? 'text-zinc-100 bg-white/[0.1] border border-white/15'
            : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.07] border border-transparent'
      }`}
    >
      {children}

      {badge !== undefined && badge > 0 && (
        <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500/90 text-[9px] font-semibold text-white flex items-center justify-center tabular-nums shadow pointer-events-none">
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </button>
  )
}
