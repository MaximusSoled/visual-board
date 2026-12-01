import Dexie, { type EntityTable } from 'dexie'
import type {
  BoardBreakdownCount,
  BoardEdge,
  BoardEdgeData,
  BoardEdgeRecord,
  BoardNode,
  BoardNodeData,
  BoardNodeRecord,
  BoardRecord,
  ColumnItem,
  DrawingRecord,
  FunnelStage,
  NoteAccentColor,
  NoteNodeData,
  SearchResultItem,
  TodoItem,
  TrashRecord,
  UnsortedRecord,
  WorkspaceBackupPayload,
} from '../types/board'

export const ROOT_BOARD_ID = 'root'

export type { BoardEdgeRecord, BoardNodeRecord, BoardRecord }

class VisualBoardDB extends Dexie {
  boards!: EntityTable<BoardRecord, 'id'>
  nodes!: EntityTable<BoardNodeRecord, 'id'>
  edges!: EntityTable<BoardEdgeRecord, 'id'>
  drawings!: EntityTable<DrawingRecord, 'id'>
  trash!: EntityTable<TrashRecord, 'id'>
  unsorted!: EntityTable<UnsortedRecord, 'id'>

  constructor() {
    super('VisualBoardDB')
    this.version(1).stores({
      boards: 'id, parentId, updatedAt',
      nodes: 'id, boardId, updatedAt',
      edges: 'id, boardId, source, target',
    })
    this.version(2).stores({
      boards: 'id, parentId, updatedAt',
      nodes: 'id, boardId, updatedAt',
      edges: 'id, boardId, source, target',
      drawings: 'id, boardId, updatedAt',
      trash: 'id, deletedAt',
      unsorted: 'id, createdAt',
    })
  }
}

export const db = new VisualBoardDB()

let seedInFlight: Promise<void> | null = null

export async function ensureRootBoardSeeded(): Promise<void> {
  if (seedInFlight) return seedInFlight

  seedInFlight = (async () => {
    await db.transaction('rw', db.boards, db.nodes, db.edges, async () => {
      const boardCount = await db.boards.count()
      if (boardCount > 0) return

      const now = Date.now()

      const rootBoard: BoardRecord = {
        id: ROOT_BOARD_ID,
        title: 'Home',
        parentId: null,
        createdAt: now,
        updatedAt: now,
      }

      const seedNodes: BoardNodeRecord[] = [
        {
          id: 'welcome-1',
          boardId: ROOT_BOARD_ID,
          type: 'note',
          position: { x: 120, y: 140 },
          data: {
            title: 'Bem-vindo ao seu Workspace',
            body: 'Este é um canvas espacial infinito para organizar ideias, referências e fluxos.\n\nTudo o que você cria e edita aqui é salvo automaticamente no navegador via IndexedDB.',
            accent: 'indigo',
          } satisfies NoteNodeData,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'welcome-2',
          boardId: ROOT_BOARD_ID,
          type: 'note',
          position: { x: 460, y: 100 },
          data: {
            title: 'Ideias & Referências',
            body: '• Clique no título ou no corpo para editar inline\n• Use os pontos coloridos no topo para categorizar notas\n• Passe o mouse nas bordas para conectar cartões',
            accent: 'emerald',
          } satisfies NoteNodeData,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'welcome-3',
          boardId: ROOT_BOARD_ID,
          type: 'note',
          position: { x: 460, y: 340 },
          data: {
            title: 'Dica: Arraste, conecte ou use atalhos',
            body: 'Pressione N para Nota, B para Sub-board ou C para Coluna a qualquer momento fora de um campo de texto.\n\nUse Scroll para zoom e arraste o fundo para navegar.',
            accent: 'amber',
          } satisfies NoteNodeData,
          createdAt: now,
          updatedAt: now,
        },
      ]

      const seedEdges: BoardEdgeRecord[] = [
        {
          id: 'edge-welcome-1-2',
          boardId: ROOT_BOARD_ID,
          source: 'welcome-1',
          target: 'welcome-2',
          sourceHandle: 'right',
          targetHandle: 'left',
          type: 'smoothstep',
          data: {},
        },
      ]

      await db.boards.put(rootBoard)
      await db.nodes.bulkPut(seedNodes)
      await db.edges.bulkPut(seedEdges)
    })
  })().finally(() => {
    seedInFlight = null
  })

  return seedInFlight
}

function isValidAccent(value: unknown): value is NoteAccentColor {
  return (
    value === 'neutral' ||
    value === 'indigo' ||
    value === 'emerald' ||
    value === 'amber' ||
    value === 'rose'
  )
}

function sanitizeColumnItems(raw: unknown): ColumnItem[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: typeof item.id === 'string' ? item.id : crypto.randomUUID(),
      title: typeof item.title === 'string' ? item.title : '',
      body: typeof item.body === 'string' ? item.body : '',
      accent: isValidAccent(item.accent) ? item.accent : 'neutral',
    }))
}

function sanitizeTodoItems(raw: unknown): TodoItem[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: typeof item.id === 'string' ? item.id : crypto.randomUUID(),
      text: typeof item.text === 'string' ? item.text : '',
      done: Boolean(item.done),
    }))
}

function isValidFunnelStage(value: unknown): value is FunnelStage {
  return (
    value === 'ad' ||
    value === 'presell' ||
    value === 'vsl' ||
    value === 'checkout' ||
    value === 'upsell' ||
    value === 'thankyou'
  )
}

function sanitizeScreenshots(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const cleaned = raw.filter(
    (item): item is string => typeof item === 'string' && item.trim().length > 0,
  )
  return cleaned.length > 0 ? cleaned : undefined
}

export function toBoardNode(record: BoardNodeRecord): BoardNode {
  const accent = isValidAccent(record.data.accent) ? record.data.accent : 'neutral'
  const title = typeof record.data.title === 'string' ? record.data.title : ''

  if (record.type === 'subboard') {
    return {
      id: record.id,
      type: 'subboard',
      position: record.position,
      dragHandle: '.note-drag-handle',
      data: {
        title,
        targetBoardId:
          typeof record.data.targetBoardId === 'string' ? record.data.targetBoardId : '',
        accent,
        icon: typeof record.data.icon === 'string' ? record.data.icon : undefined,
        color: typeof record.data.color === 'string' ? record.data.color : undefined,
      },
    }
  }

  if (record.type === 'column') {
    return {
      id: record.id,
      type: 'column',
      position: record.position,
      dragHandle: '.note-drag-handle',
      data: {
        title,
        accent,
        items: sanitizeColumnItems(record.data.items),
      },
    }
  }

  if (record.type === 'image') {
    return {
      id: record.id,
      type: 'image',
      position: record.position,
      dragHandle: '.note-drag-handle',
      data: {
        src: typeof record.data.src === 'string' ? record.data.src : '',
        caption: typeof record.data.caption === 'string' ? record.data.caption : '',
        fileName: typeof record.data.fileName === 'string' ? record.data.fileName : undefined,
        width: typeof record.data.width === 'number' ? record.data.width : undefined,
      },
    }
  }

  if (record.type === 'link') {
    const screenshots = sanitizeScreenshots(record.data.screenshots)
    const mobileScreenshots = sanitizeScreenshots(record.data.mobileScreenshots)
    const rawStatus = record.data.captureStatus
    const captureStatus =
      rawStatus === 'done' || rawStatus === 'error' || rawStatus === 'idle'
        ? rawStatus
        : undefined
    return {
      id: record.id,
      type: 'link',
      position: record.position,
      dragHandle: '.note-drag-handle',
      data: {
        url: typeof record.data.url === 'string' ? record.data.url : '',
        title,
        description:
          typeof record.data.description === 'string' ? record.data.description : '',
        accent,
        funnelStage: isValidFunnelStage(record.data.funnelStage)
          ? record.data.funnelStage
          : undefined,
        price: typeof record.data.price === 'string' ? record.data.price : undefined,
        checkoutProduct:
          typeof record.data.checkoutProduct === 'string'
            ? record.data.checkoutProduct
            : undefined,
        checkoutPrice:
          typeof record.data.checkoutPrice === 'string'
            ? record.data.checkoutPrice
            : undefined,
        orderBumpName:
          typeof record.data.orderBumpName === 'string'
            ? record.data.orderBumpName
            : undefined,
        orderBumpPrice:
          typeof record.data.orderBumpPrice === 'string'
            ? record.data.orderBumpPrice
            : undefined,
        screenshots,
        mobileScreenshots,
        capturedVideoUrl:
          typeof record.data.capturedVideoUrl === 'string'
            ? record.data.capturedVideoUrl
            : undefined,
        capturedSnapshotUrl:
          typeof record.data.capturedSnapshotUrl === 'string'
            ? record.data.capturedSnapshotUrl
            : undefined,
        captureStatus,
        captureNote:
          typeof record.data.captureNote === 'string'
            ? record.data.captureNote
            : undefined,
        width: typeof record.data.width === 'number' ? record.data.width : undefined,
      },
    }
  }

  if (record.type === 'todo') {
    return {
      id: record.id,
      type: 'todo',
      position: record.position,
      dragHandle: '.note-drag-handle',
      data: {
        title,
        items: sanitizeTodoItems(record.data.items),
        accent,
      },
    }
  }

  if (record.type === 'document') {
    return {
      id: record.id,
      type: 'document',
      position: record.position,
      dragHandle: '.note-drag-handle',
      data: {
        title,
        content: typeof record.data.content === 'string' ? record.data.content : '',
        accent,
      },
    }
  }

  if (record.type === 'swatch') {
    return {
      id: record.id,
      type: 'swatch',
      position: record.position,
      dragHandle: '.note-drag-handle',
      data: {
        color: typeof record.data.color === 'string' ? record.data.color : '#6366F1',
        label: typeof record.data.label === 'string' ? record.data.label : '',
      },
    }
  }

  if (record.type === 'comment') {
    return {
      id: record.id,
      type: 'comment',
      position: record.position,
      dragHandle: '.note-drag-handle',
      data: {
        author: typeof record.data.author === 'string' ? record.data.author : 'Você',
        text: typeof record.data.text === 'string' ? record.data.text : '',
        resolved: Boolean(record.data.resolved),
      },
    }
  }

  if (record.type === 'file') {
    return {
      id: record.id,
      type: 'file',
      position: record.position,
      dragHandle: '.note-drag-handle',
      data: {
        name: typeof record.data.name === 'string' ? record.data.name : 'Arquivo',
        mimeType:
          typeof record.data.mimeType === 'string'
            ? record.data.mimeType
            : 'application/octet-stream',
        size: typeof record.data.size === 'number' ? record.data.size : 0,
        dataUrl: typeof record.data.dataUrl === 'string' ? record.data.dataUrl : '',
      },
    }
  }

  if (record.type === 'adcreative') {
    return {
      id: record.id,
      type: 'adcreative',
      position: record.position,
      dragHandle: '.note-drag-handle',
      data: {
        rank: typeof record.data.rank === 'number' ? record.data.rank : 1,
        advertiserName:
          typeof record.data.advertiserName === 'string'
            ? record.data.advertiserName
            : 'Anunciante',
        libraryId:
          typeof record.data.libraryId === 'string' ? record.data.libraryId : '',
        duplicateCount:
          typeof record.data.duplicateCount === 'number'
            ? record.data.duplicateCount
            : 1,
        daysOnline:
          typeof record.data.daysOnline === 'number' ? record.data.daysOnline : 0,
        startedAtText:
          typeof record.data.startedAtText === 'string'
            ? record.data.startedAtText
            : '',
        adText: typeof record.data.adText === 'string' ? record.data.adText : '',
        videoUrl: typeof record.data.videoUrl === 'string' ? record.data.videoUrl : '',
        fileName: typeof record.data.fileName === 'string' ? record.data.fileName : '',
        sourceLibraryUrl:
          typeof record.data.sourceLibraryUrl === 'string'
            ? record.data.sourceLibraryUrl
            : undefined,
        mediaType:
          record.data.mediaType === 'image' || record.data.mediaType === 'video'
            ? record.data.mediaType
            : undefined,
        imageUrl:
          typeof record.data.imageUrl === 'string'
            ? record.data.imageUrl
            : undefined,
        ctaUrl:
          typeof record.data.ctaUrl === 'string'
            ? record.data.ctaUrl
            : undefined,
      },
    }
  }

  return {
    id: record.id,
    type: 'note',
    position: record.position,
    dragHandle: '.note-drag-handle',
    data: {
      title,
      body: typeof record.data.body === 'string' ? record.data.body : '',
      accent,
    },
  }
}

async function migrateLegacySpySubboards(): Promise<void> {
  const legacyNodes = await db.nodes
    .filter(
      (n) =>
        n.type === 'subboard' &&
        typeof n.data?.title === 'string' &&
        n.data.title.startsWith('Spy: '),
    )
    .toArray()

  if (legacyNodes.length === 0) return

  const now = Date.now()
  await db.transaction('rw', db.nodes, db.boards, async () => {
    for (const node of legacyNodes) {
      const nextData = {
        ...node.data,
        title: 'Criativos',
        icon: 'brand-meta',
        color: '#1864AB',
        accent: 'indigo',
      }
      await db.nodes.update(node.id, { data: nextData, updatedAt: now })
      const targetId =
        typeof node.data?.targetBoardId === 'string'
          ? node.data.targetBoardId
          : undefined
      if (targetId) {
        await db.boards.update(targetId, { title: 'Criativos', updatedAt: now })
      }
    }
  })
}

const LINK_MIGRATION_FLAG = 'vb_migrated_link_cards_v1'

async function migrateLegacyLinkCards(): Promise<void> {
  try {
    if (localStorage.getItem(LINK_MIGRATION_FLAG) === '1') return
  } catch {
    return
  }

  const linkNodes = await db.nodes.filter((n) => n.type === 'link').toArray()
  const now = Date.now()

  await db.transaction('rw', db.nodes, async () => {
    for (const node of linkNodes) {
      const nextData = { ...node.data }
      let changed = false

      if (
        node.data?.captureStatus === 'done' &&
        typeof node.data?.description === 'string' &&
        node.data.description.trim().length > 0
      ) {
        nextData.description = ''
        changed = true
      }

      const titleLower =
        typeof node.data?.title === 'string' ? node.data.title.toLowerCase() : ''
      const urlLower =
        typeof node.data?.url === 'string' ? node.data.url.toLowerCase() : ''
      if (
        !node.data?.funnelStage &&
        (titleLower.includes('checkout') || urlLower.includes('checkout'))
      ) {
        nextData.funnelStage = 'checkout'
        changed = true
      }

      if (changed) {
        await db.nodes.update(node.id, { data: nextData, updatedAt: now })
      }
    }
  })

  try {
    localStorage.setItem(LINK_MIGRATION_FLAG, '1')
  } catch {
    // Ignore storage errors
  }
}

const METASTATUS_MIGRATION_FLAG = 'vb_migrated_metastatus_v1'

async function migrateLegacyMetastatusNodes(): Promise<void> {
  try {
    if (localStorage.getItem(METASTATUS_MIGRATION_FLAG) === '1') return
  } catch {
    return
  }

  const junkNodes = await db.nodes
    .filter((n) => {
      const url = typeof n.data?.url === 'string' ? n.data.url.toLowerCase() : ''
      const title =
        typeof n.data?.title === 'string' ? n.data.title.toLowerCase() : ''
      const body =
        typeof n.data?.body === 'string' ? n.data.body.toLowerCase() : ''
      return (
        url.includes('metastatus.com') ||
        title.includes('metastatus.com') ||
        body.includes('metastatus.com')
      )
    })
    .toArray()

  if (junkNodes.length > 0) {
    const junkIds = junkNodes.map((n) => n.id)
    const junkSet = new Set(junkIds)
    await db.transaction('rw', db.nodes, db.edges, async () => {
      await db.nodes.bulkDelete(junkIds)
      const badEdges = await db.edges
        .filter((e) => junkSet.has(e.source) || junkSet.has(e.target))
        .toArray()
      if (badEdges.length > 0) {
        await db.edges.bulkDelete(badEdges.map((e) => e.id))
      }
    })
  }

  try {
    localStorage.setItem(METASTATUS_MIGRATION_FLAG, '1')
  } catch {
    // Ignore storage errors
  }
}

export async function loadBoard(boardId: string): Promise<{
  board: BoardRecord | undefined
  nodes: BoardNode[]
  edges: BoardEdge[]
  drawings: DrawingRecord[]
}> {
  if (boardId === ROOT_BOARD_ID) {
    await ensureRootBoardSeeded()
    await migrateLegacySpySubboards()
    await migrateLegacyLinkCards()
    await migrateLegacyMetastatusNodes()
  }

  const [board, nodeRecords, edgeRecords, drawingRecords] = await Promise.all([
    db.boards.get(boardId),
    db.nodes.where('boardId').equals(boardId).toArray(),
    db.edges.where('boardId').equals(boardId).toArray(),
    db.drawings.where('boardId').equals(boardId).toArray(),
  ])

  const nodes: BoardNode[] = nodeRecords.map(toBoardNode)

  const edges: BoardEdge[] = edgeRecords.map((record) => ({
    id: record.id,
    source: record.source,
    target: record.target,
    sourceHandle: record.sourceHandle ?? undefined,
    targetHandle: record.targetHandle ?? undefined,
    type: record.type === 'smoothstep' || !record.type ? 'labeled' : record.type,
    data: record.data as BoardEdgeData,
  }))

  const drawings = drawingRecords.sort((a, b) => a.createdAt - b.createdAt)

  return { board, nodes, edges, drawings }
}

export async function getBoardById(
  boardId: string,
): Promise<BoardRecord | undefined> {
  return db.boards.get(boardId)
}

export async function getBoardBreadcrumbs(boardId: string): Promise<BoardRecord[]> {
  const trail: BoardRecord[] = []
  const visited = new Set<string>()
  let currentId: string | null = boardId

  while (currentId && !visited.has(currentId)) {
    visited.add(currentId)
    const board: BoardRecord | undefined = await db.boards.get(currentId)
    if (!board) break
    trail.unshift(board)
    if (board.id === ROOT_BOARD_ID) break
    currentId = board.parentId
  }

  return trail
}

export async function createChildBoard(
  parentId: string,
  title: string,
): Promise<BoardRecord> {
  const now = Date.now()
  const record: BoardRecord = {
    id: `board-${crypto.randomUUID()}`,
    title: title.trim() || 'Novo Board',
    parentId,
    createdAt: now,
    updatedAt: now,
  }
  await db.boards.put(record)
  return record
}

export async function updateBoardTitle(
  boardId: string,
  title: string,
): Promise<void> {
  await db.boards.update(boardId, {
    title: title.trim() || 'Sem título',
    updatedAt: Date.now(),
  })
}

export async function getBoardItemCounts(
  boardIds: string[],
): Promise<Record<string, BoardBreakdownCount>> {
  const counts: Record<string, BoardBreakdownCount> = {}
  for (const id of boardIds) {
    counts[id] = { boards: 0, cards: 0 }
  }
  if (boardIds.length === 0) return counts

  const nodes = await db.nodes.where('boardId').anyOf(boardIds).toArray()
  for (const node of nodes) {
    const entry = counts[node.boardId] ?? { boards: 0, cards: 0 }
    if (node.type === 'subboard') {
      entry.boards += 1
    } else {
      entry.cards += 1
    }
    counts[node.boardId] = entry
  }
  return counts
}

export const getBoardBreakdownCounts = getBoardItemCounts

export async function deleteBoardRecursive(boardId: string): Promise<void> {
  if (!boardId || boardId === ROOT_BOARD_ID) return

  const boardsToDelete: string[] = []
  const queue: string[] = [boardId]
  const seen = new Set<string>()

  while (queue.length > 0) {
    const current = queue.shift()!
    if (seen.has(current)) continue
    seen.add(current)
    boardsToDelete.push(current)

    const children = await db.boards.where('parentId').equals(current).toArray()
    for (const child of children) {
      if (!seen.has(child.id)) {
        queue.push(child.id)
      }
    }
  }

  await db.transaction('rw', db.boards, db.nodes, db.edges, db.drawings, async () => {
    await db.nodes.where('boardId').anyOf(boardsToDelete).delete()
    await db.edges.where('boardId').anyOf(boardsToDelete).delete()
    await db.drawings.where('boardId').anyOf(boardsToDelete).delete()
    await db.boards.bulkDelete(boardsToDelete)
  })
}

export async function createNodeRecord(
  boardId: string,
  node: BoardNode,
): Promise<void> {
  const now = Date.now()
  await db.transaction('rw', db.nodes, db.boards, async () => {
    await db.nodes.put({
      id: node.id,
      boardId,
      type: node.type ?? 'note',
      position: node.position,
      data: { ...node.data } as Record<string, unknown>,
      createdAt: now,
      updatedAt: now,
    })
    await db.boards.update(boardId, { updatedAt: now })
  })
}

export async function updateNodePositionRecord(
  id: string,
  position: { x: number; y: number },
): Promise<void> {
  await db.nodes.update(id, {
    position,
    updatedAt: Date.now(),
  })
}

export async function updateNodeDataRecord(
  id: string,
  data: BoardNodeData,
): Promise<void> {
  await db.nodes.update(id, {
    data: { ...data } as Record<string, unknown>,
    updatedAt: Date.now(),
  })
}

export async function moveNodeToBoard(
  nodeId: string,
  targetBoardId: string,
): Promise<void> {
  const now = Date.now()
  await db.transaction('rw', db.nodes, db.edges, db.boards, async () => {
    await db.nodes.update(nodeId, {
      boardId: targetBoardId,
      position: { x: 140, y: 140 },
      updatedAt: now,
    })

    const connectedBySource = await db.edges.where('source').equals(nodeId).primaryKeys()
    const connectedByTarget = await db.edges.where('target').equals(nodeId).primaryKeys()
    const edgeIdsToDelete = Array.from(
      new Set([...connectedBySource, ...connectedByTarget]),
    )
    if (edgeIdsToDelete.length > 0) {
      await db.edges.bulkDelete(edgeIdsToDelete)
    }

    await db.boards.update(targetBoardId, { updatedAt: now })
  })
}

export async function deleteNodeRecords(ids: string[]): Promise<void> {
  if (ids.length === 0) return
  await db.transaction('rw', db.nodes, db.edges, async () => {
    await db.nodes.bulkDelete(ids)
    const connectedBySource = await db.edges.where('source').anyOf(ids).primaryKeys()
    const connectedByTarget = await db.edges.where('target').anyOf(ids).primaryKeys()
    const edgeIdsToDelete = Array.from(
      new Set([...connectedBySource, ...connectedByTarget]),
    )
    if (edgeIdsToDelete.length > 0) {
      await db.edges.bulkDelete(edgeIdsToDelete)
    }
  })
}

export async function upsertEdgeRecord(
  boardId: string,
  edge: BoardEdge,
): Promise<void> {
  await db.edges.put({
    id: edge.id,
    boardId,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle ?? null,
    targetHandle: edge.targetHandle ?? null,
    type: edge.type ?? 'smoothstep',
    data: (edge.data as Record<string, unknown>) ?? {},
  })
}

export async function deleteEdgeRecords(ids: string[]): Promise<void> {
  if (ids.length === 0) return
  await db.edges.bulkDelete(ids)
}

export async function replaceBoardSnapshot(
  boardId: string,
  nodes: BoardNode[],
  edges: BoardEdge[],
): Promise<void> {
  const now = Date.now()
  await db.transaction('rw', db.nodes, db.edges, db.boards, async () => {
    await db.nodes.where('boardId').equals(boardId).delete()
    await db.edges.where('boardId').equals(boardId).delete()

    if (nodes.length > 0) {
      await db.nodes.bulkPut(
        nodes.map((node) => ({
          id: node.id,
          boardId,
          type: node.type ?? 'note',
          position: node.position,
          data: { ...node.data } as Record<string, unknown>,
          createdAt: now,
          updatedAt: now,
        })),
      )
    }

    if (edges.length > 0) {
      await db.edges.bulkPut(
        edges.map((edge) => ({
          id: edge.id,
          boardId,
          source: edge.source,
          target: edge.target,
          sourceHandle: edge.sourceHandle ?? null,
          targetHandle: edge.targetHandle ?? null,
          type: edge.type ?? 'labeled',
          data: (edge.data as Record<string, unknown>) ?? {},
        })),
      )
    }

    await db.boards.update(boardId, { updatedAt: now })
  })
}

// --- Drawings CRUD ---

export async function listDrawings(boardId: string): Promise<DrawingRecord[]> {
  const records = await db.drawings.where('boardId').equals(boardId).toArray()
  return records.sort((a, b) => a.createdAt - b.createdAt)
}

export async function createDrawingRecord(drawing: DrawingRecord): Promise<void> {
  await db.drawings.put(drawing)
}

export async function deleteDrawingRecord(id: string): Promise<void> {
  await db.drawings.delete(id)
}

export async function clearBoardDrawings(boardId: string): Promise<void> {
  await db.drawings.where('boardId').equals(boardId).delete()
}

// --- Trash CRUD ---

export async function moveToTrash(
  originalBoardId: string,
  node: BoardNode,
): Promise<TrashRecord> {
  const now = Date.now()
  const nodeRecord: BoardNodeRecord = {
    id: node.id,
    boardId: originalBoardId,
    type: node.type ?? 'note',
    position: node.position,
    data: { ...node.data } as Record<string, unknown>,
    createdAt: now,
    updatedAt: now,
  }
  const trashRecord: TrashRecord = {
    id: `trash-${crypto.randomUUID()}`,
    originalBoardId,
    node: nodeRecord,
    deletedAt: now,
  }
  await db.trash.put(trashRecord)
  return trashRecord
}

export async function listTrash(): Promise<TrashRecord[]> {
  return db.trash.orderBy('deletedAt').reverse().toArray()
}

export async function restoreFromTrash(
  trashId: string,
  targetBoardId: string,
): Promise<BoardNode | null> {
  const item = await db.trash.get(trashId)
  if (!item) return null

  const now = Date.now()
  const restoredRecord: BoardNodeRecord = {
    ...item.node,
    boardId: targetBoardId,
    updatedAt: now,
  }

  await db.transaction('rw', db.nodes, db.trash, db.boards, async () => {
    await db.nodes.put(restoredRecord)
    await db.trash.delete(trashId)
    await db.boards.update(targetBoardId, { updatedAt: now })
  })

  return toBoardNode(restoredRecord)
}

export async function deleteTrashItem(trashId: string): Promise<void> {
  const item = await db.trash.get(trashId)
  if (
    item?.node.type === 'subboard' &&
    typeof item.node.data?.targetBoardId === 'string' &&
    item.node.data.targetBoardId
  ) {
    await deleteBoardRecursive(item.node.data.targetBoardId)
  }
  await db.trash.delete(trashId)
}

export async function emptyTrash(): Promise<void> {
  const items = await db.trash.toArray()
  for (const item of items) {
    if (
      item.node.type === 'subboard' &&
      typeof item.node.data?.targetBoardId === 'string' &&
      item.node.data.targetBoardId
    ) {
      await deleteBoardRecursive(item.node.data.targetBoardId)
    }
  }
  await db.trash.clear()
}

// --- Unsorted CRUD ---

export async function listUnsorted(): Promise<UnsortedRecord[]> {
  return db.unsorted.orderBy('createdAt').reverse().toArray()
}

export async function addUnsorted(text: string): Promise<UnsortedRecord> {
  const record: UnsortedRecord = {
    id: `unsorted-${crypto.randomUUID()}`,
    text: text.trim(),
    createdAt: Date.now(),
  }
  await db.unsorted.put(record)
  return record
}

export async function deleteUnsorted(id: string): Promise<void> {
  await db.unsorted.delete(id)
}

// --- Global Search ---

function extractNodeSearchText(node: BoardNodeRecord): {
  title: string
  snippet: string
} {
  const data = node.data
  const title =
    typeof data.title === 'string' && data.title.trim()
      ? data.title.trim()
      : typeof data.label === 'string' && data.label.trim()
        ? data.label.trim()
        : typeof data.name === 'string' && data.name.trim()
          ? data.name.trim()
          : typeof data.caption === 'string' && data.caption.trim()
            ? data.caption.trim()
            : typeof data.fileName === 'string' && data.fileName.trim()
              ? data.fileName.trim()
              : typeof data.url === 'string' && data.url.trim()
                ? data.url.trim()
                : typeof data.advertiserName === 'string' && data.advertiserName.trim()
                  ? data.advertiserName.trim()
                  : typeof data.author === 'string' && data.author.trim()
                    ? data.author.trim()
                    : 'Sem título'

  const parts: string[] = []
  if (typeof data.body === 'string' && data.body.trim()) parts.push(data.body.trim())
  if (typeof data.content === 'string' && data.content.trim()) {
    parts.push(data.content.trim())
  }
  if (typeof data.text === 'string' && data.text.trim()) parts.push(data.text.trim())
  if (typeof data.color === 'string' && data.color.trim()) parts.push(data.color.trim())
  if (typeof data.description === 'string' && data.description.trim()) {
    parts.push(data.description.trim())
  }
  if (typeof data.url === 'string' && data.url.trim()) parts.push(data.url.trim())
  if (typeof data.adText === 'string' && data.adText.trim()) parts.push(data.adText.trim())
  if (typeof data.libraryId === 'string' && data.libraryId.trim()) {
    parts.push(data.libraryId.trim())
  }
  if (typeof data.caption === 'string' && data.caption.trim()) {
    parts.push(data.caption.trim())
  }
  if (Array.isArray(data.items)) {
    for (const item of data.items) {
      if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>
        if (typeof rec.text === 'string' && rec.text.trim()) parts.push(rec.text.trim())
        if (typeof rec.title === 'string' && rec.title.trim()) parts.push(rec.title.trim())
        if (typeof rec.body === 'string' && rec.body.trim()) parts.push(rec.body.trim())
      }
    }
  }

  return {
    title,
    snippet: parts.join(' • ').slice(0, 140),
  }
}

export async function searchAllBoardsAndNodes(
  query: string,
): Promise<SearchResultItem[]> {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return []

  const [boards, nodes] = await Promise.all([
    db.boards.toArray(),
    db.nodes.toArray(),
  ])

  const boardMap = new Map(boards.map((b) => [b.id, b]))
  const results: SearchResultItem[] = []

  for (const board of boards) {
    if (board.title.toLowerCase().includes(normalized)) {
      const parentTitle = board.parentId
        ? boardMap.get(board.parentId)?.title
        : undefined
      results.push({
        kind: 'board',
        id: board.id,
        boardId: board.id,
        boardTitle: board.title,
        title: board.title,
        snippet: parentTitle ? `Sub-board em ${parentTitle}` : 'Board principal',
      })
    }
  }

  for (const node of nodes) {
    const { title, snippet } = extractNodeSearchText(node)
    const haystack = `${title} ${snippet}`.toLowerCase()
    if (haystack.includes(normalized)) {
      const boardTitle = boardMap.get(node.boardId)?.title ?? 'Board'
      results.push({
        kind: 'node',
        id: node.id,
        boardId: node.boardId,
        boardTitle,
        title,
        snippet: snippet || `Cartão (${node.type})`,
        nodeType: node.type,
      })
    }
  }

  return results.slice(0, 40)
}

// --- Workspace Export / Import ---

export async function exportWorkspaceJson(): Promise<WorkspaceBackupPayload> {
  const [boards, nodes, edges, drawings, trash, unsorted] = await Promise.all([
    db.boards.toArray(),
    db.nodes.toArray(),
    db.edges.toArray(),
    db.drawings.toArray(),
    db.trash.toArray(),
    db.unsorted.toArray(),
  ])

  return {
    version: 2,
    exportedAt: Date.now(),
    boards,
    nodes,
    edges,
    drawings,
    trash,
    unsorted,
  }
}

function hasValidIds(items: unknown[]): boolean {
  return items.every(
    (item) =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof (item as { id?: unknown }).id === 'string',
  )
}

export async function importWorkspaceJson(payload: unknown): Promise<void> {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Arquivo JSON inválido.')
  }

  const data = payload as Partial<WorkspaceBackupPayload>
  if (
    !Array.isArray(data.boards) ||
    !Array.isArray(data.nodes) ||
    !Array.isArray(data.edges)
  ) {
    throw new Error(
      'Estrutura de backup inválida: boards, nodes e edges são obrigatórios.',
    )
  }

  const drawings = Array.isArray(data.drawings) ? data.drawings : []
  const trash = Array.isArray(data.trash) ? data.trash : []
  const unsorted = Array.isArray(data.unsorted) ? data.unsorted : []

  if (
    !hasValidIds(data.boards) ||
    !hasValidIds(data.nodes) ||
    !hasValidIds(data.edges) ||
    !hasValidIds(drawings) ||
    !hasValidIds(trash) ||
    !hasValidIds(unsorted)
  ) {
    throw new Error('Estrutura de backup inválida: registros sem ID válido.')
  }

  const now = Date.now()
  const importedBoards = data.boards!.some((b) => b.id === ROOT_BOARD_ID)
    ? data.boards!
    : [
        {
          id: ROOT_BOARD_ID,
          title: 'Home',
          parentId: null,
          createdAt: now,
          updatedAt: now,
        },
        ...data.boards!,
      ]

  const sanitizedNodes = data.nodes!.map((n) => ({
    ...n,
    data: n.data && typeof n.data === 'object' ? n.data : {},
  }))

  await db.transaction(
    'rw',
    [db.boards, db.nodes, db.edges, db.drawings, db.trash, db.unsorted],
    async () => {
      await Promise.all([
        db.boards.clear(),
        db.nodes.clear(),
        db.edges.clear(),
        db.drawings.clear(),
        db.trash.clear(),
        db.unsorted.clear(),
      ])

      if (importedBoards.length > 0) await db.boards.bulkPut(importedBoards)
      if (sanitizedNodes.length > 0) await db.nodes.bulkPut(sanitizedNodes)
      if (data.edges!.length > 0) await db.edges.bulkPut(data.edges!)
      if (drawings.length > 0) await db.drawings.bulkPut(drawings)
      if (trash.length > 0) await db.trash.bulkPut(trash)
      if (unsorted.length > 0) await db.unsorted.bulkPut(unsorted)
    },
  )
}
