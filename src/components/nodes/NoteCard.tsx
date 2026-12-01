import { memo, useEffect, useRef, useState, type ReactNode } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import {
  Bold,
  Check,
  CheckSquare,
  Eye,
  GripHorizontal,
  Heading,
  Italic,
  List,
  Pencil,
  Trash2,
} from 'lucide-react'
import {
  ACCENT_OPTIONS,
  HANDLE_CLASS,
  getAccentOption,
} from '../../constants/accents'
import { useBoardActions } from '../../context/BoardActionsContext'
import type { NoteNode } from '../../types/board'

function renderInlineMarkdown(text: string): ReactNode[] {
  const parts: ReactNode[] = []
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index))
    }
    const token = match[0]
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={match.index} className="font-semibold text-zinc-100">
          {token.slice(2, -2)}
        </strong>,
      )
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={match.index} className="italic text-zinc-200">
          {token.slice(1, -1)}
        </em>,
      )
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={match.index}
          className="px-1 py-0.2 rounded bg-white/[0.08] font-mono text-[11px] text-indigo-200"
        >
          {token.slice(1, -1)}
        </code>,
      )
    }
    lastIndex = regex.lastIndex
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex))
  }
  return parts
}

function NoteCardComponent({ id, data, selected }: NodeProps<NoteNode>) {
  const { updateNodeData, deleteNode, canEdit } = useBoardActions()
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const [isFocused, setIsFocused] = useState(false)
  const [isPreview, setIsPreview] = useState(false)

  const activeAccent = getAccentOption(data.accent)

  useEffect(() => {
    const el = textareaRef.current
    if (!el || isPreview) return
    el.style.height = 'auto'
    el.style.height = `${Math.max(72, Math.min(el.scrollHeight, 320))}px`
  }, [data.body, isPreview])

  function applyWrap(prefix: string, suffix = prefix, placeholder = 'texto') {
    const el = textareaRef.current
    if (!el) {
      updateNodeData(id, {
        body: `${data.body}${data.body ? '\n' : ''}${prefix}${placeholder}${suffix}`,
      })
      return
    }
    const start = el.selectionStart
    const end = el.selectionEnd
    const value = data.body
    const selectedText = value.slice(start, end) || placeholder
    const nextValue =
      value.slice(0, start) + prefix + selectedText + suffix + value.slice(end)
    updateNodeData(id, { body: nextValue })
    requestAnimationFrame(() => {
      el.focus()
      const cursorStart = start + prefix.length
      el.setSelectionRange(cursorStart, cursorStart + selectedText.length)
    })
  }

  function applyLinePrefix(prefix: string) {
    const el = textareaRef.current
    if (!el) {
      updateNodeData(id, {
        body: `${data.body}${data.body ? '\n' : ''}${prefix}`,
      })
      return
    }
    const start = el.selectionStart
    const value = data.body
    const lineStart = value.lastIndexOf('\n', start - 1) + 1
    const nextValue = value.slice(0, lineStart) + prefix + value.slice(lineStart)
    updateNodeData(id, { body: nextValue })
    requestAnimationFrame(() => {
      el.focus()
      const nextCursor = start + prefix.length
      el.setSelectionRange(nextCursor, nextCursor)
    })
  }

  function toggleCheckboxLine(lineIndex: number) {
    const lines = data.body.split('\n')
    const line = lines[lineIndex]
    if (line === undefined) return

    const uncheckedMatch = line.match(/^(\s*(?:-\s*)?)\[\s\](\s*.*)$/)
    const checkedMatch = line.match(/^(\s*(?:-\s*)?)\[[xX]\](\s*.*)$/)
    if (uncheckedMatch) {
      lines[lineIndex] = `${uncheckedMatch[1]}[x]${uncheckedMatch[2]}`
    } else if (checkedMatch) {
      lines[lineIndex] = `${checkedMatch[1]}[ ]${checkedMatch[2]}`
    }
    updateNodeData(id, { body: lines.join('\n') })
  }

  const showToolbar = selected || isFocused || isPreview

  return (
    <div
      className={`group relative w-[276px] rounded-xl border transition-all duration-150 ${activeAccent.tintClass} ${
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

      {/* Drag Handle Header */}
      <div className="note-drag-handle flex items-center justify-between px-3 pt-2 pb-1.5 cursor-grab active:cursor-grabbing select-none">
        <div className="flex items-center gap-1.5 text-zinc-600 group-hover:text-zinc-400 transition-colors">
          <GripHorizontal className="w-3.5 h-3.5" />
        </div>

        {canEdit && (
          <div className="nodrag flex items-center gap-2">
            {/* Color Picker Dots */}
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

            {/* Delete Button */}
            <button
              type="button"
              title="Excluir nota"
              aria-label="Excluir nota"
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

      {/* Content */}
      <div className="px-3.5 pb-3 pt-0.5 flex flex-col gap-1.5">
        <input
          type="text"
          readOnly={!canEdit}
          value={data.title}
          onChange={(e) => updateNodeData(id, { title: e.target.value })}
          onFocus={() => {
            if (canEdit) setIsFocused(true)
          }}
          onBlur={() => setIsFocused(false)}
          placeholder="Sem título..."
          className="nodrag w-full bg-transparent text-[13.5px] font-medium tracking-[-0.01em] text-zinc-100 placeholder:text-zinc-600 outline-none border-none"
        />

        {/* Compact Markdown Formatting Toolbar */}
        {showToolbar && (
          <div className="nodrag flex items-center justify-between gap-1 py-1 px-1.5 rounded-lg bg-white/[0.04] border border-white/[0.07]">
            <div className="flex items-center gap-0.5">
              {!isPreview && (
                <>
                  <button
                    type="button"
                    title="Negrito (**texto**)"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyWrap('**', '**', 'negrito')}
                    className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] transition-colors cursor-pointer"
                  >
                    <Bold className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    title="Itálico (*texto*)"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyWrap('*', '*', 'itálico')}
                    className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] transition-colors cursor-pointer"
                  >
                    <Italic className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    title="Título (# )"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyLinePrefix('# ')}
                    className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] transition-colors cursor-pointer"
                  >
                    <Heading className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    title="Lista (- )"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyLinePrefix('- ')}
                    className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] transition-colors cursor-pointer"
                  >
                    <List className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    title="Tarefa ([ ] )"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyLinePrefix('[ ] ')}
                    className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] transition-colors cursor-pointer"
                  >
                    <CheckSquare className="w-3 h-3" />
                  </button>
                </>
              )}
              {isPreview && (
                <span className="text-[10px] font-medium text-indigo-300/90 px-1">
                  Visualização
                </span>
              )}
            </div>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setIsPreview((prev) => !prev)}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10.5px] font-medium text-zinc-300 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              {isPreview ? (
                <>
                  <Pencil className="w-2.5 h-2.5" />
                  <span>Editar</span>
                </>
              ) : (
                <>
                  <Eye className="w-2.5 h-2.5" />
                  <span>Visualizar</span>
                </>
              )}
            </button>
          </div>
        )}

        {isPreview ? (
          <div className="nodrag nowheel min-h-[72px] max-h-[320px] overflow-y-auto note-textarea flex flex-col gap-1 text-[12.5px] leading-[1.55] text-zinc-300">
            {data.body.trim() ? (
              data.body.split('\n').map((line, index) => {
                const checkMatch = line.match(/^\s*(?:-\s*)?\[([ xX])\]\s*(.*)$/)
                if (checkMatch) {
                  const checked = checkMatch[1].toLowerCase() === 'x'
                  return (
                    <button
                      key={index}
                      type="button"
                      onClick={() => toggleCheckboxLine(index)}
                      className="flex items-start gap-2 text-left py-0.5 group/chk cursor-pointer"
                    >
                      <span
                        className={`mt-0.5 w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          checked
                            ? 'bg-emerald-500/80 border-emerald-400 text-white'
                            : 'border-white/25 group-hover/chk:border-indigo-400'
                        }`}
                      >
                        {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </span>
                      <span
                        className={
                          checked ? 'line-through text-zinc-500' : 'text-zinc-300'
                        }
                      >
                        {renderInlineMarkdown(checkMatch[2])}
                      </span>
                    </button>
                  )
                }

                if (line.startsWith('### ')) {
                  return (
                    <h4
                      key={index}
                      className="text-[12.5px] font-semibold text-zinc-100 mt-1"
                    >
                      {renderInlineMarkdown(line.slice(4))}
                    </h4>
                  )
                }
                if (line.startsWith('## ')) {
                  return (
                    <h3
                      key={index}
                      className="text-[13.5px] font-semibold text-zinc-100 mt-1"
                    >
                      {renderInlineMarkdown(line.slice(3))}
                    </h3>
                  )
                }
                if (line.startsWith('# ')) {
                  return (
                    <h2
                      key={index}
                      className="text-[14.5px] font-semibold text-white mt-1"
                    >
                      {renderInlineMarkdown(line.slice(2))}
                    </h2>
                  )
                }

                const bulletMatch = line.match(/^\s*(?:-|\*|•)\s+(.*)$/)
                if (bulletMatch) {
                  return (
                    <div key={index} className="flex items-start gap-1.5 pl-1">
                      <span className="text-indigo-400 mt-0.5">•</span>
                      <span>{renderInlineMarkdown(bulletMatch[1])}</span>
                    </div>
                  )
                }

                if (!line.trim()) {
                  return <div key={index} className="h-1.5" />
                }

                return <p key={index}>{renderInlineMarkdown(line)}</p>
              })
            ) : (
              <span className="text-zinc-600 italic">Nota vazia</span>
            )}
          </div>
        ) : (
          <textarea
            ref={textareaRef}
            readOnly={!canEdit}
            value={data.body}
            onChange={(e) => updateNodeData(id, { body: e.target.value })}
            onFocus={() => {
              if (canEdit) setIsFocused(true)
            }}
            onBlur={() => setIsFocused(false)}
            placeholder="Escreva uma nota, ideia ou referência..."
            rows={3}
            className="nodrag nowheel note-textarea w-full resize-none bg-transparent text-[12.5px] leading-[1.55] text-zinc-400 placeholder:text-zinc-600/80 outline-none border-none overflow-y-auto"
          />
        )}
      </div>
    </div>
  )
}

export const NoteCard = memo(NoteCardComponent)
