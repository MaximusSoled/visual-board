import { Filter, GitCommitHorizontal, Sparkles } from 'lucide-react'

export type FunnelFilterMode = 'all' | 'scaling_ads' | 'complete_funnels'

interface FunnelHudProps {
  adsCount: number
  pagesCount: number
  checkoutsCount: number
  ticketLabel: string | null
  filterMode: FunnelFilterMode
  onChangeFilter: (mode: FunnelFilterMode) => void
  onAutoLayoutFunnels: () => void
  canEdit: boolean
}

export function FunnelHud({
  adsCount,
  pagesCount,
  checkoutsCount,
  ticketLabel,
  filterMode,
  onChangeFilter,
  onAutoLayoutFunnels,
  canEdit,
}: FunnelHudProps) {
  if (adsCount === 0 && pagesCount === 0 && checkoutsCount === 0) {
    return null
  }

  return (
    <div className="no-print pointer-events-auto fixed top-[68px] left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center gap-2 rounded-2xl border border-white/[0.08] bg-[#121217]/88 backdrop-blur-md px-3 py-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.45)] text-xs">
      {/* Macro counts */}
      <div className="flex items-center gap-2.5 pr-2 border-r border-white/[0.08] tabular-nums">
        <span className="inline-flex items-center gap-1.5 text-indigo-200 font-medium">
          <span className="w-2 h-2 rounded-full bg-indigo-400" />
          {adsCount} {adsCount === 1 ? 'Criativo' : 'Criativos'}
        </span>
        <span className="inline-flex items-center gap-1.5 text-amber-200 font-medium">
          <span className="w-2 h-2 rounded-full bg-amber-400" />
          {pagesCount} {pagesCount === 1 ? 'LP / Quiz' : 'LPs / Quizzes'}
        </span>
        <span className="inline-flex items-center gap-1.5 text-emerald-200 font-medium">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          {checkoutsCount} {checkoutsCount === 1 ? 'Checkout' : 'Checkouts'}
        </span>
        {ticketLabel && (
          <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-400/25 text-emerald-200 font-semibold text-[11px]">
            {ticketLabel}
          </span>
        )}
      </div>

      {/* Quick filters */}
      <div className="flex items-center gap-1">
        <Filter className="w-3.5 h-3.5 text-zinc-500 mr-0.5" />
        {(
          [
            { id: 'all', label: 'Todos' },
            { id: 'scaling_ads', label: '2+ ativos' },
            { id: 'complete_funnels', label: 'Com Checkout' },
          ] as const
        ).map((item) => {
          const active = filterMode === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeFilter(item.id)}
              className={`px-2 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-white/12 text-zinc-100 border border-white/15'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05] border border-transparent'
              }`}
            >
              {item.label}
            </button>
          )
        })}
      </div>

      {/* Auto-layout */}
      {canEdit && (
        <button
          type="button"
          onClick={onAutoLayoutFunnels}
          title="Organizar funis da esquerda para a direita (Criativo → LP/Quiz → Checkout)"
          className="ml-0.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/25 text-indigo-100 text-[11px] font-semibold transition-colors cursor-pointer"
        >
          <GitCommitHorizontal className="w-3.5 h-3.5" />
          <span>Organizar Funis</span>
          <Sparkles className="w-3 h-3 text-indigo-300" />
        </button>
      )}
    </div>
  )
}
