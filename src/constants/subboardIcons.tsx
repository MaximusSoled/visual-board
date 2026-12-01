import type { ReactNode } from 'react'
import {
  Briefcase,
  Flame,
  FolderKanban,
  Layers,
  Play,
  Sparkles,
  Target,
  icons,
  type LucideIcon,
} from 'lucide-react'

export interface BrandColorPreset {
  key: string
  label: string
  hex: string
}

export const BRAND_COLOR_PRESETS: BrandColorPreset[] = [
  { key: 'youtube', label: 'YouTube', hex: '#CC181E' },
  { key: 'funnel', label: 'Funil / Laranja', hex: '#D9531E' },
  { key: 'instagram', label: 'Instagram', hex: '#C13584' },
  { key: 'spotify', label: 'Spotify', hex: '#1AA34A' },
  { key: 'meta', label: 'Meta / Facebook', hex: '#1864AB' },
  { key: 'linkedin', label: 'LinkedIn', hex: '#0A66C2' },
  { key: 'tiktok', label: 'Preto / TikTok', hex: '#1F2026' },
]

interface SvgIconProps {
  className?: string
}

export function BrandYouTubeIcon({ className = 'w-7 h-7' }: SvgIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M21.58 7.19a2.75 2.75 0 0 0-1.94-1.94C17.93 4.8 12 4.8 12 4.8s-5.93 0-7.64.45A2.75 2.75 0 0 0 2.42 7.19C2 8.91 2 12 2 12s0 3.09.42 4.81a2.75 2.75 0 0 0 1.94 1.94c1.71.45 7.64.45 7.64.45s5.93 0 7.64-.45a2.75 2.75 0 0 0 1.94-1.94C22 15.09 22 12 22 12s0-3.09-.42-4.81ZM10 15.1V8.9L15.4 12 10 15.1Z"
      />
    </svg>
  )
}

export function BrandFunnelIcon({ className = 'w-7 h-7' }: SvgIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M3 4.5A1.5 1.5 0 0 1 4.5 3h15A1.5 1.5 0 0 1 20.67 5.44L14.5 12.8V19a1 1 0 0 1-.45.83l-3 2A1 1 0 0 1 9.5 21v-8.2L3.33 5.44A1.5 1.5 0 0 1 3 4.5Z" />
    </svg>
  )
}

export function BrandTikTokIcon({ className = 'w-7 h-7' }: SvgIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.34 0 .66.06.96.16V9.01a6.33 6.33 0 0 0-.96-.08A6.34 6.34 0 0 0 3.15 15.27 6.34 6.34 0 0 0 9.49 21.6a6.34 6.34 0 0 0 6.34-6.34V8.73a8.2 8.2 0 0 0 4.76 1.52V6.79a4.8 4.8 0 0 1-1-.1Z" />
    </svg>
  )
}

export function BrandInstagramIcon({ className = 'w-7 h-7' }: SvgIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M7.5 2h9A5.5 5.5 0 0 1 22 7.5v9a5.5 5.5 0 0 1-5.5 5.5h-9A5.5 5.5 0 0 1 2 16.5v-9A5.5 5.5 0 0 1 7.5 2Zm0 2A3.5 3.5 0 0 0 4 7.5v9A3.5 3.5 0 0 0 7.5 20h9a3.5 3.5 0 0 0 3.5-3.5v-9A3.5 3.5 0 0 0 16.5 4h-9ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm5.25-3.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Z"
      />
    </svg>
  )
}

export function BrandWhatsAppIcon({ className = 'w-7 h-7' }: SvgIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2a10 10 0 0 0-8.66 14.99L2 22l5.15-1.31A10 10 0 1 0 12 2Zm5.14 14.12c-.22.61-1.27 1.17-1.76 1.24-.47.07-1.06.1-1.71-.11-.4-.13-.91-.3-1.57-.58-2.76-1.19-4.56-3.98-4.7-4.16-.14-.18-1.12-1.49-1.12-2.84 0-1.35.71-2.01.96-2.29.25-.28.55-.35.73-.35h.53c.17 0 .4-.06.62.47.22.54.76 1.87.83 2 .07.14.11.3.02.48-.09.18-.14.3-.27.46-.14.16-.29.36-.41.48-.14.14-.28.29-.12.56.16.28.72 1.18 1.54 1.91 1.06.95 1.95 1.24 2.23 1.38.28.14.44.12.6-.07.16-.18.7-.82.89-1.1.18-.28.37-.23.62-.14.25.09 1.61.76 1.88.9.28.14.46.21.53.32.07.12.07.68-.15 1.29Z"
      />
    </svg>
  )
}

export function BrandMetaIcon({ className = 'w-7 h-7' }: SvgIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M6.9 6.5c-2.6 0-4.9 2.4-4.9 5.9 0 3.1 1.8 5.1 4.1 5.1 1.9 0 3.3-1.2 4.8-3.5l1.1-1.7 1.1 1.7c1.5 2.3 2.9 3.5 4.8 3.5 2.3 0 4.1-2 4.1-5.1 0-3.5-2.3-5.9-4.9-5.9-1.9 0-3.5 1.1-5.1 3.3-1.6-2.2-3.2-3.3-5.1-3.3Zm0 2.3c1.2 0 2.3.8 3.7 2.8l.4.6-.4.6c-1.3 2-2.4 2.9-3.7 2.9-1.3 0-2.4-1.2-2.4-3.3 0-2.2 1.1-3.6 2.4-3.6Zm10.2 0c1.3 0 2.4 1.4 2.4 3.6 0 2.1-1.1 3.3-2.4 3.3-1.3 0-2.4-.9-3.7-2.9l-.4-.6.4-.6c1.4-2 2.5-2.8 3.7-2.8Z" />
    </svg>
  )
}

export interface SubboardIconEntry {
  key: string
  label: string
  searchText: string
  isBrand?: boolean
}

const BRAND_ICON_ENTRIES: SubboardIconEntry[] = [
  {
    key: 'brand-youtube',
    label: 'YouTube',
    searchText: 'youtube yt video ads canal streaming play',
    isBrand: true,
  },
  {
    key: 'brand-funnel',
    label: 'Funil',
    searchText: 'funil funnel marketing vendas conversao ads filtro',
    isBrand: true,
  },
  {
    key: 'brand-instagram',
    label: 'Instagram',
    searchText: 'instagram insta ig reels stories foto social',
    isBrand: true,
  },
  {
    key: 'brand-tiktok',
    label: 'TikTok',
    searchText: 'tiktok shorts reels video social musica',
    isBrand: true,
  },
  {
    key: 'brand-whatsapp',
    label: 'WhatsApp',
    searchText: 'whatsapp zap wpp mensagem chat contato',
    isBrand: true,
  },
  {
    key: 'brand-meta',
    label: 'Meta',
    searchText: 'meta facebook fb ads trafego social',
    isBrand: true,
  },
]

const PORTUGUESE_ALIASES: Record<string, string> = {
  Youtube: 'youtube video canal streaming',
  Video: 'video filme gravacao camera youtube',
  Film: 'filme video cinema youtube',
  Clapperboard: 'video filme producao cinema',
  Play: 'play midia video tocar audio',
  Tv: 'tv televisao tela video',
  Filter: 'funil filtro funnel marketing',
  Megaphone: 'ads anuncio megafone marketing campanha',
  DollarSign: 'dinheiro dolar preco receita vendas lucro',
  CircleDollarSign: 'dinheiro moeda receita vendas',
  Banknote: 'dinheiro nota pagamento',
  Wallet: 'carteira dinheiro financas',
  CreditCard: 'cartao credito pagamento checkout',
  ShoppingBag: 'loja sacola compras ecommerce',
  ShoppingCart: 'loja carrinho compras ecommerce',
  Store: 'loja comercio ecommerce',
  Lightbulb: 'ideia lampada insight criatividade',
  Sparkles: 'ideias brilho magia ia criatividade',
  Flame: 'fogo destaque viral quente',
  Folder: 'pasta arquivo diretorio',
  FolderKanban: 'pasta projeto kanban board',
  FolderOpen: 'pasta aberta arquivo',
  Layers: 'camadas estrutura design',
  Code: 'codigo programacao dev script',
  Code2: 'codigo programacao dev',
  Terminal: 'codigo terminal dev console',
  Music: 'musica audio som spotify',
  Headphones: 'musica fone audio podcast spotify',
  Mic: 'microfone audio podcast voz',
  Image: 'foto imagem galeria design',
  Images: 'fotos imagens galeria',
  Camera: 'camera foto fotografia',
  Calendar: 'calendario agenda data evento cronograma',
  Clock: 'relogio tempo prazo horario',
  Book: 'livro leitura guia manual',
  BookOpen: 'livro aberto estudo curso',
  GraduationCap: 'curso aula educacao mentoria',
  Star: 'estrela favorito destaque avaliacao',
  Heart: 'coracao amor curtida saude',
  Target: 'alvo meta objetivo foco',
  Rocket: 'foguete lancamento startup crescimento',
  Users: 'usuarios equipe clientes pessoas time',
  User: 'usuario pessoa perfil cliente',
  BarChart: 'grafico barras metricas analytics dados',
  BarChart2: 'grafico barras metricas analytics',
  BarChart3: 'grafico barras metricas analytics',
  LineChart: 'grafico linha crescimento metricas',
  TrendingUp: 'grafico crescimento tendencia vendas',
  PieChart: 'grafico pizza dados analytics',
  Briefcase: 'projeto negocio trabalho empresa',
  Globe: 'site web mundo internet dominio',
  Link: 'link url conexao',
  Mail: 'email correio newsletter',
  MessageSquare: 'mensagem chat comentario',
  Send: 'enviar disparo campanha',
  Palette: 'paleta cor design arte',
  PenTool: 'design caneta vetor arte',
  Award: 'premio conquista trofeu',
  Trophy: 'trofeu premio vencedor',
  Zap: 'raio rapido automacao energia',
  Lock: 'cadeado seguranca privado',
  Shield: 'escudo seguranca protecao',
  CheckSquare: 'tarefa checklist lista',
  FileText: 'documento texto nota copy',
  Search: 'busca pesquisa lupa seo',
}

const POPULAR_LUCIDE_KEYS = [
  'FolderKanban',
  'Layers',
  'Sparkles',
  'Target',
  'Play',
  'Flame',
  'Briefcase',
  'Rocket',
  'Megaphone',
  'Filter',
  'Video',
  'TrendingUp',
  'Users',
  'ShoppingBag',
  'DollarSign',
  'Lightbulb',
  'Code',
  'Calendar',
  'Camera',
  'Heart',
  'Star',
  'Music',
  'BookOpen',
  'BarChart3',
  'Globe',
  'Mail',
  'MessageSquare',
  'Palette',
  'Zap',
  'Award',
  'FileText',
  'Search',
  'ShoppingCart',
  'Headphones',
  'Mic',
  'Image',
  'CheckSquare',
  'Lock',
  'Shield',
  'Clock',
  'Send',
  'Link',
]

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function splitCamelCase(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase()
}

const LUCIDE_MAP = icons as Record<string, LucideIcon>

let cachedAllIcons: SubboardIconEntry[] | null = null

function getAllIconEntries(): SubboardIconEntry[] {
  if (cachedAllIcons) return cachedAllIcons

  const lucideNames = Object.keys(LUCIDE_MAP)
  const lucideEntries: SubboardIconEntry[] = lucideNames.map((name) => {
    const spaced = splitCamelCase(name)
    const alias = PORTUGUESE_ALIASES[name] ?? ''
    return {
      key: name,
      label: name,
      searchText: normalizeSearch(`${name} ${spaced} ${alias}`),
    }
  })

  cachedAllIcons = [...BRAND_ICON_ENTRIES, ...lucideEntries]
  return cachedAllIcons
}

const DEFAULT_ICON_ENTRIES: SubboardIconEntry[] = (() => {
  const popular = POPULAR_LUCIDE_KEYS.filter((k) => Boolean(LUCIDE_MAP[k])).map(
    (name) => ({
      key: name,
      label: name,
      searchText: normalizeSearch(
        `${name} ${splitCamelCase(name)} ${PORTUGUESE_ALIASES[name] ?? ''}`,
      ),
    }),
  )
  return [...BRAND_ICON_ENTRIES, ...popular].slice(0, 48)
})()

export function searchSubboardIcons(
  query: string,
  limit = 48,
): SubboardIconEntry[] {
  const normalized = normalizeSearch(query)
  if (!normalized) {
    return DEFAULT_ICON_ENTRIES.slice(0, limit)
  }

  const terms = normalized.split(/\s+/).filter(Boolean)
  const all = getAllIconEntries()
  const matches: SubboardIconEntry[] = []

  for (const entry of all) {
    if (terms.every((t) => entry.searchText.includes(t))) {
      matches.push(entry)
      if (matches.length >= limit) break
    }
  }

  return matches
}

function getInitials(title: string): string {
  const words = title.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return 'NB'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return `${words[0][0]}${words[1][0]}`.toUpperCase()
}

export function renderSubboardIcon(
  iconKey: string | undefined,
  title: string,
  className = 'w-7 h-7 text-white drop-shadow-sm',
): ReactNode {
  switch (iconKey) {
    case 'initials':
      return (
        <span className="text-[20px] font-bold tracking-tight text-white select-none drop-shadow-sm">
          {getInitials(title)}
        </span>
      )
    case 'brand-youtube':
      return <BrandYouTubeIcon className={className} />
    case 'brand-funnel':
      return <BrandFunnelIcon className={className} />
    case 'brand-tiktok':
      return <BrandTikTokIcon className={className} />
    case 'brand-instagram':
      return <BrandInstagramIcon className={className} />
    case 'brand-whatsapp':
      return <BrandWhatsAppIcon className={className} />
    case 'brand-meta':
      return <BrandMetaIcon className={className} />
    case 'layers':
      return <Layers className={className} />
    case 'sparkles':
      return <Sparkles className={className} />
    case 'target':
      return <Target className={className} />
    case 'play':
      return <Play className={`${className} fill-white/20`} />
    case 'flame':
      return <Flame className={className} />
    case 'briefcase':
      return <Briefcase className={className} />
    case 'folder':
    case undefined:
      return <FolderKanban className={className} />
    default: {
      const LucideComponent = LUCIDE_MAP[iconKey]
      if (LucideComponent) {
        return <LucideComponent className={className} />
      }
      return <FolderKanban className={className} />
    }
  }
}
