import { useEffect, useRef, useState } from 'react'
import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  type EdgeProps,
} from '@xyflow/react'
import { MoreHorizontal, X } from 'lucide-react'
import { useBoardActions } from '../../context/BoardActionsContext'
import type { BoardEdge } from '../../types/board'

const EDGE_PATH_PRESETS: Array<{
  key: string
  label: string
  color?: string
  dashed: boolean
  dotClass: string
}> = [
  {
    key: 'default',
    label: 'Padrão',
    color: undefined,
    dashed: false,
    dotClass: 'bg-zinc-400',
  },
  {
    key: 'conversion',
    label: 'Conversão',
    color: '#10B981',
    dashed: false,
    dotClass: 'bg-emerald-500',
  },
  {
    key: 'downsell',
    label: 'Downsell',
    color: '#D97706',
    dashed: true,
    dotClass: 'bg-amber-500',
  },
  {
    key: 'remarketing',
    label: 'Remarketing',
    color: '#6366F1',
    dashed: true,
    dotClass: 'bg-indigo-500',
  },
]

export function LabeledEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  selected,
  data,
}: EdgeProps<BoardEdge>) {
  const { updateEdgeData, deleteEdge } = useBoardActions()
  const [isHovered, setIsHovered] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [draft, setDraft] = useState(data?.label ?? '')
  const inputRef = useRef<HTMLInputElement | null>(null)

  const label = data?.label ?? ''
  const isDashed = Boolean(data?.dashed)
  const edgeColor = data?.color

  useEffect(() => {
    if (isEditing) {
      inputRef.current?.focus()
      inputRef.current?.select()
    }
  }, [isEditing])

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 12,
  })

  function commitLabel() {
    const trimmed = draft.trim()
    setIsEditing(false)
    if (trimmed !== label) {
      updateEdgeData(id, { label: trimmed || undefined })
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    e.stopPropagation()
    if (e.key === 'Enter') {
      e.preventDefault()
      commitLabel()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setDraft(label)
      setIsEditing(false)
    }
  }

  const showPill = Boolean(label) || isHovered || selected || isEditing

  return (
    <>
      {/* Wider invisible hit path so hovering the edge is effortless */}
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={18}
        className="cursor-pointer"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      />

      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          ...style,
          stroke: selected
            ? '#818CF8'
            : edgeColor || (isHovered ? '#71717A' : '#3F3F46'),
          strokeWidth: selected ? 2.2 : 1.75,
          strokeDasharray: isDashed ? '6 4' : undefined,
          transition: 'stroke 150ms ease, stroke-width 150ms ease',
        }}
      />

      {showPill && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            className="nodrag nopan z-10"
          >
            {isEditing ? (
              <input
                ref={inputRef}
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commitLabel}
                onKeyDown={handleKeyDown}
                placeholder="Rótulo..."
                className="w-28 px-2.5 py-0.5 rounded-full bg-[#18181D] border border-indigo-400/60 text-[11px] font-medium text-zinc-100 placeholder:text-zinc-500 outline-none shadow-lg text-center"
              />
            ) : (
              <div
                className={`flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-medium shadow-md backdrop-blur-md transition-all ${
                  selected
                    ? 'bg-[#181820]/95 border-indigo-400/45 text-zinc-100'
                    : 'bg-[#131318]/90 border-white/10 text-zinc-300 hover:border-white/20'
                }`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    setDraft(label)
                    setIsEditing(true)
                  }}
                  className="px-0.5 cursor-pointer hover:text-white transition-colors whitespace-nowrap"
                >
                  {label || '+ rótulo'}
                </button>

                {(isHovered || selected) && (
                  <>
                    <span className="w-px h-3 bg-white/10" />
                    <div className="flex items-center gap-1 px-0.5">
                      {EDGE_PATH_PRESETS.map((preset) => {
                        const isActive =
                          (edgeColor ?? undefined) === preset.color &&
                          isDashed === preset.dashed
                        return (
                          <button
                            key={preset.key}
                            type="button"
                            title={preset.label}
                            aria-label={`Estilo ${preset.label}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              updateEdgeData(id, {
                                color: preset.color,
                                dashed: preset.dashed,
                              })
                            }}
                            className={`w-2.5 h-2.5 rounded-full transition-transform cursor-pointer ${preset.dotClass} ${
                              isActive
                                ? 'scale-110 ring-1 ring-white/70 ring-offset-1 ring-offset-[#181820]'
                                : 'opacity-65 hover:opacity-100 hover:scale-110'
                            }`}
                          />
                        )
                      })}
                    </div>
                    <span className="w-px h-3 bg-white/10" />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        updateEdgeData(id, { dashed: !isDashed })
                      }}
                      title={isDashed ? 'Linha contínua' : 'Linha tracejada'}
                      aria-label={isDashed ? 'Linha contínua' : 'Linha tracejada'}
                      className={`p-0.5 rounded-full transition-colors cursor-pointer ${
                        isDashed
                          ? 'text-indigo-300 bg-indigo-500/20'
                          : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08]'
                      }`}
                    >
                      <MoreHorizontal className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        deleteEdge(id)
                      }}
                      title="Remover conexão"
                      aria-label="Remover conexão"
                      className="p-0.5 rounded-full text-zinc-400 hover:text-rose-300 hover:bg-rose-500/15 transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  )
}
