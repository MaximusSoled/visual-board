import { useEffect, useRef, useState } from 'react'
import { FolderKanban, Search, StickyNote, X } from 'lucide-react'
import { searchAllBoardsAndNodes } from '../../db/boardDb'
import type { SearchResultItem } from '../../types/board'

interface SearchModalProps {
  isOpen: boolean
  onClose: () => void
  onSelectBoard: (boardId: string) => void
}

export function SearchModal({
  isOpen,
  onClose,
  onSelectBoard,
}: SearchModalProps) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResultItem[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!isOpen) return
    requestAnimationFrame(() => {
      inputRef.current?.focus()
    })
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const trimmed = query.trim()
    if (!trimmed) return

    let active = true
    const timer = setTimeout(() => {
      setIsSearching(true)
      void searchAllBoardsAndNodes(trimmed).then((items) => {
        if (!active) return
        setResults(items)
        setIsSearching(false)
      })
    }, 120)

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [isOpen, query])

  function handleClose() {
    setQuery('')
    setResults([])
    setIsSearching(false)
    onClose()
  }

  function handleQueryChange(value: string) {
    setQuery(value)
    if (!value.trim()) {
      setResults([])
      setIsSearching(false)
    }
  }

  if (!isOpen) return null

  return (
    <div
      onClick={handleClose}
      className="fixed inset-0 z-50 flex items-start justify-center pt-24 px-4 bg-black/60 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Busca global"
        className="w-full max-w-lg bg-[#141419]/95 border border-white/12 rounded-2xl shadow-[0_24px_64px_rgba(0,0,0,0.75)] overflow-hidden"
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-white/[0.08]">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                handleClose()
              } else if (e.key === 'Enter' && results[0]) {
                e.preventDefault()
                onSelectBoard(results[0].boardId)
                handleClose()
              }
            }}
            placeholder="Buscar boards, notas, links e tarefas..."
            className="flex-1 bg-transparent text-[13.5px] text-zinc-100 placeholder:text-zinc-500 outline-none"
          />
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar busca"
            className="p-1 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {!query.trim() ? (
            <div className="py-10 text-center text-[12px] text-zinc-500">
              Digite para buscar em todos os boards do workspace.
            </div>
          ) : isSearching ? (
            <div className="py-10 text-center text-[12px] text-zinc-500">
              Buscando...
            </div>
          ) : results.length === 0 ? (
            <div className="py-10 text-center text-[12px] text-zinc-500">
              Nenhum resultado encontrado para "{query}".
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              {results.map((item) => (
                <button
                  key={`${item.kind}-${item.id}`}
                  type="button"
                  onClick={() => {
                    onSelectBoard(item.boardId)
                    handleClose()
                  }}
                  className="w-full text-left flex items-start gap-3 px-3 py-2.5 rounded-xl hover:bg-white/[0.06] transition-colors cursor-pointer group"
                >
                  <div className="mt-0.5 p-1.5 rounded-lg bg-white/[0.05] border border-white/[0.08] text-zinc-300 group-hover:text-indigo-300 group-hover:border-indigo-400/30 transition-colors shrink-0">
                    {item.kind === 'board' ? (
                      <FolderKanban className="w-3.5 h-3.5" />
                    ) : (
                      <StickyNote className="w-3.5 h-3.5" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-medium text-zinc-100 truncate">
                        {item.title}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-white/[0.05] text-[10px] text-zinc-400 shrink-0">
                        {item.boardTitle}
                      </span>
                    </div>
                    {item.snippet && (
                      <p className="text-[11.5px] text-zinc-500 truncate mt-0.5">
                        {item.snippet}
                      </p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
