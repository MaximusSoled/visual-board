import { toPng } from 'html-to-image'
import JSZip from 'jszip'
import type { BoardNode, WorkspaceBackupPayload } from '../types/board'
import { resolveCaptureFileUrl } from './captureClient'

function slugifyBoardTitle(title: string): string {
  const clean = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return clean || 'visual-board'
}

export async function exportBoardAsPng(boardTitle: string): Promise<void> {
  const target =
    (document.querySelector('.react-flow') as HTMLElement | null) ??
    (document.querySelector('.react-flow__viewport') as HTMLElement | null)
  if (!target) {
    throw new Error('Área do canvas não encontrada para exportação.')
  }

  const dataUrl = await toPng(target, {
    backgroundColor: '#0A0A0C',
    pixelRatio: 2,
    filter: (node) => {
      if (!(node instanceof HTMLElement)) return true
      if (
        node.classList.contains('react-flow__controls') ||
        node.classList.contains('react-flow__minimap') ||
        node.classList.contains('no-print')
      ) {
        return false
      }
      return true
    },
  })

  const a = document.createElement('a')
  a.href = dataUrl
  a.download = `${slugifyBoardTitle(boardTitle)}.png`
  a.click()
}

export function exportBoardAsMarkdown(
  boardTitle: string,
  nodes: BoardNode[],
): void {
  const lines: string[] = [`# ${boardTitle || 'Visual Board'}`, '']

  for (const node of nodes) {
    if (node.type === 'note') {
      lines.push(`## ${node.data.title || 'Nota'}`)
      if (node.data.body.trim()) lines.push(node.data.body.trim())
      lines.push('')
    } else if (node.type === 'document') {
      lines.push(`## 📄 ${node.data.title || 'Documento'}`)
      if (node.data.content.trim()) lines.push(node.data.content.trim())
      lines.push('')
    } else if (node.type === 'column') {
      lines.push(`## ${node.data.title || 'Coluna'}`)
      for (const item of node.data.items) {
        lines.push(`- **${item.title || 'Item'}**${item.body ? `: ${item.body}` : ''}`)
      }
      lines.push('')
    } else if (node.type === 'todo') {
      lines.push(`## ${node.data.title || 'To-do'}`)
      for (const item of node.data.items) {
        lines.push(`- [${item.done ? 'x' : ' '}] ${item.text}`)
      }
      lines.push('')
    } else if (node.type === 'link') {
      const label = node.data.title || node.data.url || 'Link'
      lines.push(`## 🔗 ${label}`)
      if (node.data.url) lines.push(`URL: ${node.data.url}`)
      if (node.data.description) lines.push(node.data.description)
      lines.push('')
    } else if (node.type === 'swatch') {
      lines.push(
        `- 🎨 **${node.data.label || 'Cor'}**: \`${node.data.color.toUpperCase()}\``,
      )
    } else if (node.type === 'comment') {
      const status = node.data.resolved ? 'Resolvido' : 'Aberto'
      lines.push(
        `> 💬 **${node.data.author || 'Comentário'}** (${status}): ${node.data.text}`,
      )
      lines.push('')
    } else if (node.type === 'subboard') {
      lines.push(`- 📁 **Sub-board**: ${node.data.title || 'Sem título'}`)
    } else if (node.type === 'file') {
      lines.push(`- 📎 **Arquivo**: ${node.data.name}`)
    } else if (node.type === 'image') {
      lines.push(
        `- 🖼️ **Imagem**: ${node.data.caption || node.data.fileName || 'Imagem'}`,
      )
    }
  }

  const blob = new Blob([lines.join('\n')], {
    type: 'text/markdown;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${slugifyBoardTitle(boardTitle)}.md`
  a.click()
  URL.revokeObjectURL(url)
}

export function exportBoardAsPdf(): void {
  window.print()
}

function sanitizeZipEntryName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'arquivo'
}

function extensionFromMime(mime: string): string {
  const clean = mime.split(';')[0]?.trim().toLowerCase() ?? ''
  const map: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/svg+xml': 'svg',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
    'application/pdf': 'pdf',
    'text/plain': 'txt',
    'text/html': 'html',
    'application/json': 'json',
  }
  if (map[clean]) return map[clean]
  const slashIdx = clean.indexOf('/')
  if (slashIdx !== -1) {
    const sub = clean.slice(slashIdx + 1).replace(/[^a-z0-9]/g, '')
    if (sub) return sub
  }
  return 'bin'
}

function decodeBase64DataUrl(
  dataUrl: string,
): { bytes: Uint8Array; ext: string } | null {
  const match = /^data:([^;,]+)?(?:;base64)?,(.*)$/i.exec(dataUrl)
  if (!match) return null
  const mime = match[1] || 'application/octet-stream'
  const payload = match[2] || ''
  const isBase64 = /;base64,/i.test(dataUrl)
  try {
    const binary = isBase64 ? atob(payload) : decodeURIComponent(payload)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i)
    }
    return { bytes, ext: extensionFromMime(mime) }
  } catch {
    return null
  }
}

async function fetchMediaBlobGracefully(
  rawUrl: string,
  timeoutMs = 10000,
): Promise<{ blob: Blob; ext: string } | null> {
  const resolved = resolveCaptureFileUrl(rawUrl)
  if (!resolved || resolved.startsWith('data:') || resolved.startsWith('blob:')) {
    return null
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(resolved, { signal: controller.signal })
    if (!res.ok) return null
    const blob = await res.blob()
    if (blob.size === 0) return null
    const contentType = res.headers.get('content-type') || blob.type || ''
    let ext = contentType ? extensionFromMime(contentType) : ''
    if (!ext || ext === 'bin') {
      try {
        const pathname = new URL(resolved, window.location.origin).pathname
        const dotIdx = pathname.lastIndexOf('.')
        if (dotIdx !== -1) {
          const pathExt = pathname.slice(dotIdx + 1).toLowerCase()
          if (/^[a-z0-9]{2,5}$/.test(pathExt)) ext = pathExt
        }
      } catch {
        // ignore URL parse error
      }
    }
    return { blob, ext: ext || 'bin' }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export async function exportWorkspaceAsZip(
  boardTitle: string,
  payload: WorkspaceBackupPayload,
): Promise<void> {
  const zip = new JSZip()
  zip.file('workspace.json', JSON.stringify(payload, null, 2))

  const assetsFolder = zip.folder('assets')
  const mediaFolder = zip.folder('media')

  const mediaTasks: Promise<void>[] = []

  for (const node of payload.nodes) {
    const data = node.data ?? {}

    if (assetsFolder) {
      if (Array.isArray(data.screenshots)) {
        data.screenshots.forEach((shot, idx) => {
          if (typeof shot === 'string' && shot.startsWith('data:')) {
            const decoded = decodeBase64DataUrl(shot)
            if (decoded) {
              assetsFolder.file(
                `${sanitizeZipEntryName(node.id)}-screenshot-${idx + 1}.${decoded.ext}`,
                decoded.bytes,
              )
            }
          }
        })
      }

      if (typeof data.src === 'string' && data.src.startsWith('data:')) {
        const decoded = decodeBase64DataUrl(data.src)
        if (decoded) {
          const baseName =
            typeof data.fileName === 'string' && data.fileName.trim()
              ? sanitizeZipEntryName(data.fileName.replace(/\.[^.]+$/, ''))
              : 'image'
          assetsFolder.file(
            `${sanitizeZipEntryName(node.id)}-${baseName}.${decoded.ext}`,
            decoded.bytes,
          )
        }
      }

      if (typeof data.dataUrl === 'string' && data.dataUrl.startsWith('data:')) {
        const decoded = decodeBase64DataUrl(data.dataUrl)
        if (decoded) {
          const rawName =
            typeof data.name === 'string' && data.name.trim()
              ? sanitizeZipEntryName(data.name)
              : `file.${decoded.ext}`
          assetsFolder.file(
            `${sanitizeZipEntryName(node.id)}-${rawName}`,
            decoded.bytes,
          )
        }
      }
    }

    if (mediaFolder) {
      const mediaFields: Array<{ key: string; url: unknown; preferredName?: string }> = [
        { key: 'captured-vsl', url: data.capturedVideoUrl },
        { key: 'snapshot', url: data.capturedSnapshotUrl },
        {
          key: 'creative-video',
          url: data.videoUrl,
          preferredName:
            typeof data.fileName === 'string' && data.fileName.trim()
              ? data.fileName
              : undefined,
        },
        {
          key: 'creative-image',
          url: data.imageUrl,
          preferredName:
            typeof data.fileName === 'string' && data.fileName.trim()
              ? data.fileName
              : undefined,
        },
      ]

      const seenUrls = new Set<string>()
      for (const field of mediaFields) {
        if (typeof field.url !== 'string' || !field.url.trim()) continue
        if (seenUrls.has(field.url)) continue
        seenUrls.add(field.url)

        const rawUrl = field.url
        mediaTasks.push(
          fetchMediaBlobGracefully(rawUrl).then((fetched) => {
            if (!fetched) return
            const entryName = field.preferredName
              ? `${sanitizeZipEntryName(node.id)}-${sanitizeZipEntryName(field.preferredName)}`
              : `${sanitizeZipEntryName(node.id)}-${field.key}.${fetched.ext}`
            mediaFolder.file(entryName, fetched.blob)
          }),
        )
      }
    }
  }

  await Promise.allSettled(mediaTasks)

  const zipBlob = await zip.generateAsync({ type: 'blob' })
  const url = URL.createObjectURL(zipBlob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${slugifyBoardTitle(boardTitle)}-pacote.zip`
  a.click()
  URL.revokeObjectURL(url)
}
