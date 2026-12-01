import { memo, useEffect, useState } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import { Check, Copy, GripHorizontal, Trash2 } from 'lucide-react'
import { HANDLE_CLASS } from '../../constants/accents'
import { useBoardActions } from '../../context/BoardActionsContext'
import type { SwatchNode } from '../../types/board'

function hexToRgbString(hex: string): string {
  const clean = hex.replace('#', '')
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return 'rgb(0, 0, 0)'
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return `rgb(${r}, ${g}, ${b})`
}

function SwatchCardComponent({ id, data, selected }: NodeProps<SwatchNode>) {
  const { updateNodeData, deleteNode } = useBoardActions()
  const [hexInput, setHexInput] = useState(data.color.toUpperCase())
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    setHexInput(data.color.toUpperCase())
  }, [data.color])

  function handleHexChange(raw: string) {
    setHexInput(raw.toUpperCase())
    const normalized = raw.startsWith('#') ? raw : `#${raw}`
    if (/^#[0-9a-fA-F]{6}$/.test(normalized)) {
      updateNodeData(id, { color: normalized.toUpperCase() })
    }
  }

  function handleCopyHex() {
    void navigator.clipboard?.writeText(data.color.toUpperCase())
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div
      className={`group relative w-[176px] rounded-xl border bg-[#141418] overflow-hidden transition-all duration-150 ${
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

      {/* Color Block + Native Picker Overlay */}
      <div
        className="relative h-24 w-full transition-colors"
        style={{ backgroundColor: data.color }}
      >
        <input
          type="color"
          value={/^#[0-9a-fA-F]{6}$/.test(data.color) ? data.color : '#6366F1'}
          onChange={(e) => updateNodeData(id, { color: e.target.value.toUpperCase() })}
          aria-label="Escolher cor"
          className="nodrag absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />

        {/* Floating Drag + Delete */}
        <div className="note-drag-handle absolute top-1.5 left-1.5 right-1.5 flex items-center justify-between pointer-events-none">
          <span className="pointer-events-auto p-1 rounded-md bg-black/35 backdrop-blur-sm text-white/80 cursor-grab active:cursor-grabbing opacity-0 group-hover:opacity-100 transition-opacity">
            <GripHorizontal className="w-3.5 h-3.5" />
          </span>
          <button
            type="button"
            title="Excluir cor"
            aria-label="Excluir cor"
            onClick={(e) => {
              e.stopPropagation()
              deleteNode(id)
            }}
            className={`nodrag pointer-events-auto p-1 rounded-md bg-black/35 backdrop-blur-sm text-white/80 hover:text-rose-300 transition-opacity cursor-pointer ${
              selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Info & Controls */}
      <div className="p-2.5 flex flex-col gap-1.5">
        <input
          type="text"
          value={data.label}
          onChange={(e) => updateNodeData(id, { label: e.target.value })}
          placeholder="Nome da cor..."
          className="nodrag w-full bg-transparent text-[12.5px] font-medium text-zinc-100 placeholder:text-zinc-600 outline-none border-none"
        />

        <div className="flex items-center justify-between gap-1">
          <input
            type="text"
            value={hexInput}
            onChange={(e) => handleHexChange(e.target.value)}
            maxLength={7}
            className="nodrag w-20 bg-white/[0.04] border border-white/[0.08] rounded px-1.5 py-0.5 font-mono text-[11px] text-zinc-200 outline-none focus:border-indigo-400/50"
          />
          <button
            type="button"
            onClick={handleCopyHex}
            className="nodrag flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-[10.5px] font-medium text-zinc-200 transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-2.5 h-2.5 text-emerald-400" />
                <span className="text-emerald-300">Copiado!</span>
              </>
            ) : (
              <>
                <Copy className="w-2.5 h-2.5" />
                <span>Copiar HEX</span>
              </>
            )}
          </button>
        </div>

        <span className="font-mono text-[10px] text-zinc-500">
          {hexToRgbString(data.color)}
        </span>
      </div>
    </div>
  )
}

export const SwatchCard = memo(SwatchCardComponent)
