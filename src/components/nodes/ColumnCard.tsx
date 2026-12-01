import { memo } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import {
  ArrowDown,
  ArrowUp,
  GripHorizontal,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import {
  ACCENT_OPTIONS,
  HANDLE_CLASS,
  getAccentOption,
} from '../../constants/accents'
import { useBoardActions } from '../../context/BoardActionsContext'
import type { ColumnItem, ColumnNode, NoteAccentColor } from '../../types/board'

const ACCENT_CYCLE: NoteAccentColor[] = [
  'neutral',
  'indigo',
  'emerald',
  'amber',
  'rose',
]

function nextAccent(current: NoteAccentColor): NoteAccentColor {
  const index = ACCENT_CYCLE.indexOf(current)
  return ACCENT_CYCLE[(index + 1) % ACCENT_CYCLE.length]
}

function ColumnCardComponent({ id, data, selected }: NodeProps<ColumnNode>) {
  const { updateNodeData, deleteNode } = useBoardActions()
  const activeAccent = getAccentOption(data.accent)
  const items = data.items ?? []

  function updateItem(itemId: string, patch: Partial<ColumnItem>) {
    const nextItems = items.map((item) =>
      item.id === itemId ? { ...item, ...patch } : item,
    )
    updateNodeData(id, { items: nextItems })
  }

  function addItem() {
    const newItem: ColumnItem = {
      id: `col-item-${crypto.randomUUID()}`,
      title: '',
      body: '',
      accent: 'neutral',
    }
    updateNodeData(id, { items: [...items, newItem] })
  }

  function removeItem(itemId: string) {
    updateNodeData(id, { items: items.filter((item) => item.id !== itemId) })
  }

  function moveItem(index: number, direction: -1 | 1) {
    const targetIndex = index + direction
    if (targetIndex < 0 || targetIndex >= items.length) return
    const nextItems = [...items]
    const [moved] = nextItems.splice(index, 1)
    nextItems.splice(targetIndex, 0, moved)
    updateNodeData(id, { items: nextItems })
  }

  return (
    <div
      className={`group relative w-[300px] rounded-xl border transition-all duration-150 ${activeAccent.tintClass} ${
        selected
          ? 'border-indigo-400/50 ring-1 ring-indigo-500/30 shadow-[0_14px_40px_-10px_rgba(0,0,0,0.85)]'
          : 'border-white/[0.08] hover:border-white/[0.18] shadow-[0_10px_30px_-10px_rgba(0,0,0,0.75)]'
      }`}
    >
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

      {/* Drag Handle Header */}
      <div className="note-drag-handle flex items-center justify-between px-3 pt-2 pb-1 cursor-grab active:cursor-grabbing select-none">
        <div className="flex items-center gap-1.5 text-zinc-600 group-hover:text-zinc-400 transition-colors">
          <GripHorizontal className="w-3.5 h-3.5" />
          <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            Coluna
          </span>
        </div>

        <div className="nodrag flex items-center gap-2">
          {/* Color Picker Dots */}
          <div
            className={`flex items-center gap-1.5 transition-opacity duration-150 ${
              selected ? 'opacity-100' : 'opacity-40 group-hover:opacity-100'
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
                  className={`w-2.5 h-2.5 rounded-full transition-transform duration-150 cursor-pointer ${option.dotClass} ${
                    isActive
                      ? 'scale-110 ring-2 ring-white/40 ring-offset-1 ring-offset-[#141418]'
                      : 'opacity-65 hover:opacity-100 hover:scale-110'
                  }`}
                />
              )
            })}
          </div>

          {/* Delete Column Button */}
          <button
            type="button"
            title="Excluir coluna"
            aria-label="Excluir coluna"
            onClick={() => deleteNode(id)}
            className={`p-1 rounded-md text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-all duration-150 cursor-pointer ${
              selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Column Title & Count Badge */}
      <div className="px-3.5 pb-2.5 pt-0.5 flex items-center justify-between gap-2 border-b border-white/[0.06]">
        <input
          type="text"
          value={data.title}
          onChange={(e) => updateNodeData(id, { title: e.target.value })}
          placeholder="Título da coluna..."
          className="nodrag min-w-0 flex-1 bg-transparent text-[13.5px] font-semibold tracking-[-0.01em] text-zinc-100 placeholder:text-zinc-600 outline-none border-none"
        />
        <span className="shrink-0 px-1.5 py-0.5 rounded-md bg-white/[0.06] border border-white/[0.08] text-[10.5px] font-mono text-zinc-400 tabular-nums">
          {items.length}
        </span>
      </div>

      {/* Vertical Stack of ColumnItem Cards */}
      <div className="nodrag nowheel p-2.5 flex flex-col gap-2 max-h-[420px] overflow-y-auto">
        {items.length === 0 ? (
          <div className="py-5 px-3 rounded-lg border border-dashed border-white/[0.08] text-center text-[11.5px] text-zinc-500">
            Nenhum card nesta coluna
          </div>
        ) : (
          items.map((item, index) => {
            const itemAccent = getAccentOption(item.accent)
            return (
              <div
                key={item.id}
                className={`group/item relative rounded-lg bg-[#1A1A21] border border-white/[0.07] border-l-2 ${itemAccent.leftBorderClass} p-2.5 transition-colors hover:border-white/[0.14]`}
              >
                <div className="flex items-start justify-between gap-1.5 mb-1">
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <button
                      type="button"
                      title="Alternar cor do card"
                      aria-label="Alternar cor do card"
                      onClick={() =>
                        updateItem(item.id, { accent: nextAccent(item.accent) })
                      }
                      className={`shrink-0 w-2 h-2 rounded-full ${itemAccent.dotClass} opacity-80 hover:opacity-100 hover:scale-125 transition-all cursor-pointer`}
                    />
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) =>
                        updateItem(item.id, { title: e.target.value })
                      }
                      placeholder="Título do card..."
                      className="min-w-0 flex-1 bg-transparent text-[12.5px] font-medium text-zinc-100 placeholder:text-zinc-600 outline-none border-none"
                    />
                  </div>

                  {/* Reorder & Remove Actions */}
                  <div className="flex items-center gap-0.5 opacity-0 group-hover/item:opacity-100 transition-opacity shrink-0">
                    <button
                      type="button"
                      title="Mover para cima"
                      aria-label="Mover para cima"
                      disabled={index === 0}
                      onClick={() => moveItem(index, -1)}
                      className="p-0.5 rounded text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      title="Mover para baixo"
                      aria-label="Mover para baixo"
                      disabled={index === items.length - 1}
                      onClick={() => moveItem(index, 1)}
                      className="p-0.5 rounded text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      title="Remover card"
                      aria-label="Remover card"
                      onClick={() => removeItem(item.id)}
                      className="p-0.5 rounded text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <textarea
                  value={item.body}
                  onChange={(e) => updateItem(item.id, { body: e.target.value })}
                  placeholder="Detalhes..."
                  rows={2}
                  className="w-full resize-none bg-transparent text-[11.5px] leading-[1.45] text-zinc-400 placeholder:text-zinc-600/80 outline-none border-none"
                />
              </div>
            )
          })
        )}
      </div>

      {/* Footer: + Adicionar card */}
      <div className="px-2.5 pb-2.5 pt-0.5">
        <button
          type="button"
          onClick={addItem}
          className="nodrag w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-[12px] font-medium text-zinc-400 hover:text-zinc-100 bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.06] hover:border-white/[0.12] transition-all duration-150 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Adicionar card</span>
        </button>
      </div>
    </div>
  )
}

export const ColumnCard = memo(ColumnCardComponent)
