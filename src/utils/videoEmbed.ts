export interface VideoEmbedInfo {
  kind: 'youtube' | 'vimeo' | 'loom' | 'mp4'
  embedUrl: string
}

const SAFE_ID_RE = /^[a-zA-Z0-9_-]+$/
const NUMERIC_ID_RE = /^\d+$/

/**
 * Parses a URL into an embeddable video descriptor for YouTube, Vimeo, Loom,
 * or direct video files (.mp4, .webm, .mov). Returns null if unrecognized.
 */
export function parseVideoEmbed(rawUrl: string): VideoEmbedInfo | null {
  const trimmed = rawUrl.trim()
  if (!trimmed) return null

  const candidate =
    trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? trimmed
      : `https://${trimmed}`

  let parsed: URL
  try {
    parsed = new URL(candidate)
  } catch {
    return null
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '')
  const segments = parsed.pathname.split('/').filter(Boolean)

  // YouTube: youtube.com/watch?v=ID, youtu.be/ID, youtube.com/shorts/ID, youtube.com/embed/ID
  if (host === 'youtu.be') {
    const id = segments[0] ?? ''
    if (SAFE_ID_RE.test(id)) {
      return {
        kind: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
      }
    }
  }

  if (host === 'youtube.com' || host === 'm.youtube.com') {
    let id = ''
    if (parsed.pathname === '/watch') {
      id = parsed.searchParams.get('v') ?? ''
    } else if (segments[0] === 'shorts' || segments[0] === 'embed') {
      id = segments[1] ?? ''
    }
    if (SAFE_ID_RE.test(id)) {
      return {
        kind: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
      }
    }
  }

  // Vimeo: vimeo.com/ID or player.vimeo.com/video/ID
  if (host === 'vimeo.com') {
    const id = segments[segments.length - 1] ?? ''
    if (NUMERIC_ID_RE.test(id)) {
      return {
        kind: 'vimeo',
        embedUrl: `https://player.vimeo.com/video/${id}`,
      }
    }
  }

  if (host === 'player.vimeo.com' && segments[0] === 'video') {
    const id = segments[1] ?? ''
    if (NUMERIC_ID_RE.test(id)) {
      return {
        kind: 'vimeo',
        embedUrl: `https://player.vimeo.com/video/${id}`,
      }
    }
  }

  // Loom: loom.com/share/ID or loom.com/embed/ID
  if (host === 'loom.com' && (segments[0] === 'share' || segments[0] === 'embed')) {
    const id = segments[1] ?? ''
    if (SAFE_ID_RE.test(id)) {
      return {
        kind: 'loom',
        embedUrl: `https://www.loom.com/embed/${id}`,
      }
    }
  }

  // Direct video URL (.mp4, .webm, .mov before ?)
  const lowerPath = parsed.pathname.toLowerCase()
  if (
    lowerPath.endsWith('.mp4') ||
    lowerPath.endsWith('.webm') ||
    lowerPath.endsWith('.mov')
  ) {
    return {
      kind: 'mp4',
      embedUrl: parsed.href,
    }
  }

  return null
}
