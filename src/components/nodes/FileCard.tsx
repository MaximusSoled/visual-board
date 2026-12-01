import { memo, useState } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import {
  Download,
  Eye,
  File as FileIcon,
  FileArchive,
  FileAudio,
  FileText,
  FileVideo,
  GripHorizontal,
  Trash2,
} from 'lucide-react'
import { HANDLE_CLASS } from '../../constants/accents'
import { useBoardActions } from '../../context/BoardActionsContext'
import type { FileNode } from '../../types/board'

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function renderFileIcon(mimeType: string, name: string) {
  if (mimeType.startsWith('audio/')) {
    return <FileAudio className="w-4 h-4 text-violet-300" />
  }
  if (mimeType.startsWith('video/')) {
    return <FileVideo className="w-4 h-4 text-sky-300" />
  }
  if (mimeType === 'application/pdf' || name.toLowerCase().endsWith('.pdf')) {
    return <FileText className="w-4 h-4 text-rose-300" />
  }
  if (
    mimeType.includes('zip') ||
    mimeType.includes('compressed') ||
    /\.(zip|rar|7z|tar|gz)$/i.test(name)
  ) {
    return <FileArchive className="w-4 h-4 text-amber-300" />
  }
  return <FileIcon className="w-4 h-4 text-indigo-300" />
}

function FileCardComponent({ id, data, selected }: NodeProps<FileNode>) {
  const { deleteNode, canEdit, canDownload } = useBoardActions()
  const [showPdfPreview, setShowPdfPreview] = useState(false)

  const isAudio = data.mimeType.startsWith('audio/')
  const isVideo = data.mimeType.startsWith('video/')
  const isPdf =
    data.mimeType === 'application/pdf' ||
    data.name.toLowerCase().endsWith('.pdf')

  return (
    <div
      className={`group relative w-[272px] rounded-xl border bg-[#141418] transition-all duration-150 ${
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

      {/* Header */}
      <div className="note-drag-handle flex items-center justify-between px-3 pt-2 pb-1 cursor-grab active:cursor-grabbing select-none">
        <div className="flex items-center gap-1.5 text-zinc-600 group-hover:text-zinc-400 transition-colors">
          <GripHorizontal className="w-3.5 h-3.5" />
          <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            Arquivo
          </span>
        </div>

        {canEdit && (
          <button
            type="button"
            title="Excluir arquivo"
            aria-label="Excluir arquivo"
            onClick={() => deleteNode(id)}
            className={`nodrag p-1 rounded-md text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-all duration-150 cursor-pointer ${
              selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* File Info */}
      <div className="px-3 pb-3 pt-1 flex flex-col gap-2.5">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-white/[0.05] border border-white/10 flex items-center justify-center shrink-0">
            {renderFileIcon(data.mimeType, data.name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[12.5px] font-medium text-zinc-100 truncate">
              {data.name}
            </p>
            <p className="text-[11px] font-mono text-zinc-500">
              {formatFileSize(data.size)}
            </p>
          </div>
        </div>

        {/* Embedded Media Previews */}
        {isAudio && data.dataUrl && (
          <audio
            controls
            controlsList={!canDownload ? 'nodownload' : undefined}
            onContextMenu={!canDownload ? (e) => e.preventDefault() : undefined}
            src={data.dataUrl}
            className="nodrag w-full h-8 rounded-lg"
          />
        )}

        {isVideo && data.dataUrl && (
          <video
            controls
            controlsList={!canDownload ? 'nodownload noplaybackrate' : undefined}
            disablePictureInPicture={!canDownload}
            onContextMenu={!canDownload ? (e) => e.preventDefault() : undefined}
            src={data.dataUrl}
            className="nodrag w-full max-h-40 rounded-lg bg-black border border-white/10"
          />
        )}

        {isPdf && showPdfPreview && data.dataUrl && (
          <iframe
            src={data.dataUrl}
            title={data.name}
            className="nodrag w-full h-48 rounded-lg border border-white/10 bg-white"
          />
        )}

        {/* Actions */}
        <div className="nodrag flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
          {isPdf ? (
            <button
              type="button"
              onClick={() => setShowPdfPreview((prev) => !prev)}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-[11px] font-medium text-zinc-300 transition-colors cursor-pointer"
            >
              <Eye className="w-3 h-3" />
              <span>{showPdfPreview ? 'Ocultar PDF' : 'Visualizar PDF'}</span>
            </button>
          ) : (
            <span className="text-[10.5px] text-zinc-500 truncate max-w-[130px]">
              {data.mimeType || 'Arquivo'}
            </span>
          )}

          {canDownload && (
            <a
              href={data.dataUrl}
              download={data.name}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 text-[11px] font-medium text-indigo-200 transition-colors"
            >
              <Download className="w-3 h-3" />
              <span>Baixar</span>
            </a>
          )}
        </div>
      </div>
    </div>
  )
}

export const FileCard = memo(FileCardComponent)
