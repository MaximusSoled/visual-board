import { memo, useState } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import { Check, GripHorizontal, Plus, Trash2, X } from 'lucide-react'
import {
  ACCENT_OPTIONS,
  HANDLE_CLASS,
  getAccentOption,
} from '../../constants/accents'
import { useBoardActions } from '../../context/BoardActionsContext'
import type { TodoItem, TodoNode } from '../../types/board'

function TodoCardComponent({ id, data, selected }: NodeProps<TodoNode>) {
  const { updateNodeData, deleteNode } = useBoardActions()
  const [newTaskText, setNewTaskText] = useState('')

  const activeAccent = getAccentOption(data.accent)
  const items = data.items ?? []
  const doneCount = items.filter((item) => item.done).length

  function toggleItem(itemId: string) {
    const nextItems = items.map((item) =>
      item.id === itemId ? { ...item, done: !item.done } : item,
    )
    updateNodeData(id, { items: nextItems })
  }

  function updateItemText(itemId: string, text: string) {
    const nextItems = items.map((item) =>
      item.id === itemId ? { ...item, text } : item,
    )
    updateNodeData(id, { items: nextItems })
  }

  function removeItem(itemId: string) {
    updateNodeData(id, { items: items.filter((item) => item.id !== itemId) })
  }

  function addItem() {
    const trimmed = newTaskText.trim()
    if (!trimmed) return
    const nextItem: TodoItem = {
      id: `todo-${crypto.randomUUID()}`,
      text: trimmed,
      done: false,
    }
    updateNodeData(id, { items: [...items, nextItem] })
    setNewTaskText('')
  }

  return (
    <div
      className={`group relative w-[276px] rounded-xl border transition-all duration-150 ${activeAccent.tintClass} ${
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
      <div className="note-drag-handle flex items-center justify-between px-3 pt-2 pb-1.5 cursor-grab active:cursor-grabbing select-none">
        <div className="flex items-center gap-1.5 text-zinc-600 group-hover:text-zinc-400 transition-colors">
          <GripHorizontal className="w-3.5 h-3.5" />
          <span className="px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/[0.07] text-[10px] font-mono text-zinc-400 tabular-nums">
            {doneCount}/{items.length}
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

          {/* Delete Button */}
          <button
            type="button"
            title="Excluir lista"
            aria-label="Excluir lista"
            onClick={() => deleteNode(id)}
            className={`p-1 rounded-md text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-all duration-150 cursor-pointer ${
              selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Title */}
      <div className="px-3.5 pb-2">
        <input
          type="text"
          value={data.title}
          onChange={(e) => updateNodeData(id, { title: e.target.value })}
          placeholder="Título da lista..."
          className="nodrag w-full bg-transparent text-[14px] font-medium tracking-[-0.01em] text-zinc-100 placeholder:text-zinc-600 outline-none border-none"
        />
      </div>

      {/* Checklist Items */}
      <div className="nodrag px-3 pb-2 flex flex-col gap-1 max-h-[260px] overflow-y-auto">
        {items.map((item) => (
          <div
            key={item.id}
            className="group/item flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-white/[0.04] transition-colors"
          >
            <button
              type="button"
              onClick={() => toggleItem(item.id)}
              aria-label={item.done ? 'Desmarcar tarefa' : 'Concluir tarefa'}
              className={`shrink-0 w-4 h-4 rounded border flex items-center justify-center transition-colors cursor-pointer ${
                item.done
                  ? 'bg-emerald-500/80 border-emerald-400 text-white'
                  : 'border-white/20 hover:border-white/40 bg-white/[0.03]'
              }`}
            >
              {item.done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
            </button>

            <input
              type="text"
              value={item.text}
              onChange={(e) => updateItemText(item.id, e.target.value)}
              placeholder="Tarefa..."
              className={`flex-1 min-w-0 bg-transparent text-[12.5px] outline-none border-none ${
                item.done ? 'line-through text-zinc-500' : 'text-zinc-200'
              }`}
            />

            <button
              type="button"
              onClick={() => removeItem(item.id)}
              title="Remover tarefa"
              aria-label="Remover tarefa"
              className="opacity-0 group-hover/item:opacity-100 p-0.5 rounded text-zinc-500 hover:text-rose-400 transition-opacity cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>

      {/* Add Task Input */}
      <div className="nodrag px-3 pb-3 pt-1 border-t border-white/[0.05]">
        <div className="flex items-center gap-1.5 px-1.5 py-1 rounded-lg bg-white/[0.03] border border-white/[0.05] focus-within:border-white/15 transition-colors">
          <Plus className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
          <input
            type="text"
            value={newTaskText}
            onChange={(e) => setNewTaskText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addItem()
              }
            }}
            placeholder="Nova tarefa..."
            className="flex-1 min-w-0 bg-transparent text-[12px] text-zinc-200 placeholder:text-zinc-600 outline-none border-none"
          />
        </div>
      </div>
    </div>
  )
}

export const TodoCard = memo(TodoCardComponent)
