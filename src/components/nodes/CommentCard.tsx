import { memo, useEffect, useRef } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import {
  CheckCircle2,
  GripHorizontal,
  MessageSquare,
  Trash2,
} from 'lucide-react'
import { HANDLE_CLASS } from '../../constants/accents'
import { useBoardActions } from '../../context/BoardActionsContext'
import type { CommentNode } from '../../types/board'

function CommentCardComponent({ id, data, selected }: NodeProps<CommentNode>) {
  const { updateNodeData, deleteNode } = useBoardActions()
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.max(48, Math.min(el.scrollHeight, 220))}px`
  }, [data.text])

  return (
    <div
      className={`group relative w-[240px] rounded-2xl rounded-bl-sm border bg-[#16161C] transition-all duration-150 ${
        data.resolved ? 'opacity-60' : 'opacity-100'
      } ${
        selected
          ? 'border-amber-400/50 ring-1 ring-amber-500/25 shadow-[0_14px_40px_-10px_rgba(0,0,0,0.85)]'
          : 'border-amber-400/20 hover:border-amber-400/40 shadow-[0_10px_30px_-10px_rgba(0,0,0,0.75)]'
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

      {/* Header */}
      <div className="note-drag-handle flex items-center justify-between px-3 pt-2.5 pb-1 cursor-grab active:cursor-grabbing select-none">
        <div className="flex items-center gap-1.5 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-400 shrink-0" />
          <MessageSquare className="w-3 h-3 text-amber-400 shrink-0" />
          <input
            type="text"
            value={data.author}
            onChange={(e) => updateNodeData(id, { author: e.target.value })}
            placeholder="Autor..."
            className="nodrag w-24 bg-transparent text-[11.5px] font-medium text-amber-200 placeholder:text-zinc-600 outline-none border-none truncate"
          />
        </div>

        <button
          type="button"
          title="Excluir comentário"
          aria-label="Excluir comentário"
          onClick={() => deleteNode(id)}
          className={`nodrag p-1 rounded-md text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-all duration-150 cursor-pointer ${
            selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Body */}
      <div className="px-3 pb-2.5 flex flex-col gap-2">
        <textarea
          ref={textareaRef}
          value={data.text}
          onChange={(e) => updateNodeData(id, { text: e.target.value })}
          placeholder="Escreva um comentário ou feedback..."
          rows={2}
          className="nodrag nowheel note-textarea w-full resize-none bg-transparent text-[12.5px] leading-[1.5] text-zinc-200 placeholder:text-zinc-600 outline-none border-none"
        />

        <div className="nodrag flex items-center justify-end pt-1.5 border-t border-white/[0.06]">
          <button
            type="button"
            onClick={() => updateNodeData(id, { resolved: !data.resolved })}
            className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium border transition-colors cursor-pointer ${
              data.resolved
                ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/10 text-zinc-300'
            }`}
          >
            <CheckCircle2 className="w-3 h-3" />
            <span>{data.resolved ? 'Resolvido' : 'Resolver'}</span>
          </button>
        </div>
      </div>
    </div>
  )
}

export const CommentCard = memo(CommentCardComponent)
