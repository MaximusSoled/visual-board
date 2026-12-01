import { MarkerType } from '@xyflow/react'
import type { BoardEdge, BoardNode, NoteAccentColor } from '../types/board'

export interface BoardTemplateDefinition {
  id: string
  title: string
  description: string
  category: string
  accent: NoteAccentColor
  icon: 'sparkles' | 'play' | 'target' | 'flame' | 'layers'
  buildNodes: () => BoardNode[]
  buildEdges?: (nodes: BoardNode[]) => BoardEdge[]
}

export const BOARD_TEMPLATES: BoardTemplateDefinition[] = [
  {
    id: 'moodboard-criativo',
    title: 'Moodboard Criativo',
    description:
      'Paleta de cores, notas de direção de arte, referências visuais e checklist de entrega.',
    category: 'Design & Branding',
    accent: 'rose',
    icon: 'sparkles',
    buildNodes: () => [
      {
        id: `note-${crypto.randomUUID()}`,
        type: 'note',
        position: { x: 80, y: 100 },
        dragHandle: '.note-drag-handle',
        data: {
          title: 'Conceito & Atmosfera',
          body: '# Direção Visual\n- Estética editorial escura\n- Contraste alto com tipografia limpa\n- Texturas sutis e luz difusa',
          accent: 'rose',
        },
      },
      {
        id: `swatch-${crypto.randomUUID()}`,
        type: 'swatch',
        position: { x: 400, y: 100 },
        dragHandle: '.note-drag-handle',
        data: { color: '#6366F1', label: 'Primary Accent' },
      },
      {
        id: `swatch-${crypto.randomUUID()}`,
        type: 'swatch',
        position: { x: 600, y: 100 },
        dragHandle: '.note-drag-handle',
        data: { color: '#F43F5E', label: 'Highlight Rose' },
      },
      {
        id: `swatch-${crypto.randomUUID()}`,
        type: 'swatch',
        position: { x: 800, y: 100 },
        dragHandle: '.note-drag-handle',
        data: { color: '#0A0A0C', label: 'Canvas Base' },
      },
      {
        id: `todo-${crypto.randomUUID()}`,
        type: 'todo',
        position: { x: 400, y: 340 },
        dragHandle: '.note-drag-handle',
        data: {
          title: 'Checklist do Moodboard',
          accent: 'indigo',
          items: [
            { id: crypto.randomUUID(), text: 'Definir paleta principal', done: true },
            { id: crypto.randomUUID(), text: 'Selecionar 6 referências visuais', done: false },
            { id: crypto.randomUUID(), text: 'Aprovar tipografia com cliente', done: false },
          ],
        },
      },
    ],
  },
  {
    id: 'roteiro-video',
    title: 'Roteiro de Vídeo / YouTube',
    description:
      'Estrutura completa de gancho, documento de roteiro, cenas em colunas e checklist de gravação.',
    category: 'Conteúdo & Vídeo',
    accent: 'amber',
    icon: 'play',
    buildNodes: () => [
      {
        id: `doc-${crypto.randomUUID()}`,
        type: 'document',
        position: { x: 80, y: 100 },
        dragHandle: '.note-drag-handle',
        data: {
          title: 'Roteiro Principal',
          accent: 'amber',
          content:
            '# Gancho (0:00 - 0:15)\nComece com a pergunta central que prende a atenção.\n\n# Desenvolvimento\n- Ponto 1: Contexto do problema\n- Ponto 2: Demonstração prática\n- Ponto 3: Resultado real\n\n# CTA Final\nConvide para comentar e se inscrever.',
        },
      },
      {
        id: `column-${crypto.randomUUID()}`,
        type: 'column',
        position: { x: 380, y: 100 },
        dragHandle: '.note-drag-handle',
        data: {
          title: 'Estrutura de Cenas',
          accent: 'indigo',
          items: [
            {
              id: crypto.randomUUID(),
              title: 'Cena 01 — Hook',
              body: 'Câmera fechada + legenda dinâmica nos primeiros 3s.',
              accent: 'rose',
            },
            {
              id: crypto.randomUUID(),
              title: 'Cena 02 — B-Roll',
              body: 'Captura de tela mostrando o fluxo completo.',
              accent: 'indigo',
            },
          ],
        },
      },
      {
        id: `todo-${crypto.randomUUID()}`,
        type: 'todo',
        position: { x: 720, y: 100 },
        dragHandle: '.note-drag-handle',
        data: {
          title: 'Pré-produção',
          accent: 'emerald',
          items: [
            { id: crypto.randomUUID(), text: 'Testar microfone e iluminação', done: false },
            { id: crypto.randomUUID(), text: 'Separar B-rolls e trilha', done: false },
            { id: crypto.randomUUID(), text: 'Criar 2 opções de thumbnail', done: false },
          ],
        },
      },
    ],
  },
  {
    id: 'planejamento-semanal',
    title: 'Planejamento Semanal',
    description:
      'Colunas de Segunda a Sexta, prioridades da semana e metas rápidas.',
    category: 'Produtividade',
    accent: 'emerald',
    icon: 'target',
    buildNodes: () => [
      {
        id: `column-${crypto.randomUUID()}`,
        type: 'column',
        position: { x: 80, y: 100 },
        dragHandle: '.note-drag-handle',
        data: {
          title: 'Prioridades da Semana',
          accent: 'emerald',
          items: [
            {
              id: crypto.randomUUID(),
              title: 'Entrega Principal',
              body: 'Finalizar apresentação e revisar métricas.',
              accent: 'emerald',
            },
            {
              id: crypto.randomUUID(),
              title: 'Reunião de Alinhamento',
              body: 'Quarta-feira às 10h com o time.',
              accent: 'indigo',
            },
          ],
        },
      },
      {
        id: `column-${crypto.randomUUID()}`,
        type: 'column',
        position: { x: 420, y: 100 },
        dragHandle: '.note-drag-handle',
        data: {
          title: 'Em Andamento',
          accent: 'amber',
          items: [
            {
              id: crypto.randomUUID(),
              title: 'Revisar backlog',
              body: 'Priorizar demandas de maior impacto.',
              accent: 'amber',
            },
          ],
        },
      },
      {
        id: `todo-${crypto.randomUUID()}`,
        type: 'todo',
        position: { x: 760, y: 100 },
        dragHandle: '.note-drag-handle',
        data: {
          title: 'Hábitos & Check-in',
          accent: 'neutral',
          items: [
            { id: crypto.randomUUID(), text: 'Inbox zero na sexta-feira', done: false },
            { id: crypto.randomUUID(), text: 'Revisar metas do mês', done: false },
          ],
        },
      },
    ],
  },
  {
    id: 'funil-marketing',
    title: 'Funil de Marketing',
    description:
      'Topo, meio e fundo de funil organizados em colunas com notas de copy e métricas.',
    category: 'Marketing & Growth',
    accent: 'indigo',
    icon: 'flame',
    buildNodes: () => [
      {
        id: `column-${crypto.randomUUID()}`,
        type: 'column',
        position: { x: 80, y: 100 },
        dragHandle: '.note-drag-handle',
        data: {
          title: 'Topo de Funil (Atração)',
          accent: 'indigo',
          items: [
            {
              id: crypto.randomUUID(),
              title: 'Reels & Shorts',
              body: 'Conteúdos curtos de descoberta e dor do público.',
              accent: 'indigo',
            },
            {
              id: crypto.randomUUID(),
              title: 'Meta Ads — Tráfego Frio',
              body: '3 criativos em teste A/B.',
              accent: 'neutral',
            },
          ],
        },
      },
      {
        id: `column-${crypto.randomUUID()}`,
        type: 'column',
        position: { x: 420, y: 100 },
        dragHandle: '.note-drag-handle',
        data: {
          title: 'Meio de Funil (Consideração)',
          accent: 'amber',
          items: [
            {
              id: crypto.randomUUID(),
              title: 'Lead Magnet / Diagnóstico',
              body: 'Captura de WhatsApp e e-mail.',
              accent: 'amber',
            },
          ],
        },
      },
      {
        id: `column-${crypto.randomUUID()}`,
        type: 'column',
        position: { x: 760, y: 100 },
        dragHandle: '.note-drag-handle',
        data: {
          title: 'Fundo de Funil (Conversão)',
          accent: 'emerald',
          items: [
            {
              id: crypto.randomUUID(),
              title: 'Landing Page + Oferta',
              body: 'Prova social + garantia + CTA direto.',
              accent: 'emerald',
            },
          ],
        },
      },
    ],
  },
  {
    id: 'pesquisa-referencias',
    title: 'Pesquisa & Referências',
    description:
      'Espaço para consolidar links, documentos de síntese, comentários e próximos passos.',
    category: 'Estratégia & Pesquisa',
    accent: 'neutral',
    icon: 'layers',
    buildNodes: () => [
      {
        id: `doc-${crypto.randomUUID()}`,
        type: 'document',
        position: { x: 80, y: 100 },
        dragHandle: '.note-drag-handle',
        data: {
          title: 'Síntese da Pesquisa',
          accent: 'indigo',
          content:
            '# Objetivo\nMapear benchmarks, padrões de mercado e oportunidades.\n\n# Principais Insights\n- Insight 1\n- Insight 2',
        },
      },
      {
        id: `link-${crypto.randomUUID()}`,
        type: 'link',
        position: { x: 380, y: 100 },
        dragHandle: '.note-drag-handle',
        data: {
          url: 'https://dribbble.com',
          title: 'Referência de Interface',
          description: 'Inspiração de layout e hierarquia visual.',
          accent: 'neutral',
        },
      },
      {
        id: `comment-${crypto.randomUUID()}`,
        type: 'comment',
        position: { x: 380, y: 290 },
        dragHandle: '.note-drag-handle',
        data: {
          author: 'Equipe',
          text: 'Validar essas referências antes da sprint de design.',
          resolved: false,
        },
      },
    ],
  },
  {
    id: 'funil-concorrente',
    title: 'Funil de Concorrente (Ads → Obrigado)',
    description:
      'Mapeamento completo de funil com 5 etapas conectadas: Anúncio, Presell/Quiz, LP/VSL, Checkout e Upsell.',
    category: 'Funil & Tráfego',
    accent: 'emerald',
    icon: 'flame',
    buildNodes: () => [
      {
        id: `link-${crypto.randomUUID()}`,
        type: 'link',
        position: { x: 40, y: 120 },
        dragHandle: '.note-drag-handle',
        data: {
          url: 'https://facebook.com/ads/library',
          title: 'Meta / YouTube Ad',
          description: 'Cole a URL do vídeo (YouTube/Vimeo/MP4) ou arraste o print do criativo.',
          accent: 'indigo',
          funnelStage: 'ad',
        },
      },
      {
        id: `link-${crypto.randomUUID()}`,
        type: 'link',
        position: { x: 380, y: 120 },
        dragHandle: '.note-drag-handle',
        data: {
          url: 'https://exemplo.com/quiz',
          title: 'Presell / Quiz',
          description: 'Arraste ou cole (Ctrl+V) todas as telas do Quiz aqui para navegar passo a passo.',
          accent: 'amber',
          funnelStage: 'presell',
        },
      },
      {
        id: `link-${crypto.randomUUID()}`,
        type: 'link',
        position: { x: 720, y: 120 },
        dragHandle: '.note-drag-handle',
        data: {
          url: 'https://exemplo.com/vsl',
          title: 'LP / VSL',
          description: 'Cole a URL da VSL (YouTube/Vimeo/MP4) ou anexe o print completo da landing page.',
          accent: 'indigo',
          funnelStage: 'vsl',
          price: 'R$ 97',
        },
      },
      {
        id: `link-${crypto.randomUUID()}`,
        type: 'link',
        position: { x: 1060, y: 120 },
        dragHandle: '.note-drag-handle',
        data: {
          url: 'https://exemplo.com/checkout',
          title: 'Checkout + Order Bump',
          description: 'Arraste ou cole o print do checkout, escassez, garantia e oferta de order bump.',
          accent: 'emerald',
          funnelStage: 'checkout',
          price: 'R$ 97 + R$ 37',
        },
      },
      {
        id: `link-${crypto.randomUUID()}`,
        type: 'link',
        position: { x: 1400, y: 120 },
        dragHandle: '.note-drag-handle',
        data: {
          url: 'https://exemplo.com/oto',
          title: 'Upsell (OTO) & Obrigado',
          description: 'Anexe os prints da oferta de 1 clique (OTO), downsell e página de Obrigado.',
          accent: 'rose',
          funnelStage: 'upsell',
          price: 'R$ 197',
        },
      },
    ],
    buildEdges: (nodes) => {
      if (nodes.length < 5) return []
      const labels = ['CTR / Clique', 'Qualificado', 'CTA Oferta', 'Conversão']
      return nodes.slice(0, 4).map((node, index) => ({
        id: `edge-${crypto.randomUUID()}`,
        source: node.id,
        target: nodes[index + 1]!.id,
        sourceHandle: 'right',
        targetHandle: 'left',
        type: 'labeled',
        markerEnd: { type: MarkerType.ArrowClosed, color: '#52525B' },
        data: {
          label: labels[index],
          color: index === 3 ? '#10B981' : undefined,
          dashed: false,
        },
      }))
    },
  },
]
