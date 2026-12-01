import { useState } from 'react'
import { ArrowUpRight, Inbox, Plus, Trash2, X } from 'lucide-react'
import type { UnsortedRecord } from '../../types/board'

interface UnsortedDrawerProps {
  isOpen: boolean
  items: UnsortedRecord[]
  onClose: () => void
  onAdd: (text: string) => void
  onSendToBoard: (item: UnsortedRecord) => void
  onDelete: (id: string) => void
}

export function UnsortedDrawer({
  isOpen,
  items,
  onClose,
  onAdd,
  onSendToBoard,
  onDelete,
}: UnsortedDrawerProps) {
  const [draft, setDraft] = useState('')

  if (!isOpen) return null

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = draft.trim()
    if (!trimmed) return
    onAdd(trimmed)
    setDraft('')
  }

  return (
    <aside
      aria-label="Notas não organizadas"
      className="pointer-events-auto fixed top-20 right-4 bottom-4 w-80 z-30 flex flex-col bg-[#121217]/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.65)] overflow-hidden"
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08]">
        <div className="flex items-center gap-2">
          <Inbox className="w-4 h-4 text-indigo-300" />
          <h2 className="text-[13px] font-semibold text-zinc-100">
            Unsorted
          </h2>
          <span className="px-1.5 py-0.5 rounded-md bg-white/[0.06] text-[10.5px] font-mono text-zinc-400">
            {items.length}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar Unsorted"
          className="p-1 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="p-3 border-b border-white/[0.07] flex items-center gap-1.5"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ideia rápida ou URL..."
          className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-white/[0.05] border border-white/10 focus:border-indigo-400/50 text-[12px] text-zinc-100 placeholder:text-zinc-500 outline-none"
        />
        <button
          type="submit"
          aria-label="Adicionar em Unsorted"
          className="p-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 text-indigo-200 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>
      </form>

      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2">
        {items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-12 text-zinc-500">
            <Inbox className="w-7 h-7 mb-2 opacity-40" />
            <p className="text-[12.5px] font-medium text-zinc-400">
              Caixa de entrada limpa
            </p>
            <p className="text-[11.5px] text-zinc-500 mt-1">
              Capture links e ideias soltas aqui e envie para qualquer board depois.
            </p>
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07] hover:border-white/12 transition-colors flex flex-col gap-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[12.5px] text-zinc-200 break-words leading-relaxed flex-1">
                  {item.text}
                </p>
                <button
                  type="button"
                  onClick={() => onDelete(item.id)}
                  title="Remover"
                  aria-label="Remover item"
                  className="p-1 rounded-lg text-zinc-500 hover:text-rose-300 hover:bg-rose-500/15 transition-colors shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => onSendToBoard(item)}
                className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-indigo-500/20 border border-white/10 hover:border-indigo-400/30 text-[11.5px] font-medium text-zinc-200 hover:text-indigo-200 transition-colors cursor-pointer"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                Enviar para o board
              </button>
            </div>
          ))
        )}
      </div>
    </aside>
  )
}
