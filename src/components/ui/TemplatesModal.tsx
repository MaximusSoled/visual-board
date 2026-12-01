import {
  Flame,
  Layers,
  LayoutTemplate,
  Play,
  Sparkles,
  Target,
  X,
} from 'lucide-react'
import {
  BOARD_TEMPLATES,
  type BoardTemplateDefinition,
} from '../../data/templates'

interface TemplatesModalProps {
  isOpen: boolean
  onClose: () => void
  onSelectTemplate: (template: BoardTemplateDefinition) => void
}

function renderTemplateIcon(icon: BoardTemplateDefinition['icon']) {
  switch (icon) {
    case 'sparkles':
      return <Sparkles className="w-4 h-4 text-rose-300" />
    case 'play':
      return <Play className="w-4 h-4 text-amber-300" />
    case 'target':
      return <Target className="w-4 h-4 text-emerald-300" />
    case 'flame':
      return <Flame className="w-4 h-4 text-indigo-300" />
    case 'layers':
      return <Layers className="w-4 h-4 text-zinc-300" />
  }
}

export function TemplatesModal({
  isOpen,
  onClose,
  onSelectTemplate,
}: TemplatesModalProps) {
  if (!isOpen) return null

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Templates de board"
        className="w-full max-w-2xl bg-[#131318] border border-white/12 rounded-2xl shadow-[0_24px_70px_rgba(0,0,0,0.8)] overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center text-indigo-300">
              <LayoutTemplate className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[14px] font-semibold text-zinc-100">
                Templates Prontos
              </h2>
              <p className="text-[11.5px] text-zinc-400">
                Crie um novo sub-board já estruturado com cartões curados.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar templates"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[68vh] overflow-y-auto note-textarea">
          {BOARD_TEMPLATES.map((template) => (
            <button
              key={template.id}
              type="button"
              onClick={() => onSelectTemplate(template)}
              className="group text-left p-4 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.08] hover:border-indigo-400/40 transition-all cursor-pointer flex flex-col gap-2"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[10.5px] font-medium uppercase tracking-wider text-zinc-400">
                  {renderTemplateIcon(template.icon)}
                  {template.category}
                </span>
                <span className="text-[11px] font-medium text-indigo-300 opacity-0 group-hover:opacity-100 transition-opacity">
                  Usar template →
                </span>
              </div>
              <h3 className="text-[13.5px] font-semibold text-zinc-100">
                {template.title}
              </h3>
              <p className="text-[12px] leading-[1.45] text-zinc-400">
                {template.description}
              </p>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
