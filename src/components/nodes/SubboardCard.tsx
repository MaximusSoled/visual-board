import { memo, useMemo, useState } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import {
  ArrowUpRight,
  Palette,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { HANDLE_CLASS } from '../../constants/accents'
import {
  BRAND_COLOR_PRESETS,
  renderSubboardIcon,
  searchSubboardIcons,
} from '../../constants/subboardIcons'
import { useBoardActions } from '../../context/BoardActionsContext'
import type {
  BoardBreakdownCount,
  NoteAccentColor,
  SubboardNode,
} from '../../types/board'

interface SubboardColorOption {
  key: string
  label: string
  gradientClass: string
  swatchClass: string
  accentFallback: NoteAccentColor
}

const SUBBOARD_COLORS: SubboardColorOption[] = [
  {
    key: 'indigo',
    label: 'Índigo',
    gradientClass:
      'bg-gradient-to-br from-[#5A67D8] to-[#434190] shadow-md shadow-black/40',
    swatchClass: 'bg-[#5A67D8]',
    accentFallback: 'indigo',
  },
  {
    key: 'amber',
    label: 'Âmbar',
    gradientClass:
      'bg-gradient-to-br from-[#D97706] to-[#B45309] shadow-md shadow-black/40',
    swatchClass: 'bg-[#D97706]',
    accentFallback: 'amber',
  },
  {
    key: 'orange',
    label: 'Laranja',
    gradientClass:
      'bg-gradient-to-br from-[#EA580C] to-[#C2410C] shadow-md shadow-black/40',
    swatchClass: 'bg-[#EA580C]',
    accentFallback: 'amber',
  },
  {
    key: 'emerald',
    label: 'Esmeralda',
    gradientClass:
      'bg-gradient-to-br from-[#059669] to-[#047857] shadow-md shadow-black/40',
    swatchClass: 'bg-[#059669]',
    accentFallback: 'emerald',
  },
  {
    key: 'rose',
    label: 'Rosa',
    gradientClass:
      'bg-gradient-to-br from-[#B83254] to-[#8E2440] shadow-md shadow-black/40',
    swatchClass: 'bg-[#B83254]',
    accentFallback: 'rose',
  },
  {
    key: 'sky',
    label: 'Céu',
    gradientClass:
      'bg-gradient-to-br from-[#2B6CB0] to-[#1E4E8C] shadow-md shadow-black/40',
    swatchClass: 'bg-[#2B6CB0]',
    accentFallback: 'indigo',
  },
  {
    key: 'charcoal',
    label: 'Grafite',
    gradientClass:
      'bg-gradient-to-br from-[#3F3F46] to-[#27272A] shadow-md shadow-black/40',
    swatchClass: 'bg-[#3F3F46]',
    accentFallback: 'neutral',
  },
]

interface SmartMatchPreset {
  keyword: string
  label: string
  color: string
  icon: string
}

const SMART_MATCH_PRESETS: SmartMatchPreset[] = [
  {
    keyword: 'youtube',
    label: 'Aplicar estilo YouTube',
    color: '#CC181E',
    icon: 'brand-youtube',
  },
  {
    keyword: 'instagram',
    label: 'Aplicar estilo Instagram',
    color: '#C13584',
    icon: 'brand-instagram',
  },
  {
    keyword: 'tiktok',
    label: 'Aplicar estilo TikTok',
    color: '#1F2026',
    icon: 'brand-tiktok',
  },
  {
    keyword: 'whatsapp',
    label: 'Aplicar estilo WhatsApp',
    color: '#1AA34A',
    icon: 'brand-whatsapp',
  },
  {
    keyword: 'spotify',
    label: 'Aplicar estilo Spotify',
    color: '#1AA34A',
    icon: 'Music',
  },
  {
    keyword: 'funil',
    label: 'Aplicar estilo Funil',
    color: '#D9531E',
    icon: 'brand-funnel',
  },
]

function resolveSubboardColor(
  color: string | undefined,
  accent: NoteAccentColor,
): SubboardColorOption {
  if (color) {
    const found = SUBBOARD_COLORS.find((c) => c.key === color)
    if (found) return found
  }
  const byAccent = SUBBOARD_COLORS.find((c) => c.key === accent)
  return byAccent ?? SUBBOARD_COLORS[6]
}

function formatBreakdown(counts: BoardBreakdownCount | undefined): string {
  if (!counts || (counts.boards === 0 && counts.cards === 0)) {
    return 'Vazio'
  }
  const parts: string[] = []
  if (counts.boards > 0) {
    parts.push(counts.boards === 1 ? '1 board' : `${counts.boards} boards`)
  }
  if (counts.cards > 0) {
    parts.push(counts.cards === 1 ? '1 card' : `${counts.cards} cards`)
  }
  return parts.join(', ')
}

function normalizeHex(input: string): string | null {
  const cleaned = input.trim().replace(/^#/, '')
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`
  }
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('')
    return `#${expanded.toUpperCase()}`
  }
  return null
}

function SubboardCardComponent({
  id,
  data,
  selected,
}: NodeProps<SubboardNode>) {
  const { updateNodeData, deleteNode, openBoard, subboardItemCounts, canEdit } =
    useBoardActions()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [iconQuery, setIconQuery] = useState('')
  const [hexInput, setHexInput] = useState(
    data.color?.startsWith('#') ? data.color.toUpperCase() : '#CC181E',
  )

  const activeColor = resolveSubboardColor(data.color, data.accent)
  const isCustomHex = Boolean(data.color && data.color.startsWith('#'))
  const subtitle = formatBreakdown(subboardItemCounts[data.targetBoardId])

  const filteredIcons = useMemo(
    () => searchSubboardIcons(iconQuery, 48),
    [iconQuery],
  )

  const smartMatch = useMemo(() => {
    const lowerTitle = data.title.toLowerCase()
    const match = SMART_MATCH_PRESETS.find((preset) =>
      lowerTitle.includes(preset.keyword),
    )
    if (!match) return null
    if (data.icon === match.icon) return null
    return match
  }, [data.title, data.icon])

  function handleDoubleClick(e: React.MouseEvent<HTMLDivElement>) {
    const target = e.target as HTMLElement | null
    if (target?.closest('.nodrag, input, textarea, button')) return
    if (!data.targetBoardId) return
    openBoard(data.targetBoardId)
  }

  function handleHexChange(value: string) {
    setHexInput(value)
    const valid = normalizeHex(value)
    if (valid) {
      updateNodeData(id, { color: valid })
    }
  }

  return (
    <div
      onDoubleClick={handleDoubleClick}
      className={`note-drag-handle group relative w-[160px] rounded-2xl border px-2 pt-2 pb-2 flex flex-col items-center cursor-grab active:cursor-grabbing transition-colors duration-150 ${
        selected
          ? 'bg-transparent border-indigo-400/50 ring-1 ring-indigo-500/25'
          : 'bg-transparent border-transparent'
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

      {/* Top-Center Floating Hover Controls */}
      <div
        className={`nodrag absolute -top-8 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-lg bg-[#141418]/95 border border-white/10 px-1.5 py-0.5 shadow-lg backdrop-blur-md transition-opacity duration-150 ${
          selected || pickerOpen
            ? 'opacity-100'
            : 'opacity-0 group-hover:opacity-100'
        }`}
      >
        {canEdit && (
          <button
            type="button"
            title="Cor e ícone"
            aria-label="Personalizar cor e ícone"
            onClick={() => setPickerOpen((prev) => !prev)}
            className={`p-1 rounded-md transition-colors cursor-pointer ${
              pickerOpen
                ? 'text-indigo-300 bg-indigo-500/20'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08]'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          title="Abrir sub-board"
          aria-label="Abrir sub-board"
          onClick={() => {
            if (data.targetBoardId) openBoard(data.targetBoardId)
          }}
          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10.5px] font-medium text-zinc-200 bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 transition-colors cursor-pointer"
        >
          <span>Abrir</span>
          <ArrowUpRight className="w-3 h-3" />
        </button>

        {canEdit && (
          <button
            type="button"
            title="Excluir sub-board"
            aria-label="Excluir sub-board"
            onClick={() => deleteNode(id)}
            className="p-1 rounded-md text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Color & Icon Quick-Picker Popover */}
      {canEdit && pickerOpen && (
        <div className="nodrag nowheel absolute top-9 right-0 z-30 w-[272px] p-3 rounded-xl bg-[#18181F]/98 backdrop-blur-md border border-white/12 shadow-[0_16px_40px_rgba(0,0,0,0.75)] flex flex-col gap-2.5">
          {/* Quick Smart Match */}
          {smartMatch && (
            <button
              type="button"
              onClick={() => {
                setHexInput(smartMatch.color.toUpperCase())
                updateNodeData(id, {
                  color: smartMatch.color,
                  icon: smartMatch.icon,
                })
              }}
              className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/30 text-[11px] font-medium text-indigo-200 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
              <span>{smartMatch.label}</span>
            </button>
          )}

          {/* Colors Section */}
          <div className="flex flex-col gap-2">
            <span className="block text-[10px] font-medium uppercase tracking-wider text-zinc-500">
              Cores & Marcas
            </span>

            {/* Gradient Swatches */}
            <div className="flex items-center justify-between gap-1">
              {SUBBOARD_COLORS.map((c) => {
                const isActive = c.key === activeColor.key && !isCustomHex
                return (
                  <button
                    key={c.key}
                    type="button"
                    title={c.label}
                    aria-label={`Cor ${c.label}`}
                    onClick={() =>
                      updateNodeData(id, {
                        color: c.key,
                        accent: c.accentFallback,
                      })
                    }
                    className={`w-5 h-5 rounded-full transition-transform cursor-pointer ${c.swatchClass} ${
                      isActive
                        ? 'scale-110 ring-2 ring-white/70 ring-offset-2 ring-offset-[#18181F]'
                        : 'opacity-85 hover:opacity-100 hover:scale-110'
                    }`}
                  />
                )
              })}
            </div>

            {/* Brand Color Presets */}
            <div className="flex items-center justify-between gap-1">
              {BRAND_COLOR_PRESETS.map((brand) => {
                const isActive =
                  isCustomHex &&
                  data.color?.toUpperCase() === brand.hex.toUpperCase()
                return (
                  <button
                    key={brand.key}
                    type="button"
                    title={`${brand.label} (${brand.hex})`}
                    aria-label={`Cor ${brand.label}`}
                    style={{ backgroundColor: brand.hex }}
                    onClick={() => {
                      setHexInput(brand.hex.toUpperCase())
                      updateNodeData(id, { color: brand.hex })
                    }}
                    className={`w-5 h-5 rounded-full border border-white/15 transition-transform cursor-pointer ${
                      isActive
                        ? 'scale-110 ring-2 ring-white/80 ring-offset-2 ring-offset-[#18181F]'
                        : 'opacity-85 hover:opacity-100 hover:scale-110'
                    }`}
                  />
                )
              })}
            </div>

            {/* Custom Color Picker + HEX Input */}
            <div className="flex items-center gap-2 pt-0.5">
              <label
                title="Escolher cor personalizada"
                className="relative w-7 h-7 rounded-lg overflow-hidden border border-white/15 shrink-0 cursor-pointer"
                style={{
                  backgroundColor: isCustomHex ? data.color : '#6366F1',
                }}
              >
                <input
                  type="color"
                  aria-label="Seletor de cor personalizada"
                  value={
                    normalizeHex(hexInput) ??
                    (isCustomHex && data.color ? data.color : '#6366F1')
                  }
                  onChange={(e) => handleHexChange(e.target.value)}
                  className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                />
              </label>
              <input
                type="text"
                value={hexInput}
                onChange={(e) => handleHexChange(e.target.value)}
                placeholder="#CC181E"
                maxLength={7}
                aria-label="Código HEX da cor"
                className="flex-1 h-7 px-2 rounded-lg bg-white/[0.05] border border-white/10 text-[11.5px] font-mono text-zinc-200 placeholder:text-zinc-600 outline-none focus:border-indigo-400/50"
              />
            </div>
          </div>

          <div className="h-px bg-white/[0.07]" />

          {/* Icon Library Section */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                Biblioteca de Ícones
              </span>
              <button
                type="button"
                title="Usar iniciais do título"
                onClick={() => updateNodeData(id, { icon: 'initials' })}
                className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold transition-colors cursor-pointer ${
                  data.icon === 'initials'
                    ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/40'
                    : 'bg-white/[0.05] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.1] border border-white/10'
                }`}
              >
                Iniciais
              </button>
            </div>

            {/* Search Input */}
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2 pointer-events-none" />
              <input
                type="text"
                value={iconQuery}
                onChange={(e) => setIconQuery(e.target.value)}
                placeholder="Buscar ícone (ex: youtube, funil, vídeo...)"
                aria-label="Buscar ícone"
                className="w-full h-7 pl-7 pr-6 rounded-lg bg-white/[0.05] border border-white/10 text-[11.5px] text-zinc-200 placeholder:text-zinc-500 outline-none focus:border-indigo-400/50"
              />
              {iconQuery && (
                <button
                  type="button"
                  aria-label="Limpar busca"
                  onClick={() => setIconQuery('')}
                  className="absolute right-1.5 p-0.5 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* 6-Column Scrollable Grid */}
            {filteredIcons.length > 0 ? (
              <div className="grid grid-cols-6 gap-1 max-h-[168px] overflow-y-auto pr-0.5">
                {filteredIcons.map((item) => {
                  const isActive = (data.icon ?? 'folder') === item.key
                  return (
                    <button
                      key={item.key}
                      type="button"
                      title={item.label}
                      aria-label={`Ícone ${item.label}`}
                      onClick={() => updateNodeData(id, { icon: item.key })}
                      className={`h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/40'
                          : 'bg-white/[0.04] text-zinc-300 hover:text-white hover:bg-white/[0.1] border border-transparent'
                      }`}
                    >
                      {renderSubboardIcon(item.key, data.title, 'w-4 h-4')}
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="py-4 text-center text-[11px] text-zinc-500">
                Nenhum ícone encontrado para &ldquo;{iconQuery}&rdquo;
              </div>
            )}
          </div>
        </div>
      )}

      {/* Milanote-style Centered Rounded-2xl Square Icon */}
      <div
        style={isCustomHex ? { backgroundColor: data.color } : undefined}
        className={`w-16 h-16 rounded-2xl flex items-center justify-center shadow-lg border border-white/15 transition-transform duration-150 group-hover:scale-[1.03] ${
          isCustomHex ? 'shadow-black/35' : activeColor.gradientClass
        }`}
      >
        {renderSubboardIcon(data.icon, data.title)}
      </div>

      {/* Editable Title & Subtitle */}
      <div className="w-full mt-3 flex flex-col items-center gap-0.5">
        <input
          type="text"
          readOnly={!canEdit}
          value={data.title}
          onChange={(e) => updateNodeData(id, { title: e.target.value })}
          placeholder="Nome do board..."
          className="nodrag w-full text-center bg-transparent text-[13.5px] font-medium tracking-[-0.01em] text-zinc-100 placeholder:text-zinc-600 outline-none border-none rounded px-1 py-0.5 focus:bg-white/[0.04]"
        />
        <span className="text-[11px] text-zinc-500 tabular-nums text-center">
          {subtitle}
        </span>
      </div>
    </div>
  )
}

export const SubboardCard = memo(SubboardCardComponent)
