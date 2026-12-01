import http from 'node:http'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import crypto from 'node:crypto'
import { chromium } from 'playwright'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'

const execFileAsync = promisify(execFile)

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '..')
const DOWNLOADS_DIR = path.join(ROOT_DIR, 'downloads')
const SNAPSHOTS_DIR = path.join(DOWNLOADS_DIR, 'snapshots')
const ADS_DIR = path.join(DOWNLOADS_DIR, 'ads')
const SHARES_DIR = path.join(DOWNLOADS_DIR, 'shares')
const R2_CONFIG_PATH = path.join(__dirname, 'r2-config.json')
const PORT = Number(process.env.PORT || process.env.CAPTURE_PORT || 5174)
const CHROMIUM_LAUNCH_ARGS = [
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--disable-dev-shm-usage',
  '--disable-gpu',
  '--disable-extensions',
  '--disable-background-networking',
  '--disable-default-apps',
  '--mute-audio',
  '--no-first-run',
]

function getR2Config() {
  let fileConfig = {}
  try {
    if (fs.existsSync(R2_CONFIG_PATH)) {
      const raw = fs.readFileSync(R2_CONFIG_PATH, 'utf-8')
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') {
        fileConfig = parsed
      }
    }
  } catch {
    // Ignore malformed r2-config.json
  }

  const accountId = String(
    process.env.R2_ACCOUNT_ID || fileConfig.accountId || fileConfig.R2_ACCOUNT_ID || '',
  ).trim()
  const accessKeyId = String(
    process.env.R2_ACCESS_KEY_ID || fileConfig.accessKeyId || fileConfig.R2_ACCESS_KEY_ID || '',
  ).trim()
  const secretAccessKey = String(
    process.env.R2_SECRET_ACCESS_KEY ||
      fileConfig.secretAccessKey ||
      fileConfig.R2_SECRET_ACCESS_KEY ||
      '',
  ).trim()
  const bucketName = String(
    process.env.R2_BUCKET_NAME || fileConfig.bucketName || fileConfig.R2_BUCKET_NAME || '',
  ).trim()
  const publicUrl = String(
    process.env.R2_PUBLIC_URL || fileConfig.publicUrl || fileConfig.R2_PUBLIC_URL || '',
  ).trim()

  return { accountId, accessKeyId, secretAccessKey, bucketName, publicUrl }
}

const R2_BUCKET_DEFAULT = 'visual-board-media'
const R2_PUBLIC_PROXY_BASE = 'https://visual-board.pages.dev/api/media'
const R2_FREE_TIER_SAFE_BYTES = Math.floor(8.5 * 1024 * 1024 * 1024) // 8.5 GB cap (1.5 GB safety margin under 10 GB free tier)
const R2_USAGE_FILE = path.join(DOWNLOADS_DIR, 'r2-usage.json')

async function getTrackedR2Bytes() {
  try {
    const raw = await fsp.readFile(R2_USAGE_FILE, 'utf-8')
    const parsed = JSON.parse(raw)
    return Number(parsed.totalBytes || 0)
  } catch {
    return 0
  }
}

async function addTrackedR2Bytes(bytes) {
  try {
    await fsp.mkdir(DOWNLOADS_DIR, { recursive: true })
    const current = await getTrackedR2Bytes()
    await fsp.writeFile(
      R2_USAGE_FILE,
      JSON.stringify({ totalBytes: current + bytes, updatedAt: Date.now() }, null, 2),
      'utf-8',
    )
  } catch {
    // ignore tracking write errors
  }
}

function isR2Configured() {
  return true
}

async function uploadToR2IfConfigured(localFilePath, objectKey, contentType) {
  const cleanKey = objectKey.replace(/^\/+/, '')
  const stat = await fsp.stat(localFilePath).catch(() => null)
  if (!stat || stat.size === 0) return null

  // Hard Free-Tier Guardrail: never exceed 8.5 GB in R2
  const usedBytes = await getTrackedR2Bytes()
  if (usedBytes + stat.size > R2_FREE_TIER_SAFE_BYTES) {
    console.warn(
      `[capture-server] Limite seguro gratuito R2 (8.5 GB) atingido (${usedBytes} bytes). Mantendo arquivo localmente.`,
    )
    return null
  }

  const cfg = getR2Config()
  if (
    cfg.accountId &&
    cfg.accessKeyId &&
    cfg.secretAccessKey &&
    cfg.bucketName &&
    cfg.publicUrl
  ) {
    try {
      const client = new S3Client({
        region: 'auto',
        endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId: cfg.accessKeyId,
          secretAccessKey: cfg.secretAccessKey,
        },
      })
      const body = await fsp.readFile(localFilePath)
      await client.send(
        new PutObjectCommand({
          Bucket: cfg.bucketName,
          Key: cleanKey,
          Body: body,
          ContentType: contentType,
        }),
      )
      await addTrackedR2Bytes(stat.size)
      return `${cfg.publicUrl.replace(/\/+$/, '')}/${cleanKey}`
    } catch (err) {
      console.warn('[capture-server] Falha no upload R2 S3:', err?.message || err)
    }
  }

  // Fallback: upload directly using authenticated Wrangler OAuth CLI -> served via Pages /api/media/*
  try {
    const npxBin = process.platform === 'win32' ? 'npx.cmd' : 'npx'
    await new Promise((resolve, reject) => {
      execFile(
        npxBin,
        [
          'wrangler',
          'r2',
          'object',
          'put',
          `${R2_BUCKET_DEFAULT}/${cleanKey}`,
          `--file=${localFilePath}`,
          `--content-type=${contentType}`,
          '--remote',
        ],
        {
          cwd: path.resolve(__dirname, '..'),
          timeout: 60_000,
          shell: process.platform === 'win32',
        },
        (error, _stdout, stderr) => {
          if (error) {
            reject(new Error(stderr || error.message))
            return
          }
          resolve()
        },
      )
    })
    await addTrackedR2Bytes(stat.size)
    return `${R2_PUBLIC_PROXY_BASE}/${cleanKey}`
  } catch (err) {
    console.warn('[capture-server] Falha no upload R2 via Wrangler, usando URL local:', err?.message || err)
    return null
  }
}

const DESKTOP_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const KNOWN_PLAYER_DOMAINS = [
  'converteai.net',
  'vturb',
  'pandavideo',
  'b-cdn.net',
  'vimeo.com',
  'youtube.com',
  'youtu.be',
  'wistia',
  'cloudflarestream.com',
  'videodelivery.net',
  'loom.com',
]

const AD_ANALYTICS_BLOCKLIST = [
  'doubleclick.net',
  'googlesyndication.com',
  'google-analytics.com',
  'googletagmanager.com',
  'facebook.net',
  'connect.facebook.net',
  'analytics.tiktok.com',
  'pixel.',
  '/pixel',
  'ads.',
  '/ads/',
  'hotjar.com',
  'clarity.ms',
]

const STATIC_ASSET_EXT_RE =
  /\.(js|mjs|css|map|png|jpe?g|gif|webp|svg|ico|woff2?|ttf|eot|json|vtt|srt)(\?|$)/i

const VIDEO_EXT_RE = /\.(m3u8|mp4|webm|mov)(\?|$)/i
const DIRECT_VIDEO_EXT_RE = /\.(mp4|webm|mov)(\?|$)/i

/**
 * Recursively searches for a target executable inside %LOCALAPPDATA%\Microsoft\WinGet\Packages
 * up to a bounded depth so newly installed WinGet packages work without restarting the terminal.
 */
async function findInWinGetPackages(exeName) {
  if (process.platform !== 'win32') return null
  const localAppData = process.env.LOCALAPPDATA
  if (!localAppData) return null

  const packagesDir = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages')
  try {
    await fsp.access(packagesDir)
  } catch {
    return null
  }

  const queue = [{ dir: packagesDir, depth: 0 }]
  const maxDepth = 4

  while (queue.length > 0) {
    const { dir, depth } = queue.shift()
    let entries
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true })
    } catch {
      continue
    }

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name)
      if (entry.isFile() && entry.name.toLowerCase() === exeName.toLowerCase()) {
        return fullPath
      }
      if (entry.isDirectory() && depth < maxDepth) {
        queue.push({ dir: fullPath, depth: depth + 1 })
      }
    }
  }

  return null
}

/**
 * Resolves an executable path from PATH or WinGet Packages.
 */
async function resolveBinary(name) {
  const exeName = process.platform === 'win32' ? `${name}.exe` : name

  try {
    const cmd = process.platform === 'win32' ? 'where.exe' : 'which'
    const { stdout } = await execFileAsync(cmd, [name], { timeout: 4000 })
    const firstMatch = stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean)
    if (firstMatch) return firstMatch
  } catch {
    // Fallback to WinGet packages
  }

  const wingetPath = await findInWinGetPackages(exeName)
  if (wingetPath) return wingetPath

  return null
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Range',
  })
  res.end(body)
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    req.on('data', (chunk) => {
      total += chunk.length
      if (total > maxBytes) {
        reject(new Error('Payload muito grande'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf-8')
        resolve(raw ? JSON.parse(raw) : {})
      } catch {
        reject(new Error('JSON inválido'))
      }
    })
    req.on('error', reject)
  })
}

function validateHttpUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null
  try {
    const parsed = new URL(raw.trim())
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    return parsed.href
  } catch {
    return null
  }
}

function isBlockedAnalyticsUrl(url) {
  const lower = url.toLowerCase()
  return AD_ANALYTICS_BLOCKLIST.some((pattern) => lower.includes(pattern))
}

function isKnownPlayerUrl(url) {
  const lower = url.toLowerCase()
  return KNOWN_PLAYER_DOMAINS.some((domain) => lower.includes(domain))
}

function scoreCandidate(candidate) {
  const lower = candidate.url.toLowerCase()
  if (lower.includes('.m3u8')) return 100
  if (DIRECT_VIDEO_EXT_RE.test(lower)) return 90
  if (candidate.source === 'dom-video') return 80
  if (candidate.source === 'iframe') return 70
  if (isKnownPlayerUrl(lower)) return 60
  return 10
}

function isDirectExtractorPageUrl(pageUrl) {
  const lower = pageUrl.toLowerCase()
  return (
    lower.includes('youtube.com/') ||
    lower.includes('youtu.be/') ||
    lower.includes('vimeo.com/') ||
    lower.includes('loom.com/') ||
    lower.includes('wistia.com/') ||
    lower.includes('wistia.net/')
  )
}

async function autoScrollPage(page) {
  await page.evaluate(async () => {
    const maxScrollHeight = Math.min(document.body.scrollHeight || 0, 12000)
    const step = 480
    for (let y = 0; y < maxScrollHeight; y += step) {
      window.scrollTo(0, y)
      await new Promise((r) => setTimeout(r, 120))
    }
    window.scrollTo(0, 0)
  })
}

async function tryTriggerPlay(page) {
  const selectors = [
    '.smartplayer-play-button',
    '.vjs-big-play-button',
    '[aria-label*="play" i]',
    'button[class*="play" i]',
    '.play-button',
    'video',
  ]
  for (const selector of selectors) {
    try {
      const locator = page.locator(selector).first()
      if ((await locator.count()) > 0 && (await locator.isVisible())) {
        await locator.click({ timeout: 1200, force: true })
        await page.waitForTimeout(700)
        break
      }
    } catch {
      // Ignore unclickable or missing play controls
    }
  }
}

async function tryNudgeVideoPitch(page) {
  let nudged = false
  for (const frame of page.frames()) {
    try {
      const didNudge = await frame.evaluate(() => {
        let changed = false

        // Walk regular DOM + Shadow DOM (e.g. vturb-smartplayer)
        const collectVideos = (root, out = []) => {
          root.querySelectorAll('video').forEach((v) => out.push(v))
          root.querySelectorAll('*').forEach((el) => {
            if (el.shadowRoot) collectVideos(el.shadowRoot, out)
          })
          return out
        }

        for (const video of collectVideos(document)) {
          try {
            video.muted = true
            video.playbackRate = 16
            if (typeof video.play === 'function') {
              void video.play().catch(() => {})
            }
            if (Number.isFinite(video.duration) && video.duration > 5) {
              video.currentTime = video.duration * 0.92
              video.dispatchEvent(new Event('timeupdate', { bubbles: true }))
              changed = true
            }
          } catch {
            // Ignore protected or unseekable video elements
          }
        }

        // Reveal common pitch-delay hidden containers (e.g. VTurb .esconder)
        document
          .querySelectorAll('.esconder, [class*="esconder"], [class*="pitch-delay"], [data-delay]')
          .forEach((el) => {
            try {
              const htmlEl = el
              if (window.getComputedStyle(htmlEl).display === 'none') {
                htmlEl.style.setProperty('display', 'block', 'important')
                htmlEl.style.setProperty('visibility', 'visible', 'important')
                htmlEl.style.setProperty('opacity', '1', 'important')
                changed = true
              }
            } catch {
              // ignore
            }
          })

        return changed
      })
      if (didNudge) nudged = true
    } catch {
      // Cross-origin or detached frame
    }
  }
  if (nudged) {
    await page.waitForTimeout(500).catch(() => {})
  }
  return nudged
}

const CHECKOUT_URL_RE =
  /pay\.kiwify\.com|pay\.hotmart\.com|pay\.cakto\.com|sun\.eduzz\.com|ev\.braip\.com|go\.perfectpay\.com|payment\.ticto|pay\.hub\.la|pay\.kirvano|checkout\.stripe\.com|mercadopago\.com.*checkout|\/checkout\b|^https?:\/\/checkout\./i

const CHECKOUT_CTA_TEXT_RE =
  /comprar|garantir vaga|quero agora|ir para o checkout|finalizar compra|assinar agora/i

const CHECKOUT_EXCLUDE_RE =
  /privac|politica|termo|terms|suporte|support|ajuda|help|whatsapp|wa\.me|api\.whatsapp|login|entrar|cadastro|signup|register|faq|contato|contact|instagram\.com|facebook\.com|fb\.com|youtube\.com|youtu\.be|tiktok\.com|twitter\.com|x\.com|linkedin\.com|linktr\.ee|bio\.site|beacons\.ai|t\.me|play\.google\.com|apps\.apple\.com/i

async function detectCheckoutUrlFromDom(page, currentUrl) {
  const normalizeForCompare = (raw) => {
    try {
      const u = new URL(raw)
      u.hash = ''
      return u.href.replace(/\/+$/, '')
    } catch {
      return String(raw || '').trim().replace(/\/+$/, '')
    }
  }

  // Never detect another checkout if we are already on a checkout/payment page
  if (CHECKOUT_URL_RE.test(currentUrl)) {
    return undefined
  }

  const currentNormalized = normalizeForCompare(currentUrl)
  const candidates = []

  for (const frame of page.frames()) {
    try {
      const frameEntries = await frame.evaluate(() => {
        const results = []
        const extractOnclickUrl = (onclickVal) => {
          if (!onclickVal) return ''
          const match = onclickVal.match(
            /(?:https?:\/\/|\/)[^\s'"`)]+/i,
          )
          return match ? match[0] : ''
        }

        const pushEntry = (rawUrl, text, source) => {
          if (!rawUrl) return
          const trimmed = String(rawUrl).trim()
          if (
            !trimmed ||
            trimmed.startsWith('#') ||
            trimmed.startsWith('javascript:') ||
            trimmed.startsWith('mailto:') ||
            trimmed.startsWith('tel:')
          ) {
            return
          }
          try {
            const resolved = new URL(trimmed, location.href).href
            if (!resolved.startsWith('http://') && !resolved.startsWith('https://')) {
              return
            }
            results.push({
              url: resolved,
              text: String(text || '').replace(/\s+/g, ' ').trim(),
              source,
            })
          } catch {
            // Ignore malformed URLs
          }
        }

        document.querySelectorAll('a[href]').forEach((el) => {
          const text = el.textContent || el.getAttribute('aria-label') || el.getAttribute('title') || ''
          pushEntry(el.getAttribute('href'), text, 'a[href]')
        })

        document.querySelectorAll('[data-href]').forEach((el) => {
          const text = el.textContent || el.getAttribute('aria-label') || ''
          pushEntry(el.getAttribute('data-href'), text, '[data-href]')
        })

        document.querySelectorAll('[data-url]').forEach((el) => {
          const text = el.textContent || el.getAttribute('aria-label') || ''
          pushEntry(el.getAttribute('data-url'), text, '[data-url]')
        })

        document.querySelectorAll('button[onclick]').forEach((el) => {
          const rawUrl = extractOnclickUrl(el.getAttribute('onclick') || '')
          const text = el.textContent || el.getAttribute('aria-label') || ''
          pushEntry(rawUrl, text, 'button[onclick]')
        })

        return results
      })

      for (const entry of frameEntries) {
        candidates.push(entry)
      }
    } catch {
      // Cross-origin or detached frame
    }
  }

  let bestUrl
  let bestScore = 0

  for (const item of candidates) {
    const validUrl = validateHttpUrl(item.url)
    if (!validUrl) continue
    if (isBlockedAnalyticsUrl(validUrl)) continue
    if (STATIC_ASSET_EXT_RE.test(validUrl)) continue

    const normalized = normalizeForCompare(validUrl)
    if (normalized === currentNormalized) continue

    const urlMatchesCheckout = CHECKOUT_URL_RE.test(validUrl)
    const textMatchesCta = CHECKOUT_CTA_TEXT_RE.test(item.text)

    if (!urlMatchesCheckout && !textMatchesCta) continue

    if (CHECKOUT_EXCLUDE_RE.test(validUrl) || CHECKOUT_EXCLUDE_RE.test(item.text)) {
      continue
    }

    // Reject bare root homepages (e.g. https://kiwify.com.br/) — real checkouts always have a product/offer path
    try {
      const parsed = new URL(validUrl)
      if (!parsed.pathname || parsed.pathname === '/') continue
    } catch {
      continue
    }

    let score = 0
    if (urlMatchesCheckout) score += 10
    if (textMatchesCta) score += 6
    if (item.source === 'a[href]') score += 2
    if (item.source === '[data-href]' || item.source === '[data-url]') score += 1

    if (score > bestScore) {
      bestScore = score
      bestUrl = validUrl
    }
  }

  return bestUrl
}

async function extractCheckoutOfferFromDom(
  page,
  pageTitle = '',
  currentUrl = '',
  targetUrl = '',
) {
  const isCheckoutUrl =
    CHECKOUT_URL_RE.test(targetUrl) || CHECKOUT_URL_RE.test(currentUrl)

  try {
    const extracted = await page.evaluate(
      ({ rawTitle, urlLooksLikeCheckout }) => {
        const bodyText = (document.body?.innerText || '').trim()
        const looksLikeCheckoutText =
          /finalizar compra|pagar agora|forma de pagamento|cartão de crédito|pix|boleto/i.test(
            bodyText,
          )

        if (!urlLooksLikeCheckout && !looksLikeCheckoutText) {
          return null
        }

        const cleanSpace = (val) => String(val || '').replace(/\s+/g, ' ').trim()

        // 1. Detect Order Bump containers first so we can both extract bump info
        //    and exclude bump prices from the main product price search.
        const bumpElements = []
        const seenBump = new Set()
        const addBumpEl = (el) => {
          if (!el || seenBump.has(el)) return
          // Avoid adding parent if a child is already added or vice-versa
          for (const existing of seenBump) {
            if (existing.contains(el) || el.contains(existing)) return
          }
          seenBump.add(el)
          bumpElements.push(el)
        }

        document
          .querySelectorAll(
            '[class*="bump"], [class*="orderbump"], [class*="order-bump"], [id*="bump"]',
          )
          .forEach((el) => addBumpEl(el))

        const bumpTriggerRe =
          /leve também|adicionar|aproveite|oferta especial|sim, quero/i
        const pricePresenceRe = /R\$\s*[\d.,]+/i

        document
          .querySelectorAll(
            'label, [class*="card"], [class*="box"], [class*="offer"], section, article, div',
          )
          .forEach((el) => {
            if (seenBump.has(el)) return
            const text = cleanSpace(el.innerText || '')
            if (!text || text.length > 600) return
            const hasCheckboxOrLabel =
              el.tagName === 'LABEL' ||
              Boolean(el.querySelector('input[type="checkbox"], input[type="radio"]'))
            if (!hasCheckboxOrLabel) return
            if (bumpTriggerRe.test(text) && pricePresenceRe.test(text)) {
              addBumpEl(el)
            }
          })

        const isInsideBump = (el) =>
          bumpElements.some((bumpEl) => bumpEl === el || bumpEl.contains(el))

        const extractNonInstallmentPrices = (text) => {
          const source = String(text || '')
          const matches = []
          const re = /R\$\s*[\d.,]+/gi
          let m
          while ((m = re.exec(source)) !== null) {
            const before = source.slice(Math.max(0, m.index - 25), m.index)
            // Ignore installment amounts like "12x de R$ 29,70" or "12x R$ 29,70"
            if (/\d+\s*x\s*(?:de)?\s*$/i.test(before)) {
              continue
            }
            const formatted = cleanSpace(m[0]).replace(/[.,]+$/, '').trim()
            if (!/\d/.test(formatted)) continue
            const after = source.slice(
              m.index + m[0].length,
              Math.min(source.length, m.index + m[0].length + 40),
            )
            const contextBefore = source.slice(
              Math.max(0, m.index - 45),
              m.index,
            )
            matches.push({
              price: formatted,
              context: `${contextBefore} ${after}`.toLowerCase(),
            })
          }
          return matches
        }

        // 2. Extract Order Bump Name & Price
        let orderBumpName
        let orderBumpPrice
        const genericBumpTitleRe =
          /^(?:sim,?\s*quero|adicionar|aproveite|oferta especial|leve também|incluir)$/i

        for (const bumpEl of bumpElements) {
          const bumpText = cleanSpace(bumpEl.innerText || '')
          if (!bumpText) continue
          const bumpPrices = extractNonInstallmentPrices(bumpText)
          if (bumpPrices.length === 0) continue

          orderBumpPrice = bumpPrices[0].price

          const titleSelectors =
            'h1, h2, h3, h4, strong, b, [class*="title"], [class*="name"]'
          const titleCandidates = Array.from(
            bumpEl.querySelectorAll(titleSelectors),
          )
          for (const candidate of titleCandidates) {
            const candidateText = cleanSpace(candidate.innerText || '')
            if (
              !candidateText ||
              candidateText.length < 3 ||
              candidateText.length > 120
            ) {
              continue
            }
            if (/^R\$\s*[\d.,]+$/i.test(candidateText)) continue
            if (genericBumpTitleRe.test(candidateText)) continue
            orderBumpName = candidateText
            break
          }

          if (!orderBumpName) {
            const lines = (bumpEl.innerText || '')
              .split(/\r?\n/)
              .map((l) => cleanSpace(l))
              .filter(Boolean)
            for (const line of lines) {
              const stripped = line
                .replace(/R\$\s*[\d.,]+/gi, '')
                .replace(/^(?:sim,?\s*quero[!:\s-]*|leve também[:\s-]*)/i, '')
                .trim()
              if (
                stripped.length >= 3 &&
                stripped.length <= 120 &&
                !genericBumpTitleRe.test(stripped)
              ) {
                orderBumpName = stripped
                break
              }
            }
          }

          if (orderBumpPrice || orderBumpName) break
        }

        // 3. Extract Main Product Name
        const genericHeadingRe =
          /^(?:checkout|pagamento|resumo|resumo do pedido|dados pessoais|finalizar compra|pagar agora|informações de pagamento|forma de pagamento|seus dados)$/i
        const productSelectors = [
          '[class*="product"] h1',
          '[class*="product"] h2',
          '[class*="product-name"]',
          '[class*="product_name"]',
          '[class*="offer-title"]',
          'main h1',
          'h1',
          'h2',
        ]

        let productName
        for (const selector of productSelectors) {
          const els = document.querySelectorAll(selector)
          for (const el of els) {
            if (isInsideBump(el)) continue
            const text = cleanSpace(el.innerText || '')
            if (!text || text.length < 2 || text.length > 180) continue
            if (genericHeadingRe.test(text)) continue
            if (/^R\$\s*[\d.,]+$/i.test(text)) continue
            productName = text
            break
          }
          if (productName) break
        }

        if (!productName && rawTitle) {
          const cleanedTitle = cleanSpace(rawTitle)
            .replace(
              /^(?:kiwify|hotmart|cakto|eduzz|braip|perfect\s*pay|ticto|hubla|kirvano|checkout)\s*[|\-–:]\s*/i,
              '',
            )
            .trim()
          if (cleanedTitle.length >= 2 && !genericHeadingRe.test(cleanedTitle)) {
            productName = cleanedTitle
          }
        }

        // 4. Extract Main Full Cash Price (NOT installment)
        const priceAreaSelectors = [
          '[class*="summary"]',
          '[class*="resumo"]',
          '[class*="total"]',
          '[class*="price"]',
          '[class*="valor"]',
          '[class*="header"]',
          '[class*="product"]',
          'main',
          'header',
        ]

        const priceCandidates = []
        const seenAreaText = new Set()

        const collectPricesFromElement = (el, baseWeight) => {
          if (!el || isInsideBump(el)) return
          // Build text excluding any nested order-bump elements
          const clone = el.cloneNode(true)
          if (clone.querySelectorAll) {
            clone
              .querySelectorAll(
                '[class*="bump"], [class*="orderbump"], [class*="order-bump"], [id*="bump"]',
              )
              .forEach((b) => b.remove())
          }
          const text = cleanSpace(clone.innerText || clone.textContent || '')
          if (!text || seenAreaText.has(text)) return
          seenAreaText.add(text)

          const found = extractNonInstallmentPrices(text)
          for (const item of found) {
            let score = baseWeight
            if (/à vista|a vista/.test(item.context)) score += 10
            if (/\btotal\b/.test(item.context)) score += 8
            if (/por apenas/.test(item.context)) score += 6
            if (/\bvalor\b/.test(item.context)) score += 4
            priceCandidates.push({ price: item.price, score })
          }
        }

        for (const selector of priceAreaSelectors) {
          document.querySelectorAll(selector).forEach((el) => {
            collectPricesFromElement(el, 2)
          })
        }

        if (priceCandidates.length === 0 && document.body) {
          collectPricesFromElement(document.body, 0)
        }

        let productPrice
        if (priceCandidates.length > 0) {
          priceCandidates.sort((a, b) => b.score - a.score)
          productPrice = priceCandidates[0].price
        }

        const result = {}
        if (productName) result.productName = productName
        if (productPrice) result.productPrice = productPrice
        if (orderBumpName) result.orderBumpName = orderBumpName
        if (orderBumpPrice) result.orderBumpPrice = orderBumpPrice

        return Object.keys(result).length > 0 ? result : null
      },
      { rawTitle: pageTitle, urlLooksLikeCheckout: isCheckoutUrl },
    )

    return extracted || undefined
  } catch {
    return undefined
  }
}

async function downloadWithYtDlp({
  ytdlpPath,
  ffmpegPath,
  targetUrl,
  referer,
  userAgent,
  outputPath,
}) {
  const args = [
    '--no-playlist',
    '--no-warnings',
    '-f',
    'bv*+ba/b',
    '--merge-output-format',
    'mp4',
    '-o',
    outputPath,
  ]

  if (referer) {
    args.push('--referer', referer)
  }
  if (userAgent) {
    args.push('--user-agent', userAgent)
  }
  if (ffmpegPath) {
    args.push('--ffmpeg-location', path.dirname(ffmpegPath))
  }

  args.push(targetUrl)

  await execFileAsync(ytdlpPath, args, {
    timeout: 180_000,
    maxBuffer: 10 * 1024 * 1024,
  })
}

async function downloadDirectStream({ url, referer, userAgent, outputPath }) {
  const headers = {}
  if (referer) headers.Referer = referer
  if (userAgent) headers['User-Agent'] = userAgent

  const response = await fetch(url, { headers, redirect: 'follow' })
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ao baixar stream direto`)
  }
  const arrayBuffer = await response.arrayBuffer()
  if (arrayBuffer.byteLength < 1024) {
    throw new Error('Arquivo de vídeo muito pequeno ou inválido')
  }
  await fsp.writeFile(outputPath, Buffer.from(arrayBuffer))
}

const MAX_INLINE_IMAGE_BYTES = 3 * 1024 * 1024

function rewriteCssUrls(cssText, cssBaseUrl) {
  return cssText.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (match, quote, rawRef) => {
    const trimmed = rawRef.trim()
    if (
      !trimmed ||
      trimmed.startsWith('data:') ||
      trimmed.startsWith('blob:') ||
      trimmed.startsWith('#') ||
      /^https?:\/\//i.test(trimmed)
    ) {
      return match
    }
    try {
      const absolute = new URL(trimmed, cssBaseUrl).href
      const q = quote || '"'
      return `url(${q}${absolute}${q})`
    } catch {
      return match
    }
  })
}

function guessImageMimeFromUrl(url) {
  const lower = url.toLowerCase().split('?')[0]
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.gif')) return 'image/gif'
  if (lower.endsWith('.svg')) return 'image/svg+xml'
  if (lower.endsWith('.avif')) return 'image/avif'
  if (lower.endsWith('.ico')) return 'image/x-icon'
  return 'image/png'
}

async function buildOfflineHtmlSnapshot(page, context, originalUrl) {
  await fsp.mkdir(SNAPSHOTS_DIR, { recursive: true })

  const { stylesheetUrls, runtimeCssList, imageUrls, baseHref } = await page.evaluate(() => {
    const baseEl = document.querySelector('base[href]')
    const resolvedBase = baseEl ? new URL(baseEl.getAttribute('href'), location.href).href : location.href

    const cssSet = new Set()
    document.querySelectorAll('link[rel~="stylesheet"][href]').forEach((el) => {
      const href = el.getAttribute('href')
      if (!href) return
      try {
        const abs = new URL(href, resolvedBase).href
        if (abs.startsWith('http://') || abs.startsWith('https://')) {
          cssSet.add(abs)
        }
      } catch {
        // Ignore invalid stylesheet URLs
      }
    })

    // Capture CSS-in-JS / runtime-inserted stylesheets that have empty DOM textContent
    const runtimeCss = []
    for (const sheet of Array.from(document.styleSheets)) {
      if (sheet.href) continue
      try {
        const rules = Array.from(sheet.cssRules || []).map((r) => r.cssText).join('\n')
        if (rules.trim()) runtimeCss.push(rules)
      } catch {
        // Ignore inaccessible stylesheets
      }
    }

    const imgSet = new Set()
    document.querySelectorAll('img').forEach((el) => {
      const rawCandidates = [
        el.currentSrc,
        el.getAttribute('src'),
        el.getAttribute('data-src'),
        el.getAttribute('data-lazy-src'),
      ]
      for (const rawSrc of rawCandidates) {
        if (!rawSrc || rawSrc.startsWith('data:') || rawSrc.startsWith('blob:')) continue
        try {
          const abs = new URL(rawSrc, resolvedBase).href
          if (abs.startsWith('http://') || abs.startsWith('https://')) {
            imgSet.add(abs)
          }
        } catch {
          // Ignore invalid image URLs
        }
      }
    })

    return {
      stylesheetUrls: Array.from(cssSet),
      runtimeCssList: runtimeCss,
      imageUrls: Array.from(imgSet),
      baseHref: resolvedBase,
    }
  })

  // Fetch & inline stylesheets with rewritten relative url(...) paths
  const inlinedStyles = []
  const inlinedCssUrls = new Set()
  await Promise.all(
    stylesheetUrls.map(async (cssUrl) => {
      try {
        const response = await context.request.get(cssUrl, { timeout: 10000 })
        if (!response.ok()) return
        const cssText = await response.text()
        if (!cssText) return
        inlinedStyles.push({
          href: cssUrl,
          css: rewriteCssUrls(cssText, cssUrl),
        })
        inlinedCssUrls.add(cssUrl)
      } catch {
        // Skip unreachable stylesheets
      }
    }),
  )

  // Fetch & inline images (< 3MB) as data: URIs
  const imageDataMap = {}
  await Promise.all(
    imageUrls.map(async (imgUrl) => {
      try {
        const response = await context.request.get(imgUrl, { timeout: 10000 })
        if (!response.ok()) return
        const body = await response.body()
        if (!body || body.length === 0 || body.length > MAX_INLINE_IMAGE_BYTES) return
        const contentTypeHeader = response.headers()['content-type'] || ''
        const mime = contentTypeHeader.split(';')[0].trim() || guessImageMimeFromUrl(imgUrl)
        if (!mime.startsWith('image/')) return
        imageDataMap[imgUrl] = `data:${mime};base64,${body.toString('base64')}`
      } catch {
        // Skip unreachable images
      }
    }),
  )

  const effectiveBaseHref = validateHttpUrl(baseHref) || originalUrl

  const html = await page.evaluate(
    ({ inlinedStylesList, inlinedHrefList, runtimeSheets, imgMap, baseUrl }) => {
      const inlinedSet = new Set(inlinedHrefList)
      const clone = document.documentElement.cloneNode(true)

      // Strip scripts so React/tracking/anti-copy scripts don't crash or redirect offline
      clone.querySelectorAll('script, noscript').forEach((el) => el.remove())

      // Replace <img> sources (checking currentSrc, src, data-src) with inlined data: URIs
      const liveImgs = Array.from(document.querySelectorAll('img'))
      const clonedImgs = Array.from(clone.querySelectorAll('img'))
      clonedImgs.forEach((img, idx) => {
        const liveImg = liveImgs[idx]
        const candidates = [
          liveImg?.currentSrc,
          img.getAttribute('src'),
          img.getAttribute('data-src'),
          img.getAttribute('data-lazy-src'),
        ]
        for (const rawSrc of candidates) {
          if (!rawSrc || rawSrc.startsWith('data:') || rawSrc.startsWith('blob:')) continue
          try {
            const abs = new URL(rawSrc, baseUrl).href
            const dataUri = imgMap[abs]
            if (dataUri) {
              img.setAttribute('src', dataUri)
              img.removeAttribute('srcset')
              img.removeAttribute('loading')
              break
            }
          } catch {
            // Ignore invalid URL
          }
        }
      })

      // Ensure <head> exists
      let head = clone.querySelector('head')
      if (!head) {
        head = document.createElement('head')
        clone.insertBefore(head, clone.firstChild)
      }

      // Inject <base href="...">
      clone.querySelectorAll('base').forEach((el) => el.remove())
      const baseEl = document.createElement('base')
      baseEl.setAttribute('href', baseUrl)
      head.insertBefore(baseEl, head.firstChild)

      // Remove external <link rel="stylesheet"> that were inlined and append <style data-offline-css>
      clone.querySelectorAll('link[rel~="stylesheet"][href]').forEach((linkEl) => {
        const href = linkEl.getAttribute('href')
        if (!href) return
        try {
          const abs = new URL(href, baseUrl).href
          if (inlinedSet.has(abs)) {
            linkEl.remove()
          }
        } catch {
          // Ignore
        }
      })

      for (const entry of inlinedStylesList) {
        const styleEl = document.createElement('style')
        styleEl.setAttribute('data-offline-css', entry.href)
        styleEl.textContent = entry.css
        head.appendChild(styleEl)
      }

      // Inject runtime/CSS-in-JS stylesheets
      if (runtimeSheets.length > 0) {
        const runtimeEl = document.createElement('style')
        runtimeEl.setAttribute('data-runtime-css', 'true')
        runtimeEl.textContent = runtimeSheets.join('\n')
        head.appendChild(runtimeEl)
      }

      // Reveal scroll-animated elements that rely on JS observers
      const revealStyle = document.createElement('style')
      revealStyle.setAttribute('data-offline-reveal', 'true')
      revealStyle.textContent =
        '[data-aos], .elementor-invisible, .wow { opacity: 1 !important; transform: none !important; visibility: visible !important; }'
      head.appendChild(revealStyle)

      return `<!DOCTYPE html>\n${clone.outerHTML}`
    },
    {
      inlinedStylesList: inlinedStyles,
      inlinedHrefList: Array.from(inlinedCssUrls),
      runtimeSheets: runtimeCssList.map((css) => rewriteCssUrls(css, effectiveBaseHref)),
      imgMap: imageDataMap,
      baseUrl: effectiveBaseHref,
    },
  )

  const snapshotId = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`
  const fileName = `${snapshotId}.html`
  const outputPath = path.join(SNAPSHOTS_DIR, fileName)
  await fsp.writeFile(outputPath, html, 'utf-8')

  const r2Url = await uploadToR2IfConfigured(
    outputPath,
    `snapshots/${fileName}`,
    'text/html; charset=utf-8',
  )
  return r2Url || `/api/capture/snapshot/${fileName}`
}

async function handleCapturePage(req, res) {
  let body
  try {
    body = await readJsonBody(req)
  } catch (err) {
    sendJson(res, 400, { ok: false, error: err.message || 'Corpo inválido' })
    return
  }

  const targetUrl = validateHttpUrl(body.url)
  if (!targetUrl) {
    sendJson(res, 400, {
      ok: false,
      error: 'URL inválida. Informe uma URL http:// ou https:// válida.',
    })
    return
  }

  const downloadVsl = Boolean(body.downloadVsl)
  const candidatesMap = new Map()

  const addCandidate = (url, meta = {}) => {
    const valid = validateHttpUrl(url)
    if (!valid) return
    if (isBlockedAnalyticsUrl(valid)) return
    if (STATIC_ASSET_EXT_RE.test(valid) && !VIDEO_EXT_RE.test(valid)) return

    const existing = candidatesMap.get(valid)
    const entry = {
      url: valid,
      referer: meta.referer || existing?.referer || targetUrl,
      userAgent: meta.userAgent || existing?.userAgent || DESKTOP_USER_AGENT,
      source: meta.source || existing?.source || 'network',
      contentType: meta.contentType || existing?.contentType || '',
    }
    candidatesMap.set(valid, entry)
  }

  let browser
  let title = ''
  let metaDescription = ''
  let screenshotDataUrl = ''
  let mobileScreenshotDataUrl
  let snapshotUrl
  let checkoutUrl
  let checkoutOffer

  try {
    browser = await chromium.launch({
      headless: true,
      args: CHROMIUM_LAUNCH_ARGS,
    })
    const context = await browser.newContext({
      userAgent: DESKTOP_USER_AGENT,
      viewport: { width: 1366, height: 900 },
    })
    const page = await context.newPage()

    page.on('request', (request) => {
      const reqUrl = request.url()
      const headers = request.headers()
      if (VIDEO_EXT_RE.test(reqUrl) || isKnownPlayerUrl(reqUrl)) {
        addCandidate(reqUrl, {
          referer: headers.referer || targetUrl,
          userAgent: headers['user-agent'] || DESKTOP_USER_AGENT,
          source: 'request',
        })
      }
    })

    page.on('response', (response) => {
      const resUrl = response.url()
      const headers = response.headers()
      const contentType = (headers['content-type'] || '').toLowerCase()
      const isMediaContentType =
        contentType.includes('mpegurl') ||
        contentType.includes('video/') ||
        contentType.includes('application/x-mpegurl')

      if (VIDEO_EXT_RE.test(resUrl) || isMediaContentType || isKnownPlayerUrl(resUrl)) {
        const reqHeaders = response.request().headers()
        addCandidate(resUrl, {
          referer: reqHeaders.referer || targetUrl,
          userAgent: reqHeaders['user-agent'] || DESKTOP_USER_AGENT,
          source: 'response',
          contentType,
        })
      }
    })

    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await page.waitForTimeout(1500)

    await tryTriggerPlay(page)
    await autoScrollPage(page)
    await page.waitForTimeout(450)
    await tryNudgeVideoPitch(page)
    checkoutUrl = await detectCheckoutUrlFromDom(page, page.url() || targetUrl)

    const pageMeta = await page.evaluate(() => {
      const descEl =
        document.querySelector('meta[name="description"]') ||
        document.querySelector('meta[property="og:description"]')
      return {
        title: (document.title || '').trim(),
        metaDescription: (descEl?.getAttribute('content') || '').trim(),
      }
    })
    title = pageMeta.title
    metaDescription = pageMeta.metaDescription
    checkoutOffer = await extractCheckoutOfferFromDom(
      page,
      title,
      page.url() || targetUrl,
      targetUrl,
    )

    // Inspect DOM + iframes for video/source/player URLs
    for (const frame of page.frames()) {
      try {
        const frameUrl = frame.url()
        if (isKnownPlayerUrl(frameUrl) || VIDEO_EXT_RE.test(frameUrl)) {
          addCandidate(frameUrl, { referer: targetUrl, source: 'iframe' })
        }

        const domMedia = await frame.evaluate(() => {
          const urls = []
          document.querySelectorAll('video, video source').forEach((el) => {
            const src = el.getAttribute('src') || el.currentSrc
            if (src && !src.startsWith('blob:')) {
              urls.push({ url: new URL(src, location.href).href, source: 'dom-video' })
            }
          })
          document.querySelectorAll('iframe').forEach((el) => {
            const src = el.getAttribute('src')
            if (src) {
              try {
                urls.push({ url: new URL(src, location.href).href, source: 'iframe' })
              } catch {
                // ignore
              }
            }
          })
          return urls
        })

        for (const item of domMedia) {
          if (
            item.source === 'dom-video' ||
            isKnownPlayerUrl(item.url) ||
            VIDEO_EXT_RE.test(item.url)
          ) {
            addCandidate(item.url, { referer: frameUrl || targetUrl, source: item.source })
          }
        }
      } catch {
        // Cross-origin or detached frame
      }
    }

    const screenshotBuffer = await page.screenshot({
      fullPage: true,
      type: 'jpeg',
      quality: 82,
    })
    screenshotDataUrl = `data:image/jpeg;base64,${screenshotBuffer.toString('base64')}`

    try {
      snapshotUrl = await buildOfflineHtmlSnapshot(page, context, targetUrl)
    } catch {
      snapshotUrl = undefined
    }

    // Also capture Mobile (390x844) full-page screenshot for paid traffic analysis
    try {
      const mobileContext = await browser.newContext({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        locale: 'pt-BR',
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
        ignoreHTTPSErrors: true,
      })
      const mobilePage = await mobileContext.newPage()
      await mobilePage.goto(targetUrl, {
        waitUntil: 'domcontentloaded',
        timeout: 25_000,
      })
      await mobilePage.waitForTimeout(1200)
      await autoScroll(mobilePage)
      await mobilePage.evaluate(() => window.scrollTo(0, 0))
      await mobilePage.waitForTimeout(400)
      const mobileBuffer = await mobilePage.screenshot({
        fullPage: true,
        type: 'jpeg',
        quality: 82,
      })
      mobileScreenshotDataUrl = `data:image/jpeg;base64,${mobileBuffer.toString('base64')}`
      await mobileContext.close().catch(() => {})
    } catch {
      mobileScreenshotDataUrl = undefined
    }
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: `Falha ao capturar página: ${err instanceof Error ? err.message : String(err)}`,
    })
    return
  } finally {
    if (browser) {
      await browser.close().catch(() => {})
    }
  }

  // Rank detected candidates
  const rankedCandidates = Array.from(candidatesMap.values()).sort(
    (a, b) => scoreCandidate(b) - scoreCandidate(a),
  )

  const streamCandidates = rankedCandidates.filter(
    (c) => VIDEO_EXT_RE.test(c.url) || c.source === 'dom-video',
  )
  const topCandidate = streamCandidates[0] || rankedCandidates[0] || null

  let vsl = { status: 'none', message: 'Nenhuma VSL/vídeo detectado na página.' }

  if (topCandidate || isDirectExtractorPageUrl(targetUrl)) {
    const detectedUrl = topCandidate?.url || targetUrl

    if (!downloadVsl) {
      vsl = {
        status: 'detected',
        streamUrl: detectedUrl,
      }
    } else {
      await fsp.mkdir(DOWNLOADS_DIR, { recursive: true })
      const fileId = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`
      const fileName = `${fileId}.mp4`
      const outputPath = path.join(DOWNLOADS_DIR, fileName)

      const [ytdlpPath, ffmpegPath] = await Promise.all([
        resolveBinary('yt-dlp'),
        resolveBinary('ffmpeg'),
      ])

      let downloaded = false
      let lastError = ''

      if (ytdlpPath) {
        const attempts = []
        if (topCandidate) {
          attempts.push({
            url: topCandidate.url,
            referer: topCandidate.referer,
            userAgent: topCandidate.userAgent,
          })
        }
        if (!topCandidate || topCandidate.url !== targetUrl) {
          attempts.push({
            url: targetUrl,
            referer: targetUrl,
            userAgent: DESKTOP_USER_AGENT,
          })
        }

        for (const attempt of attempts) {
          try {
            await downloadWithYtDlp({
              ytdlpPath,
              ffmpegPath,
              targetUrl: attempt.url,
              referer: attempt.referer,
              userAgent: attempt.userAgent,
              outputPath,
            })
            const stat = await fsp.stat(outputPath).catch(() => null)
            if (stat && stat.size > 1024) {
              downloaded = true
              break
            }
          } catch (err) {
            lastError = err instanceof Error ? err.message : String(err)
          }
        }
      }

      // Fallback: direct Node fetch for .mp4 / .webm / .mov
      if (!downloaded && topCandidate && DIRECT_VIDEO_EXT_RE.test(topCandidate.url)) {
        try {
          await downloadDirectStream({
            url: topCandidate.url,
            referer: topCandidate.referer,
            userAgent: topCandidate.userAgent,
            outputPath,
          })
          downloaded = true
        } catch (err) {
          lastError = err instanceof Error ? err.message : String(err)
        }
      }

      if (downloaded) {
        const r2Url = await uploadToR2IfConfigured(outputPath, `vsls/${fileName}`, 'video/mp4')
        vsl = {
          status: 'downloaded',
          streamUrl: detectedUrl,
          downloadUrl: r2Url || `/api/capture/file/${fileName}`,
          fileName,
          message: 'VSL baixada com sucesso.',
        }
      } else {
        await fsp.unlink(outputPath).catch(() => {})
        vsl = {
          status: topCandidate ? 'detected' : 'error',
          streamUrl: detectedUrl,
          message: ytdlpPath
            ? `Stream detectado, mas não foi possível baixar (${lastError || 'protegido/DRM'}).`
            : 'Stream detectado, mas yt-dlp não foi encontrado para baixar.',
        }
      }
    }
  }

  sendJson(res, 200, {
    ok: true,
    url: targetUrl,
    title,
    metaDescription,
    screenshotDataUrl,
    screenshotMobileDataUrl: mobileScreenshotDataUrl,
    snapshotUrl,
    checkoutUrl,
    checkoutOffer,
    vsl,
  })
}

async function serveMp4File(req, res, rawName, baseDir, isDownload = false) {
  const safeName = path.basename(decodeURIComponent(rawName))
  if (!safeName || !/^[a-zA-Z0-9._-]+$/.test(safeName)) {
    sendJson(res, 400, { ok: false, error: 'Nome de arquivo inválido' })
    return
  }

  const filePath = path.join(baseDir, safeName)
  if (!filePath.startsWith(baseDir)) {
    sendJson(res, 403, { ok: false, error: 'Acesso negado' })
    return
  }

  let stat
  try {
    stat = await fsp.stat(filePath)
  } catch {
    sendJson(res, 404, { ok: false, error: 'Arquivo não encontrado' })
    return
  }

  const fileSize = stat.size
  const rangeHeader = req.headers.range

  const ext = path.extname(safeName).toLowerCase()
  const mimeMap = {
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
  }
  const contentType = mimeMap[ext] || 'application/octet-stream'

  const baseHeaders = {
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Range',
  }

  if (isDownload) {
    baseHeaders['Content-Disposition'] = `attachment; filename="${safeName}"`
  }

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim())
    if (!match) {
      res.writeHead(416, { ...baseHeaders, 'Content-Range': `bytes */${fileSize}` })
      res.end()
      return
    }

    const start = match[1] ? Number(match[1]) : 0
    const end = match[2] ? Math.min(Number(match[2]), fileSize - 1) : fileSize - 1

    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize) {
      res.writeHead(416, { ...baseHeaders, 'Content-Range': `bytes */${fileSize}` })
      res.end()
      return
    }

    res.writeHead(206, {
      ...baseHeaders,
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Content-Length': end - start + 1,
    })
    fs.createReadStream(filePath, { start, end }).pipe(res)
    return
  }

  res.writeHead(200, {
    ...baseHeaders,
    'Content-Length': fileSize,
  })
  fs.createReadStream(filePath).pipe(res)
}

async function handleServeFile(req, res, rawName) {
  await serveMp4File(req, res, rawName, DOWNLOADS_DIR, false)
}

async function handleServeAdFile(req, res, rawName, isDownload) {
  await serveMp4File(req, res, rawName, ADS_DIR, isDownload)
}

const AD_LIBRARY_MONTHS = {
  jan: 0,
  janeiro: 0,
  january: 0,
  fev: 1,
  fevereiro: 1,
  feb: 1,
  february: 1,
  mar: 2,
  marco: 2,
  março: 2,
  march: 2,
  abr: 3,
  abril: 3,
  apr: 3,
  april: 3,
  mai: 4,
  maio: 4,
  may: 4,
  jun: 5,
  junho: 5,
  june: 5,
  jul: 6,
  julho: 6,
  july: 6,
  ago: 7,
  agosto: 7,
  aug: 7,
  august: 7,
  set: 8,
  setembro: 8,
  sep: 8,
  sept: 8,
  september: 8,
  out: 9,
  outubro: 9,
  oct: 9,
  october: 9,
  nov: 10,
  novembro: 10,
  november: 10,
  dez: 11,
  dezembro: 11,
  dec: 11,
  december: 11,
}

function isAdLibraryUrl(rawUrl) {
  const valid = validateHttpUrl(rawUrl)
  if (!valid) return null
  try {
    const parsed = new URL(valid)
    const host = parsed.hostname.toLowerCase()
    const pathname = parsed.pathname.toLowerCase()
    if (
      (host === 'facebook.com' ||
        host.endsWith('.facebook.com') ||
        host === 'meta.com' ||
        host.endsWith('.meta.com')) &&
      pathname.includes('/ads/library')
    ) {
      return parsed.href
    }
  } catch {
    return null
  }
  return null
}

function parseStartedAtDaysOnline(startedAtText) {
  if (!startedAtText || typeof startedAtText !== 'string') return 0
  const cleaned = startedAtText
    .toLowerCase()
    .replace(/veiculação iniciada em/i, '')
    .replace(/started running on/i, '')
    .replace(/[,·•]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  let parsedDate = null

  // Pattern 1: "12 de out de 2025" or "12 oct 2025"
  const dmyWord = cleaned.match(
    /(\d{1,2})\s+(?:de\s+)?([a-zç]+)\.?\s+(?:de\s+)?(\d{4})/i,
  )
  if (dmyWord) {
    const day = Number(dmyWord[1])
    const monthIdx = AD_LIBRARY_MONTHS[dmyWord[2].toLowerCase()]
    const year = Number(dmyWord[3])
    if (monthIdx !== undefined && day >= 1 && day <= 31 && year >= 2000) {
      parsedDate = new Date(year, monthIdx, day)
    }
  }

  // Pattern 2: "oct 12 2025"
  if (!parsedDate) {
    const mdyWord = cleaned.match(/([a-zç]+)\.?\s+(\d{1,2})\s+(\d{4})/i)
    if (mdyWord) {
      const monthIdx = AD_LIBRARY_MONTHS[mdyWord[1].toLowerCase()]
      const day = Number(mdyWord[2])
      const year = Number(mdyWord[3])
      if (monthIdx !== undefined && day >= 1 && day <= 31 && year >= 2000) {
        parsedDate = new Date(year, monthIdx, day)
      }
    }
  }

  // Pattern 3: "12/10/2025" or "2025-10-12"
  if (!parsedDate) {
    const dmyNum = cleaned.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/)
    if (dmyNum) {
      parsedDate = new Date(Number(dmyNum[3]), Number(dmyNum[2]) - 1, Number(dmyNum[1]))
    } else {
      const isoNum = cleaned.match(/(\d{4})-(\d{1,2})-(\d{1,2})/)
      if (isoNum) {
        parsedDate = new Date(Number(isoNum[1]), Number(isoNum[2]) - 1, Number(isoNum[3]))
      }
    }
  }

  if (!parsedDate || Number.isNaN(parsedDate.getTime())) return 0
  const diffMs = Date.now() - parsedDate.getTime()
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)))
}

function normalizeAdText(text) {
  if (!text || typeof text !== 'string') return ''
  return text.toLowerCase().replace(/\s+/g, ' ').trim()
}

function normalizeVideoKey(videoUrl) {
  if (!videoUrl) return ''
  try {
    const parsed = new URL(videoUrl)
    return `${parsed.hostname}${parsed.pathname}`
  } catch {
    return videoUrl.split('?')[0]
  }
}

const TRACKING_QUERY_PARAMS = new Set([
  'fbclid',
  'gclid',
  'ref',
  'src',
  'sck',
  'xcod',
  'mc_cid',
  'mc_eid',
  'igshid',
])

function normalizeFunnelUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return ''
  try {
    const parsed = new URL(rawUrl.trim())
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return ''
    for (const key of Array.from(parsed.searchParams.keys())) {
      const lowerKey = key.toLowerCase()
      if (lowerKey.startsWith('utm_') || TRACKING_QUERY_PARAMS.has(lowerKey)) {
        parsed.searchParams.delete(key)
      }
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '')
    const searchStr = parsed.searchParams.toString()
    return `${parsed.origin}${cleanPath}${searchStr ? `?${searchStr}` : ''}`
  } catch {
    return ''
  }
}

function slugifyText(text, maxLen = 28) {
  if (!text) return ''
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen)
}

function extractFilenameFromHeadersOrUrl(contentDisposition, videoUrl) {
  if (contentDisposition) {
    const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(contentDisposition)
    if (utf8Match?.[1]) {
      return decodeURIComponent(utf8Match[1]).replace(/["']/g, '').trim()
    }
    const basicMatch = /filename="?([^";]+)"?/i.exec(contentDisposition)
    if (basicMatch?.[1]) {
      return basicMatch[1].trim()
    }
  }
  try {
    const parsed = new URL(videoUrl)
    const base = path.basename(parsed.pathname)
    if (base && base.includes('.')) return base
  } catch {
    // Ignore URL parse error
  }
  return ''
}

function buildAdCreativeFileName({
  rank,
  duplicateCount,
  daysOnline,
  originalFileName,
  advertiserName,
  pageName,
  libraryId,
  ext = 'mp4',
}) {
  const rawBase = originalFileName
    ? originalFileName.replace(/\.[a-z0-9]+$/i, '')
    : ''
  const isGeneric =
    !rawBase ||
    /^(video|media|stream|playback|ad|t\d+|[\d_]+)$/i.test(rawBase) ||
    rawBase.length < 4

  const slugSource = isGeneric ? pageName || advertiserName || 'criativo' : rawBase
  const safeSlug = slugifyText(slugSource, 28) || 'criativo'
  const safeLibId = (libraryId || 'ad').replace(/[^a-zA-Z0-9_-]/g, '')
  const safeExt = ext.replace(/^\./, '').toLowerCase() || 'mp4'

  return `TOP${rank}_${duplicateCount}x_${daysOnline}d_${safeSlug}_${safeLibId}.${safeExt}`
}

async function downloadAdVideoToDisk({
  videoUrl,
  referer,
  rank,
  duplicateCount,
  daysOnline,
  advertiserName,
  pageName,
  libraryId,
  ytdlpPath,
  ffmpegPath,
}) {
  await fsp.mkdir(ADS_DIR, { recursive: true })

  let detectedOriginalName = ''
  let downloadedBuffer = null

  try {
    const response = await fetch(videoUrl, {
      headers: {
        'User-Agent': DESKTOP_USER_AGENT,
        Referer: referer || 'https://www.facebook.com/',
      },
      redirect: 'follow',
    })
    if (response.ok) {
      detectedOriginalName = extractFilenameFromHeadersOrUrl(
        response.headers.get('content-disposition'),
        response.url || videoUrl,
      )
      const ab = await response.arrayBuffer()
      if (ab.byteLength >= 1024) {
        downloadedBuffer = Buffer.from(ab)
      }
    }
  } catch {
    // Fallback to yt-dlp below
  }

  if (!detectedOriginalName) {
    detectedOriginalName = extractFilenameFromHeadersOrUrl(null, videoUrl)
  }

  const fileName = buildAdCreativeFileName({
    rank,
    duplicateCount,
    daysOnline,
    originalFileName: detectedOriginalName,
    advertiserName,
    pageName,
    libraryId,
    ext: 'mp4',
  })
  const outputPath = path.join(ADS_DIR, fileName)

  if (downloadedBuffer) {
    await fsp.writeFile(outputPath, downloadedBuffer)
    return {
      fileName,
      originalFileName: detectedOriginalName || fileName,
      outputPath,
    }
  }

  if (ytdlpPath) {
    await downloadWithYtDlp({
      ytdlpPath,
      ffmpegPath,
      targetUrl: videoUrl,
      referer: referer || 'https://www.facebook.com/',
      userAgent: DESKTOP_USER_AGENT,
      outputPath,
    })
    const stat = await fsp.stat(outputPath)
    if (stat.size >= 1024) {
      return {
        fileName,
        originalFileName: detectedOriginalName || fileName,
        outputPath,
      }
    }
  }

  throw new Error('Falha ao baixar vídeo do criativo')
}

async function downloadAdImageToDisk({
  imageUrl,
  referer,
  rank,
  duplicateCount,
  daysOnline,
  advertiserName,
  pageName,
  libraryId,
}) {
  await fsp.mkdir(ADS_DIR, { recursive: true })

  const response = await fetch(imageUrl, {
    headers: {
      'User-Agent': DESKTOP_USER_AGENT,
      Referer: referer || 'https://www.facebook.com/',
    },
    redirect: 'follow',
  })

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ao baixar imagem do criativo`)
  }

  const ab = await response.arrayBuffer()
  if (ab.byteLength < 512) {
    throw new Error('Imagem do criativo muito pequena ou vazia')
  }

  const rawContentType = (response.headers.get('content-type') || '').toLowerCase()
  let ext = 'jpg'
  let contentType = 'image/jpeg'
  if (rawContentType.includes('png')) {
    ext = 'png'
    contentType = 'image/png'
  } else if (rawContentType.includes('webp')) {
    ext = 'webp'
    contentType = 'image/webp'
  } else if (rawContentType.includes('gif')) {
    ext = 'gif'
    contentType = 'image/gif'
  }

  const detectedOriginalName = extractFilenameFromHeadersOrUrl(
    response.headers.get('content-disposition'),
    response.url || imageUrl,
  )

  const fileName = buildAdCreativeFileName({
    rank,
    duplicateCount,
    daysOnline,
    originalFileName: detectedOriginalName,
    advertiserName,
    pageName,
    libraryId,
    ext,
  })
  const outputPath = path.join(ADS_DIR, fileName)
  await fsp.writeFile(outputPath, Buffer.from(ab))

  return {
    fileName,
    originalFileName: detectedOriginalName || fileName,
    outputPath,
    contentType,
  }
}

async function handleCaptureAdLibrary(req, res) {
  let body
  try {
    body = await readJsonBody(req)
  } catch (err) {
    sendJson(res, 400, { ok: false, error: err.message })
    return
  }

  const targetUrl = isAdLibraryUrl(body.url)
  if (!targetUrl) {
    sendJson(res, 400, {
      ok: false,
      error: 'URL inválida. Informe uma URL da Biblioteca de Anúncios (facebook.com/ads/library ou meta.com/ads/library).',
    })
    return
  }

  const rawScrolls = Number(body.maxScrolls)
  const maxScrolls = Number.isFinite(rawScrolls)
    ? Math.max(1, Math.min(60, Math.floor(rawScrolls)))
    : 40

  const [ytdlpPath, ffmpegPath] = await Promise.all([
    resolveBinary('yt-dlp'),
    resolveBinary('ffmpeg'),
  ])

  const networkVideos = new Map()
  let browser
  try {
    browser = await chromium.launch({
      headless: true,
      args: CHROMIUM_LAUNCH_ARGS,
    })

    const context = await browser.newContext({
      viewport: { width: 1366, height: 900 },
      locale: 'pt-BR',
      userAgent: DESKTOP_USER_AGENT,
      ignoreHTTPSErrors: true,
    })

    const page = await context.newPage()

    page.on('response', (response) => {
      try {
        const resUrl = response.url()
        const lower = resUrl.toLowerCase()
        const headers = response.headers()
        const contentType = (headers['content-type'] || '').toLowerCase()
        const isVideoMime = contentType.includes('video/') || contentType.includes('mp4')
        const isMp4Url =
          lower.includes('.mp4') ||
          ((lower.includes('fbcdn.net') || lower.includes('scontent')) && isVideoMime)

        if (isMp4Url || isVideoMime) {
          const contentLength = Number(headers['content-length'] || 0)
          const existing = networkVideos.get(resUrl)
          if (!existing || contentLength > existing.contentLength) {
            networkVideos.set(resUrl, {
              url: resUrl,
              contentLength,
              contentType,
            })
          }
        }
      } catch {
        // Ignore response inspection errors
      }
    })

    await page.goto(targetUrl, {
      waitUntil: 'domcontentloaded',
      timeout: 45_000,
    })
    await page.waitForTimeout(3000)

    let stagnantScrolls = 0
    let prevHeight = 0
    let prevAdCount = 0

    for (let i = 0; i < maxScrolls; i += 1) {
      await page.evaluate(() => {
        window.scrollBy(0, Math.max(window.innerHeight * 1.6, 1200))
      })
      await page.waitForTimeout(1300)

      const metrics = await page.evaluate(() => {
        const text = document.body?.innerText || ''
        const idMatches = text.match(/(?:Identificação da biblioteca|Library ID)\s*:/gi)
        return {
          height: document.body?.scrollHeight || 0,
          adCount: (idMatches ? idMatches.length : 0) + document.querySelectorAll('video').length,
        }
      })

      if (metrics.height <= prevHeight && metrics.adCount <= prevAdCount) {
        stagnantScrolls += 1
        if (stagnantScrolls >= 2) break
      } else {
        stagnantScrolls = 0
        prevHeight = metrics.height
        prevAdCount = metrics.adCount
      }
    }

    const extracted = await page.evaluate(() => {
      const ID_RE = /(?:Identificação da biblioteca|Library ID)\s*:\s*(\d+)/i
      const STARTED_RE =
        /((?:Veiculação iniciada em|Started running on)\s+[^\n\r]+)/i
      const DUP_RE =
        /(\d+)\s+(?:anúncios?\s+usam\s+este\s+criativo|ads?\s+use\s+this\s+creative)/i

      const pageTitle = document.title || ''
      const h1Text =
        document.querySelector('h1')?.textContent?.trim() ||
        document.querySelector('[role="heading"]')?.textContent?.trim() ||
        ''

      const allElements = Array.from(document.querySelectorAll('div, span, p'))
      const idContainers = []
      const seenCards = new Set()

      for (const el of allElements) {
        if (el.children.length > 3) continue
        const text = el.textContent || ''
        if (!ID_RE.test(text)) continue

        // Walk up to find the card root: highest ancestor containing exactly 1 Library ID
        let current = el
        let cardRoot = el
        for (let depth = 0; depth < 14 && current.parentElement; depth += 1) {
          const parent = current.parentElement
          const parentText = parent.textContent || ''
          const matches = parentText.match(
            /(?:Identificação da biblioteca|Library ID)\s*:\s*\d+/gi,
          )
          if (matches && matches.length === 1) {
            cardRoot = parent
            current = parent
          } else {
            break
          }
        }

        if (!seenCards.has(cardRoot)) {
          seenCards.add(cardRoot)
          idContainers.push(cardRoot)
        }
      }

      const ads = idContainers.map((card) => {
        const rawText = card.innerText || card.textContent || ''
        const idMatch = ID_RE.exec(rawText)
        const libraryId = idMatch?.[1] || ''

        const startedMatch = STARTED_RE.exec(rawText)
        const startedAtText = startedMatch?.[1]?.trim() || ''

        const dupMatch = DUP_RE.exec(rawText)
        const metaDuplicateCount = dupMatch?.[1] ? Number(dupMatch[1]) : 1

        // Extract video URLs inside card
        const videoEls = Array.from(card.querySelectorAll('video'))
        const videoCandidates = []
        for (const video of videoEls) {
          if (video.src && !video.src.startsWith('blob:')) {
            videoCandidates.push(video.src)
          }
          if (video.currentSrc && !video.currentSrc.startsWith('blob:')) {
            videoCandidates.push(video.currentSrc)
          }
          const sources = Array.from(video.querySelectorAll('source'))
          for (const srcEl of sources) {
            if (srcEl.src && !srcEl.src.startsWith('blob:')) {
              videoCandidates.push(srcEl.src)
            }
          }
        }

        // Prefer HD / mp4 URL if multiple
        const sortedVideos = [...new Set(videoCandidates)].sort((a, b) => {
          const aScore = (a.includes('.mp4') ? 2 : 0) + (a.includes('hd') ? 1 : 0)
          const bScore = (b.includes('.mp4') ? 2 : 0) + (b.includes('hd') ? 1 : 0)
          return bScore - aScore
        })
        const videoUrl = sortedVideos[0] || ''

        // Page / advertiser name & external CTA URL
        const unwrapFacebookRedirect = (rawHref) => {
          try {
            const parsed = new URL(rawHref)
            const host = parsed.hostname.toLowerCase()
            if (
              (host === 'l.facebook.com' ||
                host === 'lm.facebook.com' ||
                host.endsWith('.facebook.com')) &&
              parsed.pathname === '/l.php'
            ) {
              const u = parsed.searchParams.get('u')
              if (u && /^https?:\/\//i.test(u)) return u
            }
          } catch {
            // ignore malformed URL
          }
          return rawHref
        }

        const isInternalMetaHost = (rawHref) => {
          try {
            const host = new URL(rawHref).hostname.toLowerCase()
            const blockedHosts = [
              'facebook.com',
              'meta.com',
              'metastatus.com',
              'fb.com',
              'fb.me',
              'fbcdn.net',
              'fbsbx.com',
              'instagram.com',
              'instagr.am',
              'threads.net',
              'messenger.com',
              'whatsapp.com',
              'oculus.com',
              'workplace.com',
              'oversightboard.com',
              'about.fb.com',
              'transparency.fb.com',
            ]
            return blockedHosts.some(
              (b) => host === b || host.endsWith(`.${b}`),
            )
          } catch {
            return true
          }
        }

        const links = Array.from(card.querySelectorAll('a[href]'))
        let pageName = ''
        let ctaUrl = ''
        for (const link of links) {
          const href = link.href || ''
          const label = (link.textContent || '').trim()
          if (
            !pageName &&
            label &&
            label.length >= 2 &&
            label.length <= 80 &&
            !/(ver detalhes|see ad details|saiba mais|learn more|patrocinado|sponsored)/i.test(
              label,
            ) &&
            (href.includes('facebook.com/') || href.includes('instagram.com/')) &&
            !href.includes('/ads/library')
          ) {
            pageName = label
          }
          if (!ctaUrl && href.startsWith('http')) {
            const candidateUrl = unwrapFacebookRedirect(href)
            if (!isInternalMetaHost(candidateUrl)) {
              ctaUrl = candidateUrl
            }
          }
        }

        // Extract static/carousel creative image if there is no <video>
        let imageUrl = ''
        if (!videoUrl) {
          const imgEls = Array.from(card.querySelectorAll('img'))
          const imgCandidates = []
          for (const img of imgEls) {
            const src = img.currentSrc || img.src || ''
            if (!src || !src.startsWith('http')) continue
            if (src.includes('rsrc.php') || src.includes('/emoji.php')) continue
            const rect = img.getBoundingClientRect()
            const w = Math.max(img.naturalWidth || 0, rect.width || 0)
            const h = Math.max(img.naturalHeight || 0, rect.height || 0)
            if (w < 120 || h < 120) continue
            const area = w * h
            const isFbCdn = src.includes('scontent') || src.includes('fbcdn')
            imgCandidates.push({ src, area, isFbCdn })
          }
          imgCandidates.sort((a, b) => {
            if (a.isFbCdn !== b.isFbCdn) return b.isFbCdn ? 1 : -1
            return b.area - a.area
          })
          imageUrl = imgCandidates[0]?.src || ''
        }

        // Extract primary ad copy
        const lines = rawText
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .filter(
            (l) =>
              !ID_RE.test(l) &&
              !STARTED_RE.test(l) &&
              !DUP_RE.test(l) &&
              !/^(ativo|inativo|active|inactive|patrocinado|sponsored|ver detalhes do anúncio|see ad details|plataformas|platforms|sobre o anunciante|eu|br)$/i.test(
                l,
              ) &&
              l !== pageName,
          )

        const adText = lines.join('\n').slice(0, 1200)

        return {
          libraryId,
          startedAtText,
          metaDuplicateCount,
          adText,
          pageName,
          ctaUrl,
          videoUrl,
          imageUrl,
        }
      })

      return {
        pageTitle,
        h1Text,
        ads,
      }
    })

    const rawTitle = extracted.h1Text || extracted.pageTitle || ''
    const cleanedAdvertiser = rawTitle
      .replace(/\s*[|\-–]\s*(biblioteca de anúncios|ad library|meta ad library).*$/i, '')
      .trim()

    const advertiserName =
      cleanedAdvertiser ||
      extracted.ads.find((a) => a.pageName)?.pageName ||
      'Biblioteca de Anúncios'

    const mediaAds = extracted.ads
      .filter((ad) => Boolean(ad.videoUrl || ad.imageUrl))
      .map((ad) => {
        const mediaType = ad.videoUrl ? 'video' : 'image'
        const sourceMediaUrl = ad.videoUrl || ad.imageUrl
        return {
          ...ad,
          mediaType,
          sourceMediaUrl,
          daysOnline: parseStartedAtDaysOnline(ad.startedAtText),
          normalizedText: normalizeAdText(ad.adText),
          mediaKey: normalizeVideoKey(sourceMediaUrl),
        }
      })

    // Group by mediaKey or identical normalized adText (>= 25 chars)
    const groups = []
    for (const ad of mediaAds) {
      let targetGroup = groups.find(
        (g) =>
          g.mediaType === ad.mediaType &&
          ((ad.mediaKey && g.mediaKeys.has(ad.mediaKey)) ||
            (ad.normalizedText.length >= 25 && g.normalizedTexts.has(ad.normalizedText))),
      )

      if (!targetGroup) {
        targetGroup = {
          mediaType: ad.mediaType,
          ads: [],
          mediaKeys: new Set(),
          normalizedTexts: new Set(),
        }
        groups.push(targetGroup)
      }

      targetGroup.ads.push(ad)
      if (ad.mediaKey) targetGroup.mediaKeys.add(ad.mediaKey)
      if (ad.normalizedText.length >= 25) {
        targetGroup.normalizedTexts.add(ad.normalizedText)
      }
    }

    const rankedGroups = groups
      .map((group) => {
        const groupSize = group.ads.length
        const maxMetaDup = Math.max(
          ...group.ads.map((a) => a.metaDuplicateCount || 1),
        )
        const duplicateCount = Math.max(maxMetaDup, groupSize)
        const daysOnline = Math.max(...group.ads.map((a) => a.daysOnline || 0))
        const rep =
          group.ads.find((a) => a.adText.trim().length > 0) || group.ads[0]

        let bestMediaUrl = rep.sourceMediaUrl
        if (rep.mediaType === 'video') {
          // Prefer largest network-observed video URL if matching mediaKey
          for (const [netUrl, netInfo] of networkVideos.entries()) {
            if (normalizeVideoKey(netUrl) === rep.mediaKey && netInfo.contentLength > 0) {
              bestMediaUrl = netUrl
              break
            }
          }
        }

        return {
          mediaType: rep.mediaType,
          libraryId: rep.libraryId,
          duplicateCount,
          daysOnline,
          startedAtText: rep.startedAtText,
          adText: rep.adText,
          pageName: rep.pageName || advertiserName,
          ctaUrl: rep.ctaUrl,
          sourceMediaUrl: bestMediaUrl,
        }
      })
      .sort((a, b) => b.duplicateCount - a.duplicateCount || b.daysOnline - a.daysOnline)

    const resultsByIndex = new Array(rankedGroups.length).fill(null)
    const CONCURRENCY = 5
    let cursor = 0

    const processCreativeAt = async (i) => {
      const item = rankedGroups[i]
      const rank = i + 1
      try {
        let fileName = ''
        let originalFileName = ''
        let outputPath = ''
        let contentType = 'video/mp4'

        if (item.mediaType === 'video') {
          const dl = await downloadAdVideoToDisk({
            videoUrl: item.sourceMediaUrl,
            referer: targetUrl,
            rank,
            duplicateCount: item.duplicateCount,
            daysOnline: item.daysOnline,
            advertiserName,
            pageName: item.pageName,
            libraryId: item.libraryId,
            ytdlpPath,
            ffmpegPath,
          })
          fileName = dl.fileName
          originalFileName = dl.originalFileName
          outputPath = dl.outputPath
          contentType = 'video/mp4'
        } else {
          const dl = await downloadAdImageToDisk({
            imageUrl: item.sourceMediaUrl,
            referer: targetUrl,
            rank,
            duplicateCount: item.duplicateCount,
            daysOnline: item.daysOnline,
            advertiserName,
            pageName: item.pageName,
            libraryId: item.libraryId,
          })
          fileName = dl.fileName
          originalFileName = dl.originalFileName
          outputPath = dl.outputPath
          contentType = dl.contentType
        }

        const r2Url = await uploadToR2IfConfigured(
          outputPath,
          `ads/${fileName}`,
          contentType,
        )

        resultsByIndex[i] = {
          id: `ad-${item.libraryId || rank}-${crypto.randomUUID().slice(0, 8)}`,
          rank,
          mediaType: item.mediaType,
          libraryId: item.libraryId,
          duplicateCount: item.duplicateCount,
          daysOnline: item.daysOnline,
          startedAtText: item.startedAtText,
          adText: item.adText,
          pageName: item.pageName,
          ctaUrl: item.ctaUrl,
          originalFileName,
          fileName,
          downloadUrl: r2Url || `/api/capture/ad-file/${encodeURIComponent(fileName)}`,
          sourceMediaUrl: item.sourceMediaUrl,
          sourceVideoUrl: item.mediaType === 'video' ? item.sourceMediaUrl : '',
        }
      } catch {
        // Skip failed downloads rather than aborting the whole spy run
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, rankedGroups.length) }, async () => {
        while (cursor < rankedGroups.length) {
          const idx = cursor
          cursor += 1
          await processCreativeAt(idx)
        }
      }),
    )

    const uniqueCreatives = resultsByIndex.filter(Boolean)

    const funnelMap = new Map()
    for (const creative of uniqueCreatives) {
      const normalized = normalizeFunnelUrl(creative.ctaUrl)
      const funnelKey = normalized || '__no_url__'
      let group = funnelMap.get(funnelKey)
      if (!group) {
        let funnelDomain = ''
        if (normalized) {
          try {
            funnelDomain = new URL(normalized).hostname.replace(/^www\./i, '')
          } catch {
            funnelDomain = ''
          }
        }
        group = {
          funnelKey,
          funnelUrl: normalized || null,
          funnelDomain,
          totalActiveCopies: 0,
          creatives: [],
        }
        funnelMap.set(funnelKey, group)
      }
      group.creatives.push(creative)
      group.totalActiveCopies += Number(creative.duplicateCount || 1)
    }

    const funnels = Array.from(funnelMap.values())
      .map((group) => ({
        ...group,
        creatives: [...group.creatives].sort(
          (a, b) =>
            (b.duplicateCount || 0) - (a.duplicateCount || 0) ||
            (b.daysOnline || 0) - (a.daysOnline || 0),
        ),
      }))
      .sort((a, b) => {
        if (a.funnelKey === '__no_url__' && b.funnelKey !== '__no_url__') return 1
        if (b.funnelKey === '__no_url__' && a.funnelKey !== '__no_url__') return -1
        return b.totalActiveCopies - a.totalActiveCopies
      })
      .map((group, idx) => ({
        funnelIndex: idx + 1,
        ...group,
      }))

    sendJson(res, 200, {
      ok: true,
      advertiserName,
      totalAdsFound: extracted.ads.length,
      uniqueCreatives,
      uniqueVideos: uniqueCreatives,
      funnels,
    })
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Erro ao extrair anúncios da Biblioteca de Anúncios.',
    })
  } finally {
    if (browser) {
      await browser.close().catch(() => {})
    }
  }
}

async function handleServeSnapshot(req, res, rawName, isDownload) {
  const safeName = path.basename(decodeURIComponent(rawName))
  if (!safeName || !/^[a-zA-Z0-9._-]+\.html$/i.test(safeName)) {
    sendJson(res, 400, { ok: false, error: 'Nome de snapshot inválido' })
    return
  }

  const filePath = path.join(SNAPSHOTS_DIR, safeName)
  if (!filePath.startsWith(SNAPSHOTS_DIR)) {
    sendJson(res, 403, { ok: false, error: 'Acesso negado' })
    return
  }

  let stat
  try {
    stat = await fsp.stat(filePath)
  } catch {
    sendJson(res, 404, { ok: false, error: 'Snapshot não encontrado' })
    return
  }

  const headers = {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': stat.size,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Range',
  }

  if (isDownload) {
    headers['Content-Disposition'] = `attachment; filename="${safeName}"`
  }

  res.writeHead(200, headers)
  fs.createReadStream(filePath).pipe(res)
}

async function handleConfigureR2(req, res) {
  let body
  try {
    body = await readJsonBody(req)
  } catch (err) {
    sendJson(res, 400, { ok: false, error: err.message || 'Corpo inválido' })
    return
  }

  const accountId = String(body.accountId || body.R2_ACCOUNT_ID || '').trim()
  const accessKeyId = String(body.accessKeyId || body.R2_ACCESS_KEY_ID || '').trim()
  const secretAccessKey = String(
    body.secretAccessKey || body.R2_SECRET_ACCESS_KEY || '',
  ).trim()
  const bucketName = String(body.bucketName || body.R2_BUCKET_NAME || '').trim()
  const publicUrl = String(body.publicUrl || body.R2_PUBLIC_URL || '').trim()

  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName || !publicUrl) {
    sendJson(res, 400, {
      ok: false,
      error:
        'Informe todos os campos do R2: accountId, accessKeyId, secretAccessKey, bucketName e publicUrl.',
    })
    return
  }

  const configPayload = {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicUrl: publicUrl.replace(/\/+$/, ''),
  }

  await fsp.writeFile(
    R2_CONFIG_PATH,
    `${JSON.stringify(configPayload, null, 2)}\n`,
    'utf-8',
  )

  sendJson(res, 200, { ok: true, r2Configured: true })
}

const VALID_SHARE_PERMISSIONS = new Set(['view', 'download', 'edit'])

function sanitizeShareToken(raw) {
  if (typeof raw !== 'string') return ''
  const trimmed = raw.trim()
  return /^[a-zA-Z0-9_-]{4,64}$/.test(trimmed) ? trimmed : ''
}

async function handleCreateShare(req, res) {
  let body
  try {
    body = await readJsonBody(req, 50 * 1024 * 1024)
  } catch (err) {
    sendJson(res, 400, { ok: false, error: err?.message || 'JSON inválido' })
    return
  }

  const { boardId, title, permission, payload } = body || {}
  if (typeof boardId !== 'string' || !boardId.trim()) {
    sendJson(res, 400, { ok: false, error: 'Campo "boardId" inválido.' })
    return
  }
  if (typeof permission !== 'string' || !VALID_SHARE_PERMISSIONS.has(permission)) {
    sendJson(res, 400, {
      ok: false,
      error: 'Permissão inválida. Use "view", "download" ou "edit".',
    })
    return
  }
  if (payload === undefined || payload === null) {
    sendJson(res, 400, { ok: false, error: 'Campo "payload" ausente.' })
    return
  }

  const token = crypto.randomUUID().replace(/-/g, '').slice(0, 12)
  const safeTitle =
    typeof title === 'string' && title.trim() ? title.trim() : 'Board Compartilhado'
  const record = {
    token,
    boardId: boardId.trim(),
    title: safeTitle,
    permission,
    payload,
    createdAt: Date.now(),
  }

  try {
    await fsp.mkdir(SHARES_DIR, { recursive: true })
    await fsp.writeFile(
      path.join(SHARES_DIR, `${token}.json`),
      JSON.stringify(record),
      'utf-8',
    )
    sendJson(res, 200, { ok: true, token })
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: err?.message || 'Erro ao salvar compartilhamento.',
    })
  }
}

async function handleGetShare(reqUrl, res) {
  const token = sanitizeShareToken(reqUrl.searchParams.get('token') || '')
  if (!token) {
    sendJson(res, 400, { ok: false, error: 'Token inválido ou ausente.' })
    return
  }

  const filePath = path.join(SHARES_DIR, `${token}.json`)
  try {
    const raw = await fsp.readFile(filePath, 'utf-8')
    const data = JSON.parse(raw)
    sendJson(res, 200, {
      ok: true,
      token: data.token,
      boardId: data.boardId,
      title: data.title,
      permission: data.permission,
      payload: data.payload,
    })
  } catch (err) {
    if (err?.code === 'ENOENT') {
      sendJson(res, 404, {
        ok: false,
        error: 'Link de compartilhamento não encontrado.',
      })
      return
    }
    sendJson(res, 500, {
      ok: false,
      error: err?.message || 'Erro ao ler compartilhamento.',
    })
  }
}

async function handleUpdateShare(req, reqUrl, res) {
  const token = sanitizeShareToken(reqUrl.searchParams.get('token') || '')
  if (!token) {
    sendJson(res, 400, { ok: false, error: 'Token inválido ou ausente.' })
    return
  }

  const filePath = path.join(SHARES_DIR, `${token}.json`)
  let existing
  try {
    const raw = await fsp.readFile(filePath, 'utf-8')
    existing = JSON.parse(raw)
  } catch (err) {
    if (err?.code === 'ENOENT') {
      sendJson(res, 404, {
        ok: false,
        error: 'Link de compartilhamento não encontrado.',
      })
      return
    }
    sendJson(res, 500, {
      ok: false,
      error: err?.message || 'Erro ao ler compartilhamento.',
    })
    return
  }

  if (existing.permission !== 'edit') {
    sendJson(res, 403, {
      ok: false,
      error: 'Este link não possui permissão de edição.',
    })
    return
  }

  let body
  try {
    body = await readJsonBody(req, 50 * 1024 * 1024)
  } catch (err) {
    sendJson(res, 400, { ok: false, error: err?.message || 'JSON inválido' })
    return
  }

  const nextPayload =
    body && typeof body === 'object' && 'payload' in body ? body.payload : body
  if (nextPayload === undefined || nextPayload === null) {
    sendJson(res, 400, { ok: false, error: 'Campo "payload" ausente.' })
    return
  }

  try {
    existing.payload = nextPayload
    existing.updatedAt = Date.now()
    await fsp.writeFile(filePath, JSON.stringify(existing), 'utf-8')
    sendJson(res, 200, { ok: true, token })
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: err?.message || 'Erro ao atualizar compartilhamento.',
    })
  }
}

const MOBILE_IPHONE_USER_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'

async function getQuizPageSignature(page) {
  return page.evaluate(() => {
    const text = (document.body?.innerText || '')
      .replace(/\s+/g, ' ')
      .trim()
    return `${location.href}::${text.length}::${text.slice(0, 200)}::${text.slice(-300)}`
  })
}

async function autoFillQuizInputs(page) {
  await page.evaluate(() => {
    const isVisible = (el) => {
      const style = window.getComputedStyle(el)
      if (
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        parseFloat(style.opacity) === 0
      ) {
        return false
      }
      const rect = el.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0
    }

    const setNativeValue = (el, value) => {
      const proto =
        el.tagName === 'TEXTAREA'
          ? window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement.prototype
      const descriptor = Object.getOwnPropertyDescriptor(proto, 'value')
      if (descriptor && typeof descriptor.set === 'function') {
        descriptor.set.call(el, value)
      } else {
        el.value = value
      }
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }

    const fields = document.querySelectorAll('input, textarea')
    for (const el of fields) {
      if (el.disabled || el.readOnly) continue
      const tag = el.tagName.toLowerCase()
      const type = (el.getAttribute('type') || 'text').toLowerCase()
      if (tag === 'input' && type === 'checkbox') {
        const lbl = el.closest('label')
        const visibleTarget = isVisible(el) || (lbl && isVisible(lbl))
        if (visibleTarget && !el.checked) {
          if (lbl) lbl.click()
          if (!el.checked) el.click()
          if (!el.checked) {
            el.checked = true
            el.dispatchEvent(new Event('input', { bubbles: true }))
            el.dispatchEvent(new Event('change', { bubbles: true }))
          }
        }
        continue
      }
      if (!isVisible(el)) continue
      if (
        tag === 'input' &&
        ['hidden', 'radio', 'submit', 'button', 'reset', 'file', 'image'].includes(
          type,
        )
      ) {
        continue
      }
      if ((el.value || '').trim().length > 0) continue

      const hint = [
        el.getAttribute('name') || '',
        el.getAttribute('placeholder') || '',
        el.getAttribute('id') || '',
        el.getAttribute('aria-label') || '',
      ].join(' ')

      let fillValue = ''
      if (type === 'email' || /mail/i.test(hint)) {
        fillValue = 'teste@exemplo.com'
      } else if (type === 'tel' || /whats|tel|phone|cel/i.test(hint)) {
        fillValue = '11999999999'
      } else if (type === 'number' || /idade|age|peso|altura/i.test(hint)) {
        fillValue = '32'
      } else if (type === 'text' || tag === 'textarea' || type === 'search') {
        fillValue = 'Maria Silva'
      }

      if (fillValue) {
        setNativeValue(el, fillValue)
      }
    }
  })
}

async function collectQuizCandidates(page) {
  return page.evaluate(() => {
    const CTA_RE =
      /começar|comecar|iniciar|continuar|próximo|proximo|próxima|proxima|avançar|avancar|bora|vamos|partiu|entendi|seguir|receber|acessar|gerar|montar|ver o meu|ver meu|start|next|continue|ver resultado|descobrir|sim|quero|garantir|comprar|assinar|aproveitar|finalizar|concluir|ir para|checkout|oferta|aula/i
    const EXCLUDE_RE =
      /voltar|back|privacidade|privacy|termos|terms|cookie|política|politica/i
    const SELECTORS =
      'button, [role="button"], a, label, [class*="option"], [class*="answer"], [class*="choice"], [class*="cursor-pointer"], [tabindex="0"]'

    document.querySelectorAll('[data-xoia-quiz-cand]').forEach((el) => {
      el.removeAttribute('data-xoia-quiz-cand')
    })

    const isVisible = (el) => {
      const style = window.getComputedStyle(el)
      if (style.display === 'none' || style.visibility === 'hidden') {
        return false
      }
      if (parseFloat(style.opacity) === 0 && style.pointerEvents === 'none') {
        return false
      }
      const rect = el.getBoundingClientRect()
      return rect.width >= 20 && rect.height >= 20
    }

    const candidates = []
    const elements = Array.from(document.querySelectorAll(SELECTORS))

    for (const el of elements) {
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') continue
      if (!isVisible(el)) continue

      const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim()
      const aria = el.getAttribute('aria-label') || ''
      const titleAttr = el.getAttribute('title') || ''
      const href = el.tagName.toLowerCase() === 'a' ? el.getAttribute('href') || '' : ''
      const combined = `${text} ${aria} ${titleAttr} ${href}`.trim()

      if (EXCLUDE_RE.test(combined)) continue
      if (el.closest('header, nav, footer')) continue
      if (el.tagName.toLowerCase() === 'label') {
        const htmlForId = el.getAttribute('for')
        const targetInput = htmlForId ? document.getElementById(htmlForId) : null
        const hasCheckboxOrText =
          Boolean(el.querySelector('input[type="checkbox"], input[type="text"], input[type="tel"], input[type="email"]')) ||
          (targetInput && ['checkbox', 'text', 'tel', 'email'].includes((targetInput.getAttribute('type') || '').toLowerCase()))
        if (hasCheckboxOrText) continue
      }

      const rect = el.getBoundingClientRect()
      // Skip icon-only back/close buttons (empty text near top of page or small square icon)
      if (!text && !aria && (rect.top < 160 || (rect.width < 70 && rect.height < 70))) {
        continue
      }
      if (/arrow-left|chevron-left|undo/i.test(el.innerHTML || '') && text.length < 3) {
        continue
      }

      const isCta = CTA_RE.test(`${text} ${aria}`)
      const inMain = Boolean(el.closest('main, [role="main"], form, [class*="quiz"], [class*="step"]'))
      const classStr = typeof el.className === 'string' ? el.className : ''
      const isOption =
        el.tagName.toLowerCase() === 'label' ||
        /option|answer|choice/i.test(classStr)

      let score = 0
      if (isCta) score += 100
      if (isOption) score += 50
      if (inMain) score += 20
      if (text.length > 0 && text.length <= 120) score += 10

      const idx = candidates.length
      el.setAttribute('data-xoia-quiz-cand', String(idx))
      candidates.push({ idx, score, top: el.getBoundingClientRect().top })
    }

    candidates.sort((a, b) => b.score - a.score || a.top - b.top)
    return candidates.map((c) => c.idx)
  })
}

async function clickQuizCandidate(page, candidateIdx) {
  const selector = `[data-xoia-quiz-cand="${candidateIdx}"]`
  try {
    const clicked = await page.evaluate((sel) => {
      const el = document.querySelector(sel)
      if (!el) return false
      el.scrollIntoView({ block: 'center', behavior: 'instant' })
      el.click()
      return true
    }, selector)
    if (clicked) return true
    const locator = page.locator(selector).first()
    await locator.click({ timeout: 1000, force: true })
    return true
  } catch {
    return false
  }
}

async function downloadVslFromCandidates(candidatesMap, targetUrl, downloadVsl = true) {
  const rankedCandidates = Array.from(candidatesMap.values()).sort(
    (a, b) => scoreCandidate(b) - scoreCandidate(a),
  )

  const streamCandidates = rankedCandidates.filter(
    (c) => VIDEO_EXT_RE.test(c.url) || c.source === 'dom-video',
  )
  const topCandidate = streamCandidates[0] || rankedCandidates[0] || null

  let vsl = { status: 'none', message: 'Nenhuma VSL/vídeo detectado na página.' }

  if (topCandidate || isDirectExtractorPageUrl(targetUrl)) {
    const detectedUrl = topCandidate?.url || targetUrl

    if (!downloadVsl) {
      return {
        status: 'detected',
        streamUrl: detectedUrl,
      }
    }

    await fsp.mkdir(DOWNLOADS_DIR, { recursive: true })
    const fileId = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`
    const fileName = `${fileId}.mp4`
    const outputPath = path.join(DOWNLOADS_DIR, fileName)

    const [ytdlpPath, ffmpegPath] = await Promise.all([
      resolveBinary('yt-dlp'),
      resolveBinary('ffmpeg'),
    ])

    let downloaded = false
    let lastError = ''

    if (ytdlpPath) {
      const attempts = []
      if (topCandidate) {
        attempts.push({
          url: topCandidate.url,
          referer: topCandidate.referer,
          userAgent: topCandidate.userAgent,
        })
      }
      if (!topCandidate || topCandidate.url !== targetUrl) {
        attempts.push({
          url: targetUrl,
          referer: targetUrl,
          userAgent: DESKTOP_USER_AGENT,
        })
      }

      for (const attempt of attempts) {
        try {
          await downloadWithYtDlp({
            ytdlpPath,
            ffmpegPath,
            targetUrl: attempt.url,
            referer: attempt.referer,
            userAgent: attempt.userAgent,
            outputPath,
          })
          const stat = await fsp.stat(outputPath).catch(() => null)
          if (stat && stat.size > 1024) {
            downloaded = true
            break
          }
        } catch (err) {
          lastError = err instanceof Error ? err.message : String(err)
        }
      }
    }

    if (!downloaded && topCandidate && DIRECT_VIDEO_EXT_RE.test(topCandidate.url)) {
      try {
        await downloadDirectStream({
          url: topCandidate.url,
          referer: topCandidate.referer,
          userAgent: topCandidate.userAgent,
          outputPath,
        })
        downloaded = true
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err)
      }
    }

    if (downloaded) {
      const r2Url = await uploadToR2IfConfigured(outputPath, `vsls/${fileName}`, 'video/mp4')
      vsl = {
        status: 'downloaded',
        streamUrl: detectedUrl,
        downloadUrl: r2Url || `/api/capture/file/${fileName}`,
        fileName,
      }
    } else {
      vsl = {
        status: 'detected',
        streamUrl: detectedUrl,
        message: lastError
          ? `Player detectado, mas não foi possível baixar automaticamente (${lastError.slice(0, 120)}).`
          : 'Player detectado, mas sem stream direto baixável.',
      }
    }
  }

  return vsl
}

const quizJobs = new Map()

async function runQuizCaptureJob(targetUrl, maxSteps, budgetMs = 90_000, onProgress) {
  const candidatesMap = new Map()
  const addQuizCandidate = (url, meta = {}) => {
    const valid = validateHttpUrl(url)
    if (!valid) return
    if (isBlockedAnalyticsUrl(valid)) return
    if (STATIC_ASSET_EXT_RE.test(valid) && !VIDEO_EXT_RE.test(valid)) return
    const existing = candidatesMap.get(valid)
    candidatesMap.set(valid, {
      url: valid,
      referer: meta.referer || existing?.referer || targetUrl,
      userAgent: meta.userAgent || existing?.userAgent || MOBILE_IPHONE_USER_AGENT,
      source: meta.source || existing?.source || 'network',
      contentType: meta.contentType || existing?.contentType || '',
    })
  }

  const scanPageFramesForVideos = async (p) => {
    for (const frame of p.frames()) {
      try {
        const frameUrl = frame.url()
        if (frameUrl && isKnownPlayerUrl(frameUrl)) {
          addQuizCandidate(frameUrl, { referer: p.url() || targetUrl, source: 'iframe' })
        }
        const domMedia = await frame.evaluate(() => {
          const urls = []
          document.querySelectorAll('video, video source').forEach((el) => {
            const src = el.getAttribute('src') || el.currentSrc
            if (src && !src.startsWith('blob:')) {
              try {
                urls.push({ url: new URL(src, location.href).href, source: 'dom-video' })
              } catch {
                // ignore
              }
            }
          })
          document.querySelectorAll('iframe[src]').forEach((el) => {
            const src = el.getAttribute('src')
            if (src) {
              try {
                urls.push({ url: new URL(src, location.href).href, source: 'iframe' })
              } catch {
                // ignore
              }
            }
          })
          return urls
        })
        for (const item of domMedia) {
          if (
            item.source === 'dom-video' ||
            isKnownPlayerUrl(item.url) ||
            VIDEO_EXT_RE.test(item.url)
          ) {
            addQuizCandidate(item.url, { referer: frameUrl || targetUrl, source: item.source })
          }
        }
      } catch {
        // Cross-origin or detached frame
      }
    }
  }

  let browser
  let title = ''
  let snapshotUrl
  let checkoutUrl
  const mobileScreenshots = []
  const desktopScreenshots = []

  const quizStepDeadline = Date.now() + budgetMs

  const runQuizStepsInPage = async (
    page,
    targetScreenshots,
    userAgent,
    pageMaxSteps = maxSteps,
  ) => {
    page.on('response', (response) => {
      try {
        const resUrl = response.url()
        const ct = (response.headers()['content-type'] || '').toLowerCase()
        const isVideoMime = ct.includes('video/') || ct.includes('mpegurl')
        if (VIDEO_EXT_RE.test(resUrl) || isKnownPlayerUrl(resUrl) || isVideoMime) {
          addQuizCandidate(resUrl, {
            referer: response.request().headers()['referer'] || page.url() || targetUrl,
            userAgent,
            source: 'network',
            contentType: ct,
          })
        }
      } catch {
        // ignore
      }
    })

    await page.goto(targetUrl, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    })
    await page.waitForTimeout(900)

    if (!title) {
      title = await page.evaluate(() => (document.title || '').trim())
    }
    await scanPageFramesForVideos(page)

    const step1Buffer = await page.screenshot({
      fullPage: true,
      type: 'jpeg',
      quality: 72,
      animations: 'disabled',
    })
    targetScreenshots.push(
      `data:image/jpeg;base64,${step1Buffer.toString('base64')}`,
    )

    const safeGetSig = async () => {
      try {
        return await getQuizPageSignature(page)
      } catch {
        await page.waitForLoadState('domcontentloaded', { timeout: 4000 }).catch(() => {})
        await page.waitForTimeout(300)
        return await getQuizPageSignature(page).catch(() => page.url())
      }
    }

    const seenSigs = new Set([await safeGetSig()])

    return async () => {
      for (let step = 1; step < pageMaxSteps; step++) {
        if (Date.now() > quizStepDeadline) break
        if (CHECKOUT_URL_RE.test(page.url())) break
        const prevSig = await safeGetSig()
        await autoFillQuizInputs(page)

        let candidateIndices = await collectQuizCandidates(page)
        let advanced = false

        // If no advance button is visible yet, try nudging any VTurb/HTML5 video pitch-delay
        if (candidateIndices.length === 0) {
          const nudged = await tryNudgeVideoPitch(page)
          if (nudged) {
            candidateIndices = await collectQuizCandidates(page)
          }
        }

        if (candidateIndices.length > 0) {
          const attempts = candidateIndices.slice(0, 4)

          for (const candIdx of attempts) {
            const clicked = await clickQuizCandidate(page, candIdx)
            if (!clicked) continue

            await page.waitForTimeout(200)
            let nextSig = await safeGetSig()
            if (nextSig === prevSig) {
              await page.waitForTimeout(350)
              nextSig = await safeGetSig()
            }
            if (nextSig === prevSig) {
              await page.waitForTimeout(650)
              nextSig = await safeGetSig()
            }
            if (nextSig !== prevSig && !seenSigs.has(nextSig)) {
              // Skip screenshotting transient "digitando..." / "gravando áudio..." bubbles; wait until the next interactive screen appears
              const settleStart = Date.now()
              while (Date.now() - settleStart < 10_000 && Date.now() < quizStepDeadline) {
                const isTransient = await page
                  .evaluate(() => {
                    const tail = (document.body?.innerText || '').slice(-180).toLowerCase()
                    return /digitando|escrevendo|gravando áudio|gravando audio|montando o seu plano|typing\.\.\./.test(tail)
                  })
                  .catch(() => false)
                if (!isTransient) {
                  break
                }
                await page.waitForTimeout(220)
              }
              nextSig = await safeGetSig()
              seenSigs.add(nextSig)
              const hasMedia = await page
                .evaluate(() => Boolean(document.querySelector('video, iframe')))
                .catch(() => false)
              if (hasMedia) {
                await scanPageFramesForVideos(page)
              }
              const stepBuffer = await page.screenshot({
                fullPage: false,
                type: 'jpeg',
                quality: 65,
                animations: 'disabled',
              })
              targetScreenshots.push(
                `data:image/jpeg;base64,${stepBuffer.toString('base64')}`,
              )
              onProgress?.({
                step: targetScreenshots.length,
                phase: CHECKOUT_URL_RE.test(page.url())
                  ? 'Checkout detectado!'
                  : `Capturando passo ${targetScreenshots.length}...`,
              })
              advanced = true
              break
            }

            // Multi-select support: clicking an option may enable a "Continuar / Próximo" CTA button
            const followUpCands = await collectQuizCandidates(page)
            if (followUpCands.length > 0 && followUpCands[0] !== candIdx) {
              const clickedFollowUp = await clickQuizCandidate(page, followUpCands[0])
              if (clickedFollowUp) {
                await page.waitForTimeout(550)
                nextSig = await safeGetSig()
                if (nextSig === prevSig) {
                  await page.waitForTimeout(800)
                  nextSig = await safeGetSig()
                }
                if (nextSig !== prevSig && !seenSigs.has(nextSig)) {
                  seenSigs.add(nextSig)
                  await scanPageFramesForVideos(page)
                  const stepBuffer = await page.screenshot({
                    fullPage: true,
                    type: 'jpeg',
                    quality: 80,
                  })
                  targetScreenshots.push(
                    `data:image/jpeg;base64,${stepBuffer.toString('base64')}`,
                  )
                  advanced = true
                  break
                }
              }
            }
          }
        }

        // Smart adaptive wait: only poll longer if the page is visibly a loading/analysis screen
        if (!advanced) {
          const isLoadingScreen = await page
            .evaluate(() => {
              const tail = (document.body?.innerText || '').slice(-220).toLowerCase()
              const hasLoadingWords =
                /analisando|calculando|gerando|carregando|aguarde|preparando|montando|processando|digitando|escrevendo|gravando|áudio|audio|typing|recording|evaluating|analyzing|calculating|loading/.test(
                  tail,
                )
              const hasProgressEl = Boolean(
                document.querySelector(
                  '[role="progressbar"], progress, [class*="loading"], [class*="spinner"], [class*="loader"]',
                ),
              )
              const hasPercent = /\b([0-9]|[1-9][0-9])%\b/.test(tail)
              return hasLoadingWords || hasProgressEl || hasPercent
            })
            .catch(() => false)

          if (isLoadingScreen) {
            const maxWaitMs = 10_000
            const pollMs = 350
            const startedWait = Date.now()

            while (Date.now() - startedWait < maxWaitMs) {
              if (Date.now() > quizStepDeadline) break
              await page.waitForTimeout(pollMs)
              const afterWaitSig = await safeGetSig()
              // Ignore minor percentage-only ticks on the same loading screen
              const cleanPrev = prevSig.replace(/\b\d{1,3}%\b/g, '')
              const cleanNext = afterWaitSig.replace(/\b\d{1,3}%\b/g, '')
              if (cleanNext !== cleanPrev) {
                const stillTyping = await page
                  .evaluate(() => {
                    const tail = (document.body?.innerText || '').slice(-180).toLowerCase()
                    return /digitando|escrevendo|gravando áudio|gravando audio|montando o seu plano|typing\.\.\./.test(tail)
                  })
                  .catch(() => false)
                if (!stillTyping) {
                  const stepBuffer = await page.screenshot({
                    fullPage: false,
                    type: 'jpeg',
                    quality: 75,
                    animations: 'disabled',
                  })
                  targetScreenshots.push(
                    `data:image/jpeg;base64,${stepBuffer.toString('base64')}`,
                  )
                }
                seenSigs.add(afterWaitSig)
                advanced = true
                break
              }
            }
          } else if (candidateIndices.length === 0 && Date.now() + 800 < quizStepDeadline) {
            await page.waitForTimeout(500)
            const graceSig = await safeGetSig()
            const graceCands = await collectQuizCandidates(page)
            if (graceSig !== prevSig && !seenSigs.has(graceSig)) {
              await scanPageFramesForVideos(page)
              const stepBuffer = await page.screenshot({
                fullPage: true,
                type: 'jpeg',
                quality: 80,
              })
              targetScreenshots.push(
                `data:image/jpeg;base64,${stepBuffer.toString('base64')}`,
              )
              seenSigs.add(graceSig)
              advanced = true
            } else if (graceCands.length > 0) {
              // Buttons finished fading in (e.g. opacity 0 -> 1) on the current screen
              advanced = true
            }
          }
        }

        if (!advanced) break
      }
    }
  }

  try {
    browser = await chromium.launch({
      headless: true,
      args: CHROMIUM_LAUNCH_ARGS,
    })

    const runDesktopQuiz = async () => {
      const desktopContext = await browser.newContext({
        viewport: { width: 1366, height: 900 },
        locale: 'pt-BR',
        userAgent: DESKTOP_USER_AGENT,
        ignoreHTTPSErrors: true,
      })

      try {
        const desktopPage = await desktopContext.newPage()
        const continueDesktopSteps = await runQuizStepsInPage(
          desktopPage,
          desktopScreenshots,
          DESKTOP_USER_AGENT,
        )

        await continueDesktopSteps()
        await scanPageFramesForVideos(desktopPage).catch(() => {})
        if (CHECKOUT_URL_RE.test(desktopPage.url())) {
          checkoutUrl = desktopPage.url()
        } else {
          await tryNudgeVideoPitch(desktopPage)
          const foundCheckout = await detectCheckoutUrlFromDom(
            desktopPage,
            desktopPage.url() || targetUrl,
          )
          if (foundCheckout && !checkoutUrl) {
            checkoutUrl = foundCheckout
          }
        }
      } finally {
        await desktopContext.close().catch(() => {})
      }
    }

    const runMobileQuiz = async () => {
      try {
        const mobileContext = await browser.newContext({
          viewport: { width: 390, height: 844 },
          isMobile: true,
          hasTouch: true,
          locale: 'pt-BR',
          userAgent: MOBILE_IPHONE_USER_AGENT,
          ignoreHTTPSErrors: true,
        })

        try {
          const mobilePage = await mobileContext.newPage()
          const continueMobileSteps = await runQuizStepsInPage(
            mobilePage,
            mobileScreenshots,
            MOBILE_IPHONE_USER_AGENT,
            1,
          )
          if (Date.now() < quizStepDeadline + 4000) {
            try {
              snapshotUrl = await buildOfflineHtmlSnapshot(
                mobilePage,
                mobileContext,
                targetUrl,
              )
            } catch {
              snapshotUrl = undefined
            }
          }
          await continueMobileSteps()
          if (!checkoutUrl) {
            if (CHECKOUT_URL_RE.test(mobilePage.url())) {
              checkoutUrl = mobilePage.url()
            } else {
              await tryNudgeVideoPitch(mobilePage)
              const foundCheckout = await detectCheckoutUrlFromDom(
                mobilePage,
                mobilePage.url() || targetUrl,
              )
              if (foundCheckout && !checkoutUrl) {
                checkoutUrl = foundCheckout
              }
            }
          }
        } finally {
          await mobileContext.close().catch(() => {})
        }
      } catch {
        // Mobile quiz capture is best-effort; desktop steps are primary
      }
    }

    await runDesktopQuiz()
    if (Date.now() < quizStepDeadline - 4000) {
      await runMobileQuiz()
    }
  } finally {
    if (browser) {
      await browser.close().catch(() => {})
    }
  }

  const vsl = await downloadVslFromCandidates(candidatesMap, targetUrl, true)

  return {
    ok: true,
    title,
    desktopScreenshots,
    mobileScreenshots,
    snapshotUrl,
    checkoutUrl,
    stepsCount: Math.max(desktopScreenshots.length, mobileScreenshots.length),
    vsl,
  }
}

async function handleCaptureQuiz(req, res) {
  let body
  try {
    body = await readJsonBody(req)
  } catch (err) {
    sendJson(res, 400, { ok: false, error: err.message || 'Corpo inválido' })
    return
  }

  const targetUrl = validateHttpUrl(body.url)
  if (!targetUrl) {
    sendJson(res, 400, {
      ok: false,
      error: 'URL inválida. Informe uma URL http:// ou https:// válida.',
    })
    return
  }

  const rawMaxSteps = Number(body.maxSteps)
  const maxSteps = Number.isFinite(rawMaxSteps)
    ? Math.min(150, Math.max(2, Math.floor(rawMaxSteps)))
    : 120

  try {
    const result = await runQuizCaptureJob(targetUrl, maxSteps, 90_000)
    sendJson(res, 200, result)
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: `Falha ao capturar quiz: ${err instanceof Error ? err.message : String(err)}`,
    })
  }
}

async function handleStartQuizJob(req, res) {
  let body
  try {
    body = await readJsonBody(req)
  } catch (err) {
    sendJson(res, 400, { ok: false, error: err.message || 'Corpo inválido' })
    return
  }

  const targetUrl = validateHttpUrl(body.url)
  if (!targetUrl) {
    sendJson(res, 400, {
      ok: false,
      error: 'URL inválida. Informe uma URL http:// ou https:// válida.',
    })
    return
  }

  const rawMaxSteps = Number(body.maxSteps)
  const maxSteps = Number.isFinite(rawMaxSteps)
    ? Math.min(150, Math.max(2, Math.floor(rawMaxSteps)))
    : 120

  const now = Date.now()
  for (const [id, entry] of quizJobs.entries()) {
    if (now - entry.createdAt > 15 * 60 * 1000) {
      quizJobs.delete(id)
    }
  }

  const jobId = `quiz-${now}-${Math.random().toString(36).slice(2, 8)}`
  quizJobs.set(jobId, {
    status: 'running',
    createdAt: now,
    progress: { step: 0, phase: 'Abrindo quiz...' },
  })

  void runQuizCaptureJob(targetUrl, maxSteps, 165_000, (progress) => {
    const curr = quizJobs.get(jobId)
    if (curr && curr.status === 'running') {
      quizJobs.set(jobId, { ...curr, progress })
    }
  })
    .then((result) => {
      quizJobs.set(jobId, { status: 'done', createdAt: now, result })
    })
    .catch((err) => {
      quizJobs.set(jobId, {
        status: 'error',
        createdAt: now,
        error: `Falha ao capturar quiz: ${err instanceof Error ? err.message : String(err)}`,
      })
    })

  sendJson(res, 200, { ok: true, jobId })
}

async function handleGetQuizJobStatus(reqUrl, res) {
  const jobId = reqUrl.searchParams.get('id') || ''
  const job = quizJobs.get(jobId)
  if (!job) {
    sendJson(res, 404, { ok: false, error: 'Job de captura não encontrado.' })
    return
  }
  if (job.status === 'running') {
    sendJson(res, 200, { ok: true, status: 'running', progress: job.progress })
    return
  }
  if (job.status === 'error') {
    sendJson(res, 500, { ok: false, status: 'error', error: job.error })
    return
  }
  sendJson(res, 200, { ...job.result, status: 'done' })
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Range',
    })
    res.end()
    return
  }

  const reqUrl = new URL(req.url || '/', `http://localhost:${PORT}`)
  const pathname = reqUrl.pathname

  if (req.method === 'GET' && (pathname === '/' || pathname === '/healthz')) {
    sendJson(res, 200, { ok: true, service: 'visual-board-capture' })
    return
  }

  if (req.method === 'POST' && pathname === '/api/share') {
    await handleCreateShare(req, res)
    return
  }

  if (req.method === 'GET' && pathname === '/api/share') {
    await handleGetShare(reqUrl, res)
    return
  }

  if (req.method === 'PUT' && pathname === '/api/share') {
    await handleUpdateShare(req, reqUrl, res)
    return
  }

  if (req.method === 'POST' && pathname === '/api/capture/sync-to-cloud') {
    try {
      const body = await readJsonBody(req, 128 * 1024 * 1024)
      const payload = body?.payload ?? body
      await fsp.mkdir(DOWNLOADS_DIR, { recursive: true })
      const syncFile = path.join(DOWNLOADS_DIR, 'workspace-sync.json')
      await fsp.writeFile(syncFile, JSON.stringify(payload), 'utf-8')

      const updatedAt = Date.now()
      const npxBin = process.platform === 'win32' ? 'npx.cmd' : 'npx'
      const projectRoot = path.resolve(__dirname, '..')

      // 1. Upload full workspace JSON directly to R2 via Wrangler
      await new Promise((resolve, reject) => {
        execFile(
          npxBin,
          [
            'wrangler',
            'r2',
            'object',
            'put',
            `${R2_BUCKET_DEFAULT}/sync/default.json`,
            `--file=${syncFile}`,
            '--content-type=application/json',
            '--remote',
          ],
          { cwd: projectRoot, timeout: 120_000, shell: process.platform === 'win32' },
          (err, _stdout, stderr) => {
            if (err) reject(new Error(stderr || err.message))
            else resolve()
          },
        )
      })

      // 2. Update D1 pointer
      const pointerJson = JSON.stringify({
        storage: 'r2',
        key: 'sync/default.json',
        updatedAt,
      }).replace(/'/g, "''")
      const sql = `INSERT INTO workspace_snapshots (id, payload, updated_at) VALUES ('default', '${pointerJson}', ${updatedAt}) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at;`
      const sqlFile = path.join(DOWNLOADS_DIR, 'sync-pointer.sql')
      await fsp.writeFile(sqlFile, sql, 'utf-8')

      await new Promise((resolve, reject) => {
        execFile(
          npxBin,
          ['wrangler', 'd1', 'execute', 'visual-board-db', '--remote', `--file=${sqlFile}`, '--yes'],
          { cwd: projectRoot, timeout: 60_000, shell: process.platform === 'win32' },
          (err, _stdout, stderr) => {
            if (err) reject(new Error(stderr || err.message))
            else resolve()
          },
        )
      })

      sendJson(res, 200, {
        ok: true,
        updatedAt,
        message: 'Workspace completo sincronizado com Cloudflare D1 + R2.',
      })
    } catch (err) {
      sendJson(res, 500, {
        ok: false,
        error: err instanceof Error ? err.message : 'Falha ao sincronizar com a nuvem.',
      })
    }
    return
  }

  if (req.method === 'GET' && pathname === '/api/capture/health') {
    const [ytdlpPath, ffmpegPath] = await Promise.all([
      resolveBinary('yt-dlp'),
      resolveBinary('ffmpeg'),
    ])
    sendJson(res, 200, {
      ok: true,
      capabilities: {
        playwright: true,
        ytdlp: Boolean(ytdlpPath),
        ffmpeg: Boolean(ffmpegPath),
        r2: isR2Configured(),
      },
    })
    return
  }

  if (req.method === 'POST' && pathname === '/api/capture/config') {
    await handleConfigureR2(req, res)
    return
  }

  if (req.method === 'POST' && pathname === '/api/capture/page') {
    await handleCapturePage(req, res)
    return
  }

  if (req.method === 'POST' && pathname === '/api/capture/quiz') {
    await handleCaptureQuiz(req, res)
    return
  }

  if (req.method === 'POST' && pathname === '/api/capture/quiz/start') {
    await handleStartQuizJob(req, res)
    return
  }

  if (req.method === 'GET' && pathname === '/api/capture/quiz/status') {
    await handleGetQuizJobStatus(reqUrl, res)
    return
  }

  if (req.method === 'POST' && pathname === '/api/capture/ad-library') {
    await handleCaptureAdLibrary(req, res)
    return
  }

  if (req.method === 'GET' && pathname.startsWith('/api/capture/file/')) {
    const fileName = pathname.slice('/api/capture/file/'.length)
    await handleServeFile(req, res, fileName)
    return
  }

  if (req.method === 'GET' && pathname.startsWith('/api/capture/ad-file/')) {
    const fileName = pathname.slice('/api/capture/ad-file/'.length)
    const isDownload = reqUrl.searchParams.get('download') === '1'
    await handleServeAdFile(req, res, fileName, isDownload)
    return
  }

  if (req.method === 'GET' && pathname.startsWith('/api/capture/snapshot/')) {
    const snapshotName = pathname.slice('/api/capture/snapshot/'.length)
    const isDownload = reqUrl.searchParams.get('download') === '1'
    await handleServeSnapshot(req, res, snapshotName, isDownload)
    return
  }

  sendJson(res, 404, { ok: false, error: 'Rota não encontrada' })
})

server.listen(PORT, () => {
  console.log(`[capture-server] Rodando em http://localhost:${PORT}`)
})
