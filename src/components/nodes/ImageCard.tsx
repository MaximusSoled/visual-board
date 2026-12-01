import { memo, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import {
  GripHorizontal,
  Image as ImageIcon,
  Maximize2,
  Trash2,
  X,
} from 'lucide-react'
import { HANDLE_CLASS } from '../../constants/accents'
import { useBoardActions } from '../../context/BoardActionsContext'
import type { ImageNode } from '../../types/board'

const WIDTH_PRESETS = [
  { label: 'S', width: 220, title: 'Pequeno (220px)' },
  { label: 'M', width: 280, title: 'Médio (280px)' },
  { label: 'L', width: 380, title: 'Grande (380px)' },
  { label: 'XL', width: 520, title: 'Extra Grande (520px)' },
] as const

function ImageCardComponent({ id, data, selected }: NodeProps<ImageNode>) {
  const { updateNodeData, deleteNode, canEdit, canDownload } = useBoardActions()
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const cardWidth = data.width ?? 280

  useEffect(() => {
    if (!lightboxOpen) return
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        setLightboxOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [lightboxOpen])

  return (
    <div
      style={{ width: cardWidth }}
      className={`group relative rounded-xl border bg-[#141418] transition-all duration-150 ${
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

      {/* Drag Handle Header */}
      <div className="note-drag-handle flex items-center justify-between px-3 pt-2 pb-1.5 cursor-grab active:cursor-grabbing select-none">
        <div className="flex items-center gap-1.5 min-w-0 text-zinc-500 group-hover:text-zinc-300 transition-colors">
          <GripHorizontal className="w-3.5 h-3.5 shrink-0" />
          <ImageIcon className="w-3 h-3 shrink-0 text-zinc-500" />
          <span className="text-[10.5px] font-medium text-zinc-400 truncate">
            {data.fileName || 'Imagem'}
          </span>
        </div>

        <div className="nodrag flex items-center gap-1.5 shrink-0">
          {/* Size Toggle S / M / L */}
          {canEdit && (
            <div
              className={`flex items-center gap-0.5 rounded-md bg-white/[0.04] p-0.5 border border-white/[0.06] transition-opacity duration-150 ${
                selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
              }`}
            >
              {WIDTH_PRESETS.map((preset) => {
                const isActive = cardWidth === preset.width
                return (
                  <button
                    key={preset.label}
                    type="button"
                    title={preset.title}
                    aria-label={preset.title}
                    onClick={() => updateNodeData(id, { width: preset.width })}
                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono font-medium transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-indigo-500/30 text-indigo-200'
                        : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]'
                    }`}
                  >
                    {preset.label}
                  </button>
                )
              })}
            </div>
          )}

          {/* Expand Lightbox Button */}
          {data.src && (
            <button
              type="button"
              title="Ampliar imagem"
              aria-label="Ampliar imagem"
              onClick={() => setLightboxOpen(true)}
              className={`p-1 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] transition-all duration-150 cursor-pointer ${
                selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
              }`}
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Delete Button */}
          {canEdit && (
            <button
              type="button"
              title="Excluir imagem"
              aria-label="Excluir imagem"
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

      {/* Image Preview */}
      <div className="px-2.5">
        {data.src ? (
          <div className="relative group/img">
            <img
              src={data.src}
              alt={data.caption || data.fileName || 'Imagem do board'}
              draggable={false}
              onContextMenu={!canDownload ? (e) => e.preventDefault() : undefined}
              onDoubleClick={() => setLightboxOpen(true)}
              title="Duplo clique para ampliar"
              className="w-full h-auto block rounded-lg object-contain bg-black/30 border border-white/[0.06] cursor-zoom-in"
            />
            <button
              type="button"
              title="Ampliar imagem"
              aria-label="Ampliar imagem"
              onClick={() => setLightboxOpen(true)}
              className="nodrag absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/70 hover:bg-black/90 text-zinc-200 border border-white/15 shadow-lg opacity-0 group-hover/img:opacity-100 transition-opacity duration-150 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="w-full h-32 rounded-lg bg-white/[0.03] border border-dashed border-white/10 flex items-center justify-center text-zinc-500 text-[12px]">
            Imagem indisponível
          </div>
        )}
      </div>

      {/* Inline Editable Caption */}
      <div className="px-3 pt-2 pb-2.5">
        <input
          type="text"
          readOnly={!canEdit}
          value={data.caption}
          onChange={(e) => updateNodeData(id, { caption: e.target.value })}
          placeholder="Adicionar legenda..."
          className="nodrag w-full bg-transparent text-[12.5px] text-zinc-300 placeholder:text-zinc-600 outline-none border-none"
        />
      </div>

      {/* Full-Screen Lightbox Modal */}
      {lightboxOpen &&
        data.src &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={data.caption || data.fileName || 'Visualização de imagem'}
            onClick={(e) => {
              if (e.target === e.currentTarget) setLightboxOpen(false)
            }}
            className="fixed inset-0 z-[9999] bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-6 sm:p-10"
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

            <img
              src={data.src}
              alt={data.caption || data.fileName || 'Imagem ampliada'}
              draggable={false}
              onContextMenu={!canDownload ? (e) => e.preventDefault() : undefined}
              className="max-w-[92vw] max-h-[84vh] object-contain rounded-lg shadow-2xl border border-white/10 select-none"
            />

            {(data.caption || data.fileName) && (
              <div className="mt-3 px-4 py-1.5 rounded-full bg-white/10 border border-white/10 text-[12.5px] text-zinc-200 max-w-[80vw] truncate">
                {data.caption || data.fileName}
              </div>
            )}
          </div>,
          document.body,
        )}
    </div>
  )
}

export const ImageCard = memo(ImageCardComponent)
