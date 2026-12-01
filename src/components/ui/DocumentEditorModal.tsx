import { useEffect, useRef } from 'react'
import {
  Bold,
  FileText,
  Heading1,
  Heading2,
  Italic,
  List,
  Quote,
  X,
} from 'lucide-react'
import type { DocumentNode } from '../../types/board'

interface DocumentEditorModalProps {
  node: DocumentNode | null
  onClose: () => void
  onChangeTitle: (title: string) => void
  onChangeContent: (content: string) => void
}

export function DocumentEditorModal({
  node,
  onClose,
  onChangeTitle,
  onChangeContent,
}: DocumentEditorModalProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    if (!node) return
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [node, onClose])

  if (!node) return null

  const { title, content } = node.data
  const trimmed = content.trim()
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0
  const charCount = content.length

  function applyWrap(prefix: string, suffix = prefix, placeholder = 'texto') {
    const el = textareaRef.current
    if (!el) {
      onChangeContent(`${content}${content ? '\n' : ''}${prefix}${placeholder}${suffix}`)
      return
    }
    const start = el.selectionStart
    const end = el.selectionEnd
    const selected = content.slice(start, end) || placeholder
    const next = content.slice(0, start) + prefix + selected + suffix + content.slice(end)
    onChangeContent(next)
    requestAnimationFrame(() => {
      el.focus()
      const cursorStart = start + prefix.length
      el.setSelectionRange(cursorStart, cursorStart + selected.length)
    })
  }

  function applyLinePrefix(prefix: string) {
    const el = textareaRef.current
    if (!el) {
      onChangeContent(`${content}${content ? '\n' : ''}${prefix}`)
      return
    }
    const start = el.selectionStart
    const lineStart = content.lastIndexOf('\n', start - 1) + 1
    const next = content.slice(0, lineStart) + prefix + content.slice(lineStart)
    onChangeContent(next)
    requestAnimationFrame(() => {
      el.focus()
      const nextCursor = start + prefix.length
      el.setSelectionRange(nextCursor, nextCursor)
    })
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8 bg-black/75 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Editor de documento"
        className="w-full max-w-3xl h-[82vh] flex flex-col bg-[#121216] border border-white/12 rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden"
      >
        {/* Top Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/[0.08] bg-[#15151A]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center text-indigo-300 shrink-0">
              <FileText className="w-3.5 h-3.5" />
            </div>
            <span className="text-[12px] font-medium text-zinc-400 truncate">
              Documento • Auto-salvo
            </span>
          </div>

          {/* Formatting Toolbar */}
          <div className="flex items-center gap-1 px-2 py-1 rounded-xl bg-white/[0.04] border border-white/[0.07]">
            <button
              type="button"
              title="Título H1"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyLinePrefix('# ')}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <Heading1 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Subtítulo H2"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyLinePrefix('## ')}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <Heading2 className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-4 bg-white/10 mx-0.5" />
            <button
              type="button"
              title="Negrito"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyWrap('**', '**', 'negrito')}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Itálico"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyWrap('*', '*', 'itálico')}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-4 bg-white/10 mx-0.5" />
            <button
              type="button"
              title="Lista"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyLinePrefix('- ')}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Citação"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyLinePrefix('> ')}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <Quote className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar editor"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Editor Body */}
        <div className="flex-1 flex flex-col px-8 sm:px-14 py-8 overflow-y-auto note-textarea">
          <input
            type="text"
            value={title}
            onChange={(e) => onChangeTitle(e.target.value)}
            placeholder="Título do documento..."
            className="w-full bg-transparent text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-zinc-100 placeholder:text-zinc-600 outline-none border-none mb-5"
          />

          <textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => onChangeContent(e.target.value)}
            placeholder="Comece a escrever seu documento, roteiro, briefing ou pauta..."
            className="flex-1 w-full resize-none bg-transparent text-[15px] leading-[1.75] text-zinc-300 placeholder:text-zinc-600 outline-none border-none note-textarea"
          />
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-2.5 border-t border-white/[0.07] bg-[#15151A] text-[11px] font-mono text-zinc-500">
          <div className="flex items-center gap-3 tabular-nums">
            <span>
              {wordCount} {wordCount === 1 ? 'palavra' : 'palavras'}
            </span>
            <span>•</span>
            <span>{charCount} caracteres</span>
          </div>
          <span className="text-zinc-500">Pressione Esc para fechar</span>
        </div>
      </div>
    </div>
  )
}
