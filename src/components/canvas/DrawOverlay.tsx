import { useRef, useState } from 'react'
import { useViewport } from '@xyflow/react'
import { Check, Eraser } from 'lucide-react'
import type { DrawingPoint, DrawingRecord } from '../../types/board'

interface DrawOverlayProps {
  drawings: DrawingRecord[]
  isDrawMode: boolean
  onAddDrawing: (points: DrawingPoint[], color: string, width: number) => void
  onClearDrawings: () => void
  onExitDrawMode: () => void
}

const DRAW_COLORS = [
  { id: 'white', label: 'Branco', value: '#F4F4F5' },
  { id: 'indigo', label: 'Índigo', value: '#818CF8' },
  { id: 'emerald', label: 'Esmeralda', value: '#34D399' },
  { id: 'amber', label: 'Âmbar', value: '#FBBF24' },
  { id: 'rose', label: 'Rosa', value: '#FB7185' },
]

const STROKE_WIDTHS = [
  { id: 'thin', label: 'Fino', value: 2.5 },
  { id: 'thick', label: 'Grosso', value: 5.5 },
]

function pointsToSvgPath(points: DrawingPoint[]): string {
  if (points.length === 0) return ''
  if (points.length === 1) {
    const p = points[0]!
    return `M ${p.x} ${p.y} L ${p.x + 0.01} ${p.y + 0.01}`
  }

  let d = `M ${points[0]!.x} ${points[0]!.y}`
  for (let i = 1; i < points.length - 1; i += 1) {
    const curr = points[i]!
    const next = points[i + 1]!
    const midX = (curr.x + next.x) / 2
    const midY = (curr.y + next.y) / 2
    d += ` Q ${curr.x} ${curr.y}, ${midX} ${midY}`
  }
  const last = points[points.length - 1]!
  d += ` L ${last.x} ${last.y}`
  return d
}

export function DrawOverlay({
  drawings,
  isDrawMode,
  onAddDrawing,
  onClearDrawings,
  onExitDrawMode,
}: DrawOverlayProps) {
  const { x, y, zoom } = useViewport()
  const svgRef = useRef<SVGSVGElement | null>(null)
  const [activePoints, setActivePoints] = useState<DrawingPoint[] | null>(null)
  const [color, setColor] = useState<string>(DRAW_COLORS[0]!.value)
  const [strokeWidth, setStrokeWidth] = useState<number>(STROKE_WIDTHS[0]!.value)

  function toFlowPoint(clientX: number, clientY: number): DrawingPoint {
    const rect = svgRef.current?.getBoundingClientRect()
    const left = rect ? rect.left : 0
    const top = rect ? rect.top : 0
    return {
      x: (clientX - left - x) / zoom,
      y: (clientY - top - y) / zoom,
    }
  }

  function handlePointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if (!isDrawMode || e.button !== 0) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    setActivePoints([toFlowPoint(e.clientX, e.clientY)])
  }

  function handlePointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!isDrawMode || !activePoints) return
    e.stopPropagation()
    const pt = toFlowPoint(e.clientX, e.clientY)
    setActivePoints((prev) => {
      if (!prev) return [pt]
      const last = prev[prev.length - 1]
      if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 1.5 / zoom) {
        return prev
      }
      return [...prev, pt]
    })
  }

  function finishStroke(e: React.PointerEvent<SVGSVGElement>) {
    if (!activePoints) return
    e.stopPropagation()
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    if (activePoints.length >= 1) {
      onAddDrawing(activePoints, color, strokeWidth)
    }
    setActivePoints(null)
  }

  return (
    <>
      <svg
        ref={svgRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
        className={`absolute inset-0 w-full h-full ${
          isDrawMode
            ? 'z-10 pointer-events-auto cursor-crosshair touch-none'
            : 'z-[4] pointer-events-none'
        }`}
      >
        <g transform={`translate(${x}, ${y}) scale(${zoom})`}>
          {drawings.map((drawing) => (
            <path
              key={drawing.id}
              d={pointsToSvgPath(drawing.points)}
              fill="none"
              stroke={drawing.color}
              strokeWidth={drawing.width}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.92}
            />
          ))}

          {activePoints && activePoints.length > 0 && (
            <path
              d={pointsToSvgPath(activePoints)}
              fill="none"
              stroke={color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.95}
            />
          )}
        </g>
      </svg>

      {isDrawMode && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto fixed bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 px-3 py-2 bg-[#141419]/95 backdrop-blur-md border border-white/12 rounded-2xl shadow-[0_16px_40px_rgba(0,0,0,0.65)]"
        >
          {/* 5 Colors */}
          <div className="flex items-center gap-1.5">
            {DRAW_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setColor(c.value)}
                title={c.label}
                aria-label={`Cor ${c.label}`}
                className={`w-5 h-5 rounded-full transition-transform cursor-pointer ${
                  color === c.value
                    ? 'scale-115 ring-2 ring-white/80 ring-offset-2 ring-offset-[#141419]'
                    : 'opacity-75 hover:opacity-100 hover:scale-105'
                }`}
                style={{ backgroundColor: c.value }}
              />
            ))}
          </div>

          <span className="w-px h-5 bg-white/10" />

          {/* 2 Stroke Widths */}
          <div className="flex items-center gap-1">
            {STROKE_WIDTHS.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setStrokeWidth(w.value)}
                title={`Traço ${w.label}`}
                aria-label={`Traço ${w.label}`}
                className={`flex items-center justify-center w-7 h-7 rounded-lg transition-colors cursor-pointer ${
                  strokeWidth === w.value
                    ? 'bg-white/12 border border-white/20 text-white'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06] border border-transparent'
                }`}
              >
                <span
                  className="rounded-full bg-current"
                  style={{
                    width: w.value * 2 + 2,
                    height: w.value * 2 + 2,
                  }}
                />
              </button>
            ))}
          </div>

          <span className="w-px h-5 bg-white/10" />

          {/* Clear All */}
          <button
            type="button"
            onClick={onClearDrawings}
            disabled={drawings.length === 0}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium text-zinc-300 hover:text-rose-300 hover:bg-rose-500/10 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
            Limpar tudo
          </button>

          {/* Done */}
          <button
            type="button"
            onClick={onExitDrawMode}
            className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/35 text-[11.5px] font-medium text-indigo-200 transition-colors cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            Concluir (D / Esc)
          </button>
        </div>
      )}
    </>
  )
}
