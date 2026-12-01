import { useEffect, useState } from 'react'
import {
  CheckSquare,
  Columns3,
  File,
  FileText,
  Folder,
  Image as ImageIcon,
  Link2,
  MessageSquare,
  RotateCcw,
  StickyNote,
  Trash2,
  Video,
  X,
} from 'lucide-react'
import { db } from '../../db/boardDb'
import type { TrashRecord } from '../../types/board'
import { resolveCaptureFileUrl } from '../../utils/captureClient'

interface TrashDrawerProps {
  isOpen: boolean
  items: TrashRecord[]
  boardNamesById?: Record<string, string>
  onClose: () => void
  onRestore: (trashId: string) => void
  onDeleteForever: (trashId: string) => void
  onEmptyTrash: () => void
}

const NODE_TYPE_LABELS: Record<string, string> = {
  note: 'Nota',
  document: 'Documento',
  link: 'Link',
  todo: 'To-do',
  image: 'Imagem',
  file: 'Arquivo',
  swatch: 'Cor',
  comment: 'Comentário',
  column: 'Coluna',
  subboard: 'Sub-board',
  adcreative: 'Criativo',
}

function getTrashItemTitle(item: TrashRecord): string {
  const data = item.node.data
  if (item.node.type === 'adcreative') {
    const advertiser =
      typeof data.advertiserName === 'string' ? data.advertiserName.trim() : ''
    const fileName =
      typeof data.fileName === 'string' ? data.fileName.trim() : ''
    const rank = typeof data.rank === 'number' ? `#${data.rank} ` : ''
    if (advertiser) return `${rank}${advertiser}`
    if (fileName) return `${rank}${fileName}`
  }
  if (typeof data.title === 'string' && data.title.trim()) return data.title.trim()
  if (typeof data.label === 'string' && data.label.trim()) return data.label.trim()
  if (typeof data.name === 'string' && data.name.trim()) return data.name.trim()
  if (typeof data.caption === 'string' && data.caption.trim()) return data.caption.trim()
  if (typeof data.fileName === 'string' && data.fileName.trim()) return data.fileName.trim()
  if (typeof data.url === 'string' && data.url.trim()) return data.url.trim()
  if (typeof data.color === 'string' && data.color.trim()) return data.color.trim().toUpperCase()
  if (typeof data.text === 'string' && data.text.trim()) {
    return data.text.trim().slice(0, 48)
  }
  if (typeof data.body === 'string' && data.body.trim()) {
    return data.body.trim().slice(0, 48)
  }
  return 'Cartão sem título'
}

function getTrashItemSnippet(item: TrashRecord): string {
  const data = item.node.data
  const type = item.node.type

  if (type === 'todo') {
    const items = Array.isArray(data.items) ? data.items : []
    const doneCount = items.filter(
      (t) => typeof t === 'object' && t !== null && (t as { done?: boolean }).done,
    ).length
    if (items.length === 0) return 'Lista vazia'
    return `${items.length} ${items.length === 1 ? 'tarefa' : 'tarefas'} (${doneCount} concluídas)`
  }

  if (type === 'column') {
    const items = Array.isArray(data.items) ? data.items : []
    return `${items.length} ${items.length === 1 ? 'card na coluna' : 'cards na coluna'}`
  }

  if (type === 'swatch') {
    return typeof data.color === 'string' && data.color.trim()
      ? data.color.trim().toUpperCase()
      : ''
  }

  if (type === 'adcreative') {
    if (typeof data.adText === 'string' && data.adText.trim()) {
      return data.adText.trim()
    }
    if (typeof data.ctaUrl === 'string' && data.ctaUrl.trim()) {
      return data.ctaUrl.trim()
    }
    if (typeof data.fileName === 'string' && data.fileName.trim()) {
      return data.fileName.trim()
    }
    return ''
  }

  if (type === 'link') {
    if (typeof data.description === 'string' && data.description.trim()) {
      return data.description.trim()
    }
    if (typeof data.url === 'string' && data.url.trim()) {
      return data.url.trim()
    }
    return ''
  }

  if (typeof data.body === 'string' && data.body.trim()) return data.body.trim()
  if (typeof data.content === 'string' && data.content.trim()) return data.content.trim()
  if (typeof data.adText === 'string' && data.adText.trim()) return data.adText.trim()
  if (typeof data.text === 'string' && data.text.trim()) return data.text.trim()
  if (typeof data.caption === 'string' && data.caption.trim()) return data.caption.trim()
  if (typeof data.url === 'string' && data.url.trim()) return data.url.trim()
  if (typeof data.name === 'string' && data.name.trim()) return data.name.trim()
  return ''
}

function formatDeletedAt(deletedAt: number): string {
  const diffMs = Math.max(0, Date.now() - deletedAt)
  const diffMin = Math.floor(diffMs / 60_000)
  if (diffMin < 1) return 'agora mesmo'
  if (diffMin < 60) return `há ${diffMin} min`
  const diffHours = Math.floor(diffMin / 60)
  if (diffHours < 24) return `há ${diffHours}h`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays === 1) return 'ontem'
  if (diffDays < 7) return `há ${diffDays} dias`
  return new Date(deletedAt).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  })
}

function renderTrashThumbnail(item: TrashRecord) {
  const data = item.node.data
  const type = item.node.type

  const imageSrc =
    type === 'image' && typeof data.src === 'string' && data.src.trim()
      ? data.src
      : type === 'link' &&
          Array.isArray(data.screenshots) &&
          typeof data.screenshots[0] === 'string' &&
          data.screenshots[0].trim()
        ? data.screenshots[0]
        : type === 'adcreative' &&
            typeof data.imageUrl === 'string' &&
            data.imageUrl.trim()
          ? resolveCaptureFileUrl(data.imageUrl)
          : null

  if (imageSrc) {
    return (
      <img
        src={imageSrc}
        alt=""
        className="w-12 h-12 rounded-lg object-cover border border-white/10 bg-black/40 shrink-0"
      />
    )
  }

  if (type === 'swatch') {
    const color =
      typeof data.color === 'string' && data.color.trim()
        ? data.color.trim()
        : '#6366f1'
    return (
      <div
        className="w-10 h-10 rounded-lg border border-white/15 shrink-0 shadow-inner"
        style={{ backgroundColor: color }}
        aria-hidden="true"
      />
    )
  }

  let Icon = FileText
  let iconColorClass = 'text-zinc-300'
  if (type === 'note') {
    Icon = StickyNote
    iconColorClass = 'text-amber-300'
  } else if (type === 'document') {
    Icon = FileText
    iconColorClass = 'text-sky-300'
  } else if (type === 'subboard') {
    Icon = Folder
    iconColorClass = 'text-indigo-300'
  } else if (type === 'todo') {
    Icon = CheckSquare
    iconColorClass = 'text-emerald-300'
  } else if (type === 'column') {
    Icon = Columns3
    iconColorClass = 'text-violet-300'
  } else if (type === 'adcreative') {
    Icon = Video
    iconColorClass = 'text-rose-300'
  } else if (type === 'comment') {
    Icon = MessageSquare
    iconColorClass = 'text-amber-200'
  } else if (type === 'file') {
    Icon = File
    iconColorClass = 'text-zinc-300'
  } else if (type === 'link') {
    Icon = Link2
    iconColorClass = 'text-indigo-300'
  } else if (type === 'image') {
    Icon = ImageIcon
    iconColorClass = 'text-sky-300'
  }

  return (
    <div className="w-10 h-10 rounded-lg bg-white/[0.05] border border-white/[0.08] flex items-center justify-center shrink-0">
      <Icon className={`w-4 h-4 ${iconColorClass}`} />
    </div>
  )
}

export function TrashDrawer({
  isOpen,
  items,
  boardNamesById,
  onClose,
  onRestore,
  onDeleteForever,
  onEmptyTrash,
}: TrashDrawerProps) {
  const [loadedBoardNames, setLoadedBoardNames] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!isOpen) return
    let cancelled = false
    db.boards
      .toArray()
      .then((boards) => {
        if (cancelled) return
        const map: Record<string, string> = {}
        for (const board of boards) {
          map[board.id] = board.title || 'Sem título'
        }
        setLoadedBoardNames(map)
      })
      .catch(() => {
        // Ignore transient IndexedDB read errors
      })
    return () => {
      cancelled = true
    }
  }, [isOpen, items.length])

  if (!isOpen) return null

  const mergedBoardNames = { ...loadedBoardNames, ...boardNamesById }

  return (
    <aside
      aria-label="Lixeira"
      className="pointer-events-auto fixed top-20 right-4 bottom-4 w-[348px] max-w-[calc(100vw-2rem)] z-30 flex flex-col bg-[#121217]/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.65)] overflow-hidden"
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08]">
        <div className="flex items-center gap-2">
          <Trash2 className="w-4 h-4 text-zinc-400" />
          <h2 className="text-[13px] font-semibold text-zinc-100">
            Lixeira
          </h2>
          <span className="px-1.5 py-0.5 rounded-md bg-white/[0.06] text-[10.5px] font-mono text-zinc-400">
            {items.length}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {items.length > 0 && (
            <button
              type="button"
              onClick={onEmptyTrash}
              className="px-2 py-1 rounded-lg text-[11px] font-medium text-rose-300/90 hover:text-rose-200 hover:bg-rose-500/15 transition-colors cursor-pointer"
            >
              Esvaziar lixeira
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar lixeira"
            className="p-1 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2.5">
        {items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-12 text-zinc-500">
            <Trash2 className="w-7 h-7 mb-2 opacity-40" />
            <p className="text-[12.5px] font-medium text-zinc-400">
              Lixeira vazia
            </p>
            <p className="text-[11.5px] text-zinc-500 mt-1">
              Cartões excluídos aparecem aqui para restauração rápida.
            </p>
          </div>
        ) : (
          items.map((item) => {
            const typeLabel = NODE_TYPE_LABELS[item.node.type] ?? item.node.type
            const title = getTrashItemTitle(item)
            const snippet = getTrashItemSnippet(item)
            const originBoardName =
              mergedBoardNames[item.originalBoardId] || 'Board removido'
            const deletedLabel = formatDeletedAt(item.deletedAt)

            return (
              <div
                key={item.id}
                className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07] hover:border-white/12 transition-colors flex flex-col gap-2.5"
              >
                <div className="flex items-start gap-2.5">
                  {renderTrashThumbnail(item)}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5 mb-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="inline-block px-1.5 py-0.5 rounded bg-white/[0.06] text-[10px] font-medium text-zinc-300 shrink-0">
                          {typeLabel}
                        </span>
                        <span
                          className="text-[10.5px] text-zinc-400 truncate"
                          title={`De: ${originBoardName}`}
                        >
                          De: {originBoardName}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteForever(item.id)}
                        title="Excluir permanentemente"
                        aria-label="Excluir permanentemente"
                        className="p-1 -mr-1 -mt-0.5 rounded-lg text-zinc-500 hover:text-rose-300 hover:bg-rose-500/15 transition-colors shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <p className="text-[12.5px] font-semibold text-zinc-100 truncate leading-snug">
                      {title}
                    </p>

                    {snippet && snippet !== title && (
                      <p className="text-[11px] text-zinc-400 line-clamp-2 leading-snug mt-0.5">
                        {snippet}
                      </p>
                    )}

                    <p className="text-[10px] text-zinc-500 mt-1">
                      Excluído {deletedLabel}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onRestore(item.id)}
                  className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/25 text-[11.5px] font-medium text-indigo-200 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restaurar neste board
                </button>
              </div>
            )
          })
        )}
      </div>
    </aside>
  )
}
