interface R2ObjectBody {
  body: ReadableStream
  size: number
  httpMetadata?: {
    contentType?: string
  }
}

interface R2BucketBinding {
  get: (
    key: string,
    options?: { range?: { offset: number; length?: number } },
  ) => Promise<R2ObjectBody | null>
}

interface Env {
  MEDIA_BUCKET?: R2BucketBinding
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const bucket = context.env.MEDIA_BUCKET
  if (!bucket) {
    return new Response('R2 MEDIA_BUCKET não vinculado.', { status: 503 })
  }

  const rawPath = context.params.path
  const key = Array.isArray(rawPath) ? rawPath.join('/') : String(rawPath || '')
  if (!key || key.includes('..')) {
    return new Response('Caminho inválido.', { status: 400 })
  }

  const url = new URL(context.request.url)
  const isDownload = url.searchParams.get('download') === '1'
  const rangeHeader = context.request.headers.get('range')

  if (rangeHeader) {
    const match = /^bytes=(\d+)-(\d*)$/i.exec(rangeHeader.trim())
    if (match) {
      const start = Number(match[1])
      const end = match[2] ? Number(match[2]) : undefined
      const length = end !== undefined ? Math.max(1, end - start + 1) : undefined
      const obj = await bucket.get(key, {
        range: { offset: start, ...(length ? { length } : {}) },
      })
      if (!obj) return new Response('Não encontrado.', { status: 404 })

      const actualEnd = end !== undefined ? Math.min(end, obj.size - 1) : obj.size - 1
      const headers = new Headers()
      headers.set('Content-Type', obj.httpMetadata?.contentType || 'application/octet-stream')
      headers.set('Accept-Ranges', 'bytes')
      headers.set('Content-Range', `bytes ${start}-${actualEnd}/${obj.size}`)
      headers.set('Content-Length', String(actualEnd - start + 1))
      headers.set('Cache-Control', 'public, max-age=31536000, immutable')
      return new Response(obj.body, { status: 206, headers })
    }
  }

  const obj = await bucket.get(key)
  if (!obj) {
    return new Response('Arquivo não encontrado.', { status: 404 })
  }

  const headers = new Headers()
  headers.set('Content-Type', obj.httpMetadata?.contentType || 'application/octet-stream')
  headers.set('Content-Length', String(obj.size))
  headers.set('Accept-Ranges', 'bytes')
  headers.set('Cache-Control', 'public, max-age=31536000, immutable')
  if (isDownload) {
    const fileName = key.split('/').pop() || 'arquivo'
    headers.set('Content-Disposition', `attachment; filename="${fileName}"`)
  }

  return new Response(obj.body, { status: 200, headers })
}
