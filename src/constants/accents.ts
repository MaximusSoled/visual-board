import type { NoteAccentColor } from '../types/board'

export interface AccentOption {
  id: NoteAccentColor
  label: string
  dotClass: string
  barClass: string
  tintClass: string
  leftBorderClass: string
  iconBgClass: string
  iconTextClass: string
}

export const ACCENT_OPTIONS: AccentOption[] = [
  {
    id: 'neutral',
    label: 'Neutro',
    dotClass: 'bg-zinc-500',
    barClass: 'bg-transparent',
    tintClass: 'bg-[#141418]',
    leftBorderClass: 'border-l-zinc-600',
    iconBgClass: 'bg-white/[0.06] border-white/10',
    iconTextClass: 'text-zinc-300',
  },
  {
    id: 'indigo',
    label: 'Índigo',
    dotClass: 'bg-indigo-500',
    barClass: 'bg-indigo-500/80',
    tintClass: 'bg-[#14141B]',
    leftBorderClass: 'border-l-indigo-500/80',
    iconBgClass: 'bg-indigo-500/15 border-indigo-400/25',
    iconTextClass: 'text-indigo-300',
  },
  {
    id: 'emerald',
    label: 'Esmeralda',
    dotClass: 'bg-emerald-500',
    barClass: 'bg-emerald-500/80',
    tintClass: 'bg-[#131716]',
    leftBorderClass: 'border-l-emerald-500/80',
    iconBgClass: 'bg-emerald-500/15 border-emerald-400/25',
    iconTextClass: 'text-emerald-300',
  },
  {
    id: 'amber',
    label: 'Âmbar',
    dotClass: 'bg-amber-500',
    barClass: 'bg-amber-500/80',
    tintClass: 'bg-[#171512]',
    leftBorderClass: 'border-l-amber-500/80',
    iconBgClass: 'bg-amber-500/15 border-amber-400/25',
    iconTextClass: 'text-amber-300',
  },
  {
    id: 'rose',
    label: 'Rosa',
    dotClass: 'bg-rose-500',
    barClass: 'bg-rose-500/80',
    tintClass: 'bg-[#181316]',
    leftBorderClass: 'border-l-rose-500/80',
    iconBgClass: 'bg-rose-500/15 border-rose-400/25',
    iconTextClass: 'text-rose-300',
  },
]

export const ACCENT_MINIMAP_COLORS: Record<NoteAccentColor, string> = {
  neutral: '#3f3f46',
  indigo: '#6366f1',
  emerald: '#10b981',
  amber: '#f59e0b',
  rose: '#f43f5e',
}

export const HANDLE_CLASS =
  '!w-2.5 !h-2.5 !bg-[#1A1A20] !border !border-white/25 hover:!border-indigo-400 hover:!bg-indigo-500/80 !rounded-full transition-all duration-150 opacity-0 group-hover:opacity-100'

export function getAccentOption(accent: NoteAccentColor | undefined): AccentOption {
  return ACCENT_OPTIONS.find((item) => item.id === accent) ?? ACCENT_OPTIONS[0]
}
