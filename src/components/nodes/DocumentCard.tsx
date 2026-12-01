import { memo } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import { FileText, GripHorizontal, Maximize2, Trash2 } from 'lucide-react'
import {
  ACCENT_OPTIONS,
  HANDLE_CLASS,
  getAccentOption,
} from '../../constants/accents'
import { useBoardActions } from '../../context/BoardActionsContext'
import type { DocumentNode } from '../../types/board'

function countWords(text: string): number {
  const trimmed = text.trim()
  if (!trimmed) return 0
  return trimmed.split(/\s+/).length
}

function DocumentCardComponent({
  id,
  data,
  selected,
}: NodeProps<DocumentNode>) {
  const { updateNodeData, deleteNode, openDocument, canEdit } = useBoardActions()
  const activeAccent = getAccentOption(data.accent)
  const words = countWords(data.content)
  const preview = data.content
    .replace(/^#+\s+/gm, '')
    .replace(/[*_`>-]/g, '')
    .trim()

  return (
    <div
      onDoubleClick={() => openDocument(id)}
      className={`group relative w-[250px] rounded-xl border transition-all duration-150 ${activeAccent.tintClass} ${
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

      {/* Header */}
      <div className="note-drag-handle flex items-center justify-between px-3 pt-2 pb-1.5 cursor-grab active:cursor-grabbing select-none">
        <div className="flex items-center gap-1.5">
          <GripHorizontal className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-400 transition-colors" />
          <span
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-medium ${activeAccent.iconBgClass} ${activeAccent.iconTextClass}`}
          >
            <FileText className="w-2.5 h-2.5" />
            Doc
          </span>
        </div>

        {canEdit && (
          <div className="nodrag flex items-center gap-2">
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

            <button
              type="button"
              title="Excluir documento"
              aria-label="Excluir documento"
              onClick={() => deleteNode(id)}
              className={`p-1 rounded-md text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-all duration-150 cursor-pointer ${
                selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="px-3.5 pb-3.5 pt-0.5 flex flex-col gap-2">
        <input
          type="text"
          readOnly={!canEdit}
          value={data.title}
          onChange={(e) => updateNodeData(id, { title: e.target.value })}
          placeholder="Título do documento..."
          className="nodrag w-full bg-transparent text-[13.5px] font-semibold tracking-[-0.01em] text-zinc-100 placeholder:text-zinc-600 outline-none border-none"
        />

        <p className="text-[12px] leading-[1.5] text-zinc-400 line-clamp-3 min-h-[54px]">
          {preview || 'Documento em branco. Clique abaixo para começar a escrever...'}
        </p>

        <div className="nodrag flex items-center justify-between pt-2 border-t border-white/[0.06]">
          <span className="text-[10.5px] font-mono text-zinc-500 tabular-nums">
            {words} {words === 1 ? 'palavra' : 'palavras'}
          </span>

          <button
            type="button"
            onClick={() => openDocument(id)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-indigo-500/20 border border-white/[0.08] hover:border-indigo-400/40 text-[11px] font-medium text-zinc-200 hover:text-indigo-200 transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" />
            <span>Abrir documento</span>
          </button>
        </div>
      </div>
    </div>
  )
}

export const DocumentCard = memo(DocumentCardComponent)
