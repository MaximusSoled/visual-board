import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Columns3, LayoutGrid, Rows3 } from 'lucide-react'
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  addEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeTypes,
  type NodeTypes,
  type OnNodeDrag,
} from '@xyflow/react'
import { ACCENT_MINIMAP_COLORS } from '../constants/accents'
import {
  BoardActionsContext,
  type BoardNodeDataPatch,
} from '../context/BoardActionsContext'
import {
  ROOT_BOARD_ID,
  addUnsorted,
  clearBoardDrawings,
  createChildBoard,
  createDrawingRecord,
  createNodeRecord,
  deleteEdgeRecords,
  deleteNodeRecords,
  deleteTrashItem,
  deleteUnsorted,
  emptyTrash,
  exportWorkspaceJson,
  getBoardBreadcrumbs,
  getBoardItemCounts,
  importWorkspaceJson,
  listTrash,
  listUnsorted,
  loadBoard,
  moveNodeToBoard,
  moveToTrash,
  replaceBoardSnapshot,
  restoreFromTrash,
  toBoardNode,
  updateBoardTitle,
  updateNodeDataRecord,
  updateNodePositionRecord,
  upsertEdgeRecord,
} from '../db/boardDb'
import type {
  AdCreativeNode,
  BoardBreakdownCount,
  BoardEdge,
  BoardEdgeData,
  BoardEdgeRecord,
  BoardNode,
  BoardNodeRecord,
  BoardRecord,
  ColumnItem,
  ColumnNode,
  CommentNode,
  DocumentNode,
  DrawingPoint,
  DrawingRecord,
  FileNode,
  ImageNode,
  LinkNode,
  LinkNodeData,
  NoteAccentColor,
  NoteNode,
  SaveStatus,
  SharePermission,
  SubboardNode,
  SwatchNode,
  TodoNode,
  TrashRecord,
  UnsortedRecord,
} from '../types/board'
import type { BoardTemplateDefinition } from '../data/templates'
import { pullFromCloudD1IfNewer, pushToCloudD1 } from '../utils/cloudSync'
import {
  captureAdLibrary,
  capturePage,
  captureQuiz,
  isAdLibraryUrl,
  isQuizUrl,
  normalizeFunnelUrl,
  resolveCaptureFileUrl,
  type AdLibraryFunnelGroup,
} from '../utils/captureClient'
import {
  exportBoardAsMarkdown,
  exportBoardAsPdf,
  exportBoardAsPng,
  exportWorkspaceAsZip,
} from '../utils/exportBoard'
import { parseVideoEmbed } from '../utils/videoEmbed'
import { fetchSharedBoard, updateSharedBoard } from '../utils/shareClient'
import { DrawOverlay } from './canvas/DrawOverlay'
import { LabeledEdge } from './edges/LabeledEdge'
import { AdCreativeCard } from './nodes/AdCreativeCard'
import { ColumnCard } from './nodes/ColumnCard'
import { CommentCard } from './nodes/CommentCard'
import { DocumentCard } from './nodes/DocumentCard'
import { FileCard } from './nodes/FileCard'
import { ImageCard } from './nodes/ImageCard'
import { LinkCard } from './nodes/LinkCard'
import { NoteCard } from './nodes/NoteCard'
import { SubboardCard } from './nodes/SubboardCard'
import { SwatchCard } from './nodes/SwatchCard'
import { TodoCard } from './nodes/TodoCard'
import { DocumentEditorModal } from './ui/DocumentEditorModal'
import { FunnelHud, type FunnelFilterMode } from './ui/FunnelHud'
import { FunnelStoryboardModal } from './ui/FunnelStoryboardModal'
import { SearchModal } from './ui/SearchModal'
import { SettingsModal } from './ui/SettingsModal'
import { ShareModal } from './ui/ShareModal'
import { TemplatesModal } from './ui/TemplatesModal'
import { ToolDock } from './ui/ToolDock'
import { TopBar } from './ui/TopBar'
import { TrashDrawer } from './ui/TrashDrawer'
import { UnsortedDrawer } from './ui/UnsortedDrawer'

const nodeTypes: NodeTypes = {
  note: NoteCard,
  document: DocumentCard,
  subboard: SubboardCard,
  column: ColumnCard,
  image: ImageCard,
  file: FileCard,
  link: LinkCard,
  todo: TodoCard,
  swatch: SwatchCard,
  comment: CommentCard,
  adcreative: AdCreativeCard,
}

const edgeTypes: EdgeTypes = {
  labeled: LabeledEdge,
  smoothstep: LabeledEdge,
}

const MAX_HISTORY = 30

interface HistorySnapshot {
  nodes: BoardNode[]
  edges: BoardEdge[]
}

interface SharedTreeState {
  token: string
  permission: SharePermission
  rootBoardId: string
  boards: BoardRecord[]
  nodes: BoardNodeRecord[]
  edges: BoardEdgeRecord[]
  drawings: DrawingRecord[]
}

const MAX_IMAGE_DIMENSION = 1600

function readGenericFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Falha ao ler arquivo'))
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : ''
      if (!dataUrl) {
        reject(new Error('DataURL vazio'))
        return
      }
      resolve(dataUrl)
    }
    reader.readAsDataURL(file)
  })
}

function isEditableElement(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el) return false
  return (
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.isContentEditable
  )
}

function isValidHttpUrl(text: string): string | null {
  if (!text || /\s/.test(text)) return null
  try {
    const parsed = new URL(text)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href
    }
    return null
  } catch {
    return null
  }
}

function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem'))
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : ''
      if (!dataUrl) {
        reject(new Error('DataURL vazio'))
        return
      }

      const img = new Image()
      img.onerror = () => resolve(dataUrl)
      img.onload = () => {
        const { naturalWidth: w, naturalHeight: h } = img
        if (w <= MAX_IMAGE_DIMENSION && h <= MAX_IMAGE_DIMENSION) {
          resolve(dataUrl)
          return
        }
        const scale = MAX_IMAGE_DIMENSION / Math.max(w, h)
        const targetW = Math.round(w * scale)
        const targetH = Math.round(h * scale)
        const canvas = document.createElement('canvas')
        canvas.width = targetW
        canvas.height = targetH
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(dataUrl)
          return
        }
        ctx.drawImage(img, 0, 0, targetW, targetH)
        const outputMime =
          file.type === 'image/png' ? 'image/png' : 'image/jpeg'
        resolve(canvas.toDataURL(outputMime, 0.88))
      }
      img.src = dataUrl
    }
    reader.readAsDataURL(file)
  })
}

export function BoardCanvas() {
  const [currentBoardId, setCurrentBoardId] = useState<string>(ROOT_BOARD_ID)
  const [breadcrumbs, setBreadcrumbs] = useState<BoardRecord[]>([])
  const [subboardItemCounts, setSubboardItemCounts] = useState<
    Record<string, BoardBreakdownCount>
  >({})
  const [nodes, setNodes, onNodesChange] = useNodesState<BoardNode>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<BoardEdge>([])
  const [drawings, setDrawings] = useState<DrawingRecord[]>([])
  const [isDrawMode, setIsDrawMode] = useState(false)
  const [trashItems, setTrashItems] = useState<TrashRecord[]>([])
  const [isTrashOpen, setIsTrashOpen] = useState(false)
  const [unsortedItems, setUnsortedItems] = useState<UnsortedRecord[]>([])
  const [isUnsortedOpen, setIsUnsortedOpen] = useState(false)
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [isTemplatesOpen, setIsTemplatesOpen] = useState(false)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isShareOpen, setIsShareOpen] = useState(false)
  const [sharePermission, setSharePermission] = useState<SharePermission | null>(
    null,
  )
  const [shareLoadError, setShareLoadError] = useState<string | null>(null)
  const [activeDocumentId, setActiveDocumentId] = useState<string | null>(null)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved')
  const [isReady, setIsReady] = useState(false)

  const canEdit = !sharePermission || sharePermission === 'edit'
  const canDownload =
    !sharePermission ||
    sharePermission === 'download' ||
    sharePermission === 'edit'

  const { screenToFlowPosition, fitView } = useReactFlow<BoardNode, BoardEdge>()

  const debounceTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  )
  const sharedTreeRef = useRef<SharedTreeState | null>(null)
  const sharedSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latestNodesRef = useRef<BoardNode[]>(nodes)
  const latestEdgesRef = useRef<BoardEdge[]>(edges)
  const currentBoardIdRef = useRef<string>(currentBoardId)
  const spawnCountRef = useRef<number>(0)
  const historyPastRef = useRef<HistorySnapshot[]>([])
  const historyFutureRef = useRef<HistorySnapshot[]>([])

  useEffect(() => {
    latestNodesRef.current = nodes
  }, [nodes])

  useEffect(() => {
    latestEdgesRef.current = edges
  }, [edges])

  useEffect(() => {
    currentBoardIdRef.current = currentBoardId
  }, [currentBoardId])

  const syncHistoryFlags = useCallback(() => {
    setCanUndo(historyPastRef.current.length > 0)
    setCanRedo(historyFutureRef.current.length > 0)
  }, [])

  const showToast = useCallback((message: string) => {
    setToastMessage(message)
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current)
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null)
    }, 2600)
  }, [])

  const pushHistorySnapshot = useCallback(() => {
    const snapshot: HistorySnapshot = {
      nodes: structuredClone(latestNodesRef.current),
      edges: structuredClone(latestEdgesRef.current),
    }
    const nextPast = [...historyPastRef.current, snapshot]
    if (nextPast.length > MAX_HISTORY) {
      nextPast.shift()
    }
    historyPastRef.current = nextPast
    historyFutureRef.current = []
    syncHistoryFlags()
  }, [syncHistoryFlags])

  const cloudSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const scheduleCloudPush = useCallback(() => {
    if (sharedTreeRef.current) return
    if (cloudSyncTimerRef.current) {
      clearTimeout(cloudSyncTimerRef.current)
    }
    cloudSyncTimerRef.current = setTimeout(() => {
      cloudSyncTimerRef.current = null
      if (sharedTreeRef.current) return
      void pushToCloudD1()
    }, 2500)
  }, [])

  const runPersist = useCallback(
    async (task: () => Promise<void>) => {
      setSaveStatus('saving')
      try {
        await task()
        scheduleCloudPush()
      } finally {
        setSaveStatus('saved')
      }
    },
    [scheduleCloudPush],
  )

  const scheduleSharedSave = useCallback(() => {
    const tree = sharedTreeRef.current
    if (!tree || tree.permission !== 'edit') return

    if (sharedSaveTimerRef.current) {
      clearTimeout(sharedSaveTimerRef.current)
    }

    setSaveStatus('saving')
    sharedSaveTimerRef.current = setTimeout(() => {
      sharedSaveTimerRef.current = null
      const currentTree = sharedTreeRef.current
      if (!currentTree || currentTree.permission !== 'edit') {
        setSaveStatus('saved')
        return
      }
      void updateSharedBoard(currentTree.token, {
        version: 1,
        rootBoardId: currentTree.rootBoardId,
        boards: currentTree.boards,
        nodes: currentTree.nodes,
        edges: currentTree.edges,
        drawings: currentTree.drawings,
      })
        .then(() => {
          setSaveStatus('saved')
        })
        .catch((err) => {
          setSaveStatus('saved')
          showToast(
            err instanceof Error
              ? err.message
              : 'Erro ao salvar alterações compartilhadas.',
          )
        })
    }, 500)
  }, [showToast])

  const flushPendingUpdates = useCallback(async () => {
    const timers = debounceTimersRef.current
    if (timers.size === 0) return

    const pendingIds = Array.from(timers.keys())
    for (const timer of timers.values()) {
      clearTimeout(timer)
    }
    timers.clear()

    const tree = sharedTreeRef.current
    if (tree) {
      if (tree.permission !== 'edit') return
      const now = Date.now()
      for (const id of pendingIds) {
        const node = latestNodesRef.current.find((n) => n.id === id)
        if (!node) continue
        const rec = tree.nodes.find((n) => n.id === id)
        if (rec) {
          rec.data = node.data as Record<string, unknown>
          rec.updatedAt = now
        }
        if (node.type === 'subboard' && node.data.targetBoardId) {
          const b = tree.boards.find((br) => br.id === node.data.targetBoardId)
          if (b) {
            b.title = node.data.title.trim() || 'Sem título'
            b.updatedAt = now
          }
        }
      }
      scheduleSharedSave()
      return
    }

    await runPersist(async () => {
      for (const id of pendingIds) {
        const node = latestNodesRef.current.find((n) => n.id === id)
        if (!node) continue
        await updateNodeDataRecord(id, node.data)
        if (node.type === 'subboard' && node.data.targetBoardId) {
          await updateBoardTitle(node.data.targetBoardId, node.data.title)
        }
      }
    })
  }, [runPersist, scheduleSharedSave])

  const loadBoardById = useCallback(
    async (boardId: string, shouldFitView = false) => {
      const tree = sharedTreeRef.current
      if (tree) {
        const targetBoard =
          tree.boards.find((b) => b.id === boardId) ??
          tree.boards.find((b) => b.id === tree.rootBoardId) ??
          tree.boards[0]
        const resolvedId = targetBoard ? targetBoard.id : tree.rootBoardId

        const boardNodes = tree.nodes
          .filter((n) => n.boardId === resolvedId)
          .map(toBoardNode)
        const boardEdges: BoardEdge[] = tree.edges
          .filter((e) => e.boardId === resolvedId)
          .map((record) => ({
            id: record.id,
            source: record.source,
            target: record.target,
            sourceHandle: record.sourceHandle ?? undefined,
            targetHandle: record.targetHandle ?? undefined,
            type:
              record.type === 'smoothstep' || !record.type
                ? 'labeled'
                : record.type,
            data: record.data as BoardEdgeData,
          }))
        const boardDrawings = tree.drawings
          .filter((d) => d.boardId === resolvedId)
          .sort((a, b) => a.createdAt - b.createdAt)

        const crumbs: BoardRecord[] = []
        const visited = new Set<string>()
        let cursorId: string | null = resolvedId
        while (cursorId && !visited.has(cursorId)) {
          visited.add(cursorId)
          const b = tree.boards.find((item) => item.id === cursorId)
          if (!b) break
          crumbs.unshift(b)
          if (b.id === tree.rootBoardId) break
          cursorId = b.parentId
        }

        const subboardIds = boardNodes
          .filter((n): n is SubboardNode => n.type === 'subboard')
          .map((n) => n.data.targetBoardId)
          .filter(Boolean)
        const counts: Record<string, BoardBreakdownCount> = {}
        for (const sid of subboardIds) {
          counts[sid] = { boards: 0, cards: 0 }
        }
        for (const n of tree.nodes) {
          if (!counts[n.boardId]) continue
          if (n.type === 'subboard') {
            counts[n.boardId]!.boards += 1
          } else {
            counts[n.boardId]!.cards += 1
          }
        }

        currentBoardIdRef.current = resolvedId
        latestNodesRef.current = boardNodes
        setCurrentBoardId(resolvedId)
        setBreadcrumbs(crumbs)
        setSubboardItemCounts(counts)
        setNodes(boardNodes)
        setEdges(boardEdges)
        setDrawings(boardDrawings)
        historyPastRef.current = []
        historyFutureRef.current = []
        syncHistoryFlags()
        setIsReady(true)

        if (shouldFitView) {
          requestAnimationFrame(() => {
            void fitView({ padding: 0.28, duration: 250 })
          })
        }
        return
      }

      const data = await loadBoard(boardId)
      const resolvedId = data.board ? data.board.id : ROOT_BOARD_ID
      const resolvedData = data.board ? data : await loadBoard(ROOT_BOARD_ID)

      const subboardIds = resolvedData.nodes
        .filter((n): n is SubboardNode => n.type === 'subboard')
        .map((n) => n.data.targetBoardId)
        .filter(Boolean)

      const [crumbs, counts] = await Promise.all([
        getBoardBreadcrumbs(resolvedId),
        getBoardItemCounts(subboardIds),
      ])

      currentBoardIdRef.current = resolvedId
      latestNodesRef.current = resolvedData.nodes
      setCurrentBoardId(resolvedId)
      setBreadcrumbs(crumbs)
      setSubboardItemCounts(counts)
      setNodes(resolvedData.nodes)
      setEdges(resolvedData.edges)
      setDrawings(resolvedData.drawings)
      historyPastRef.current = []
      historyFutureRef.current = []
      syncHistoryFlags()
      setIsReady(true)

      if (shouldFitView) {
        requestAnimationFrame(() => {
          void fitView({ padding: 0.28, duration: 250 })
        })
      }
    },
    [fitView, setEdges, setNodes, syncHistoryFlags],
  )

  // Initial load: either shared board from ?share=token or local IndexedDB
  useEffect(() => {
    let active = true

    async function init() {
      const shareToken = new URLSearchParams(window.location.search)
        .get('share')
        ?.trim()

      if (shareToken) {
        try {
          const res = await fetchSharedBoard(shareToken)
          if (!active) return
          const payload = res.payload
          const rootId = payload.rootBoardId || res.boardId
          sharedTreeRef.current = {
            token: res.token,
            permission: res.permission,
            rootBoardId: rootId,
            boards: Array.isArray(payload.boards) ? payload.boards : [],
            nodes: Array.isArray(payload.nodes) ? payload.nodes : [],
            edges: Array.isArray(payload.edges) ? payload.edges : [],
            drawings: Array.isArray(payload.drawings) ? payload.drawings : [],
          }
          setSharePermission(res.permission)
          await loadBoardById(rootId, false)
        } catch (err) {
          if (!active) return
          setShareLoadError(
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar o link compartilhado.',
          )
          setIsReady(true)
        }
        return
      }

      await loadBoardById(ROOT_BOARD_ID, false)
      const [trash, unsorted] = await Promise.all([listTrash(), listUnsorted()])
      if (!active) return
      setTrashItems(trash)
      setUnsortedItems(unsorted)

      // Auto-pull from Cloudflare D1 if newer snapshot exists in the cloud
      void pullFromCloudD1IfNewer().then(async (pulled) => {
        if (!active || !pulled || sharedTreeRef.current) return
        await loadBoardById(currentBoardIdRef.current || ROOT_BOARD_ID, false)
      })
    }

    void init()

    const timers = debounceTimersRef.current
    return () => {
      active = false
      for (const timer of timers.values()) {
        clearTimeout(timer)
      }
      timers.clear()
      if (sharedSaveTimerRef.current) {
        clearTimeout(sharedSaveTimerRef.current)
        sharedSaveTimerRef.current = null
      }
    }
  }, [loadBoardById])

  const openBoard = useCallback(
    async (targetBoardId: string) => {
      if (!targetBoardId || targetBoardId === currentBoardIdRef.current) return
      await flushPendingUpdates()
      await loadBoardById(targetBoardId, true)
    },
    [flushPendingUpdates, loadBoardById],
  )

  const getCenterPosition = useCallback(
    (offsetX = 138, offsetY = 70) => {
      const idx = spawnCountRef.current
      spawnCountRef.current += 1
      const cascadeX = ((idx % 5) - 2) * 44
      const cascadeY = ((idx % 4) - 1.5) * 36
      return screenToFlowPosition({
        x: window.innerWidth / 2 - offsetX + cascadeX,
        y: window.innerHeight / 2 - offsetY + cascadeY,
      })
    },
    [screenToFlowPosition],
  )

  const addNodeToCanvas = useCallback(
    (newNode: BoardNode) => {
      if (!canEdit) return
      pushHistorySnapshot()
      const boardId = currentBoardIdRef.current
      setNodes((prev) => [
        ...prev.map((n) => (n.selected ? { ...n, selected: false } : n)),
        newNode,
      ])
      const tree = sharedTreeRef.current
      if (tree) {
        const now = Date.now()
        tree.nodes.push({
          id: newNode.id,
          boardId,
          type: newNode.type || 'note',
          position: newNode.position,
          data: newNode.data as Record<string, unknown>,
          createdAt: now,
          updatedAt: now,
        })
        scheduleSharedSave()
        return
      }
      void runPersist(() => createNodeRecord(boardId, newNode))
    },
    [canEdit, pushHistorySnapshot, runPersist, scheduleSharedSave, setNodes],
  )

  const createNoteNearCenter = useCallback(() => {
    const newNode: NoteNode = {
      id: `note-${crypto.randomUUID()}`,
      type: 'note',
      position: getCenterPosition(138, 70),
      dragHandle: '.note-drag-handle',
      selected: true,
      data: {
        title: '',
        body: '',
        accent: 'neutral',
      },
    }
    addNodeToCanvas(newNode)
  }, [addNodeToCanvas, getCenterPosition])

  const createSubboardNearCenter = useCallback(() => {
    if (!canEdit) return
    pushHistorySnapshot()
    const boardId = currentBoardIdRef.current
    const position = getCenterPosition(138, 70)

    const tree = sharedTreeRef.current
    if (tree) {
      const now = Date.now()
      const childBoard: BoardRecord = {
        id: `board-${crypto.randomUUID()}`,
        title: 'Novo Board',
        parentId: boardId,
        createdAt: now,
        updatedAt: now,
      }
      const newNode: SubboardNode = {
        id: `subboard-${crypto.randomUUID()}`,
        type: 'subboard',
        position,
        dragHandle: '.note-drag-handle',
        selected: true,
        data: {
          title: childBoard.title,
          targetBoardId: childBoard.id,
          accent: 'indigo',
          icon: 'folder',
          color: 'indigo',
        },
      }
      tree.boards.push(childBoard)
      tree.nodes.push({
        id: newNode.id,
        boardId,
        type: 'subboard',
        position,
        data: newNode.data as Record<string, unknown>,
        createdAt: now,
        updatedAt: now,
      })
      setSubboardItemCounts((prev) => ({
        ...prev,
        [childBoard.id]: { boards: 0, cards: 0 },
      }))
      setNodes((prev) => [
        ...prev.map((n) => (n.selected ? { ...n, selected: false } : n)),
        newNode,
      ])
      scheduleSharedSave()
      return
    }

    void runPersist(async () => {
      const childBoard = await createChildBoard(boardId, 'Novo Board')
      const newNode: SubboardNode = {
        id: `subboard-${crypto.randomUUID()}`,
        type: 'subboard',
        position,
        dragHandle: '.note-drag-handle',
        selected: true,
        data: {
          title: childBoard.title,
          targetBoardId: childBoard.id,
          accent: 'indigo',
          icon: 'folder',
          color: 'indigo',
        },
      }
      setSubboardItemCounts((prev) => ({
        ...prev,
        [childBoard.id]: { boards: 0, cards: 0 },
      }))
      setNodes((prev) => [
        ...prev.map((n) => (n.selected ? { ...n, selected: false } : n)),
        newNode,
      ])
      await createNodeRecord(boardId, newNode)
    })
  }, [canEdit, getCenterPosition, pushHistorySnapshot, runPersist, scheduleSharedSave, setNodes])

  const createColumnNearCenter = useCallback(() => {
    const newNode: ColumnNode = {
      id: `column-${crypto.randomUUID()}`,
      type: 'column',
      position: getCenterPosition(150, 110),
      dragHandle: '.note-drag-handle',
      selected: true,
      data: {
        title: 'Nova Coluna',
        accent: 'neutral',
        items: [],
      },
    }
    addNodeToCanvas(newNode)
  }, [addNodeToCanvas, getCenterPosition])

  const createLinkNearCenter = useCallback(
    (initialUrl = ''): LinkNode => {
      let initialTitle = ''
      if (initialUrl) {
        try {
          initialTitle = new URL(initialUrl).hostname.replace(/^www\./, '')
        } catch {
          initialTitle = ''
        }
      }
      const newNode: LinkNode = {
        id: `link-${crypto.randomUUID()}`,
        type: 'link',
        position: getCenterPosition(140, 80),
        dragHandle: '.note-drag-handle',
        selected: true,
        data: {
          url: initialUrl,
          title: initialTitle,
          description: '',
          accent: 'neutral',
        },
      }
      addNodeToCanvas(newNode)
      return newNode
    },
    [addNodeToCanvas, getCenterPosition],
  )

  const createTodoNearCenter = useCallback(() => {
    const newNode: TodoNode = {
      id: `todo-${crypto.randomUUID()}`,
      type: 'todo',
      position: getCenterPosition(138, 90),
      dragHandle: '.note-drag-handle',
      selected: true,
      data: {
        title: 'Lista de tarefas',
        items: [],
        accent: 'neutral',
      },
    }
    addNodeToCanvas(newNode)
  }, [addNodeToCanvas, getCenterPosition])

  const createDocumentNearCenter = useCallback(() => {
    const newNode: DocumentNode = {
      id: `doc-${crypto.randomUUID()}`,
      type: 'document',
      position: getCenterPosition(125, 90),
      dragHandle: '.note-drag-handle',
      selected: true,
      data: {
        title: 'Novo Documento',
        content: '',
        accent: 'indigo',
      },
    }
    addNodeToCanvas(newNode)
  }, [addNodeToCanvas, getCenterPosition])

  const createSwatchNearCenter = useCallback(() => {
    const newNode: SwatchNode = {
      id: `swatch-${crypto.randomUUID()}`,
      type: 'swatch',
      position: getCenterPosition(88, 90),
      dragHandle: '.note-drag-handle',
      selected: true,
      data: {
        color: '#6366F1',
        label: 'Primary Accent',
      },
    }
    addNodeToCanvas(newNode)
  }, [addNodeToCanvas, getCenterPosition])

  const createCommentNearCenter = useCallback(() => {
    const newNode: CommentNode = {
      id: `comment-${crypto.randomUUID()}`,
      type: 'comment',
      position: getCenterPosition(120, 70),
      dragHandle: '.note-drag-handle',
      selected: true,
      data: {
        author: 'Você',
        text: '',
        resolved: false,
      },
    }
    addNodeToCanvas(newNode)
  }, [addNodeToCanvas, getCenterPosition])

  const createFileNodesFromFiles = useCallback(
    async (files: FileList | File[], dropPosition?: { x: number; y: number }) => {
      const genericFiles = Array.from(files).filter(
        (f) => !f.type.startsWith('image/'),
      )
      if (genericFiles.length === 0) return

      for (let i = 0; i < genericFiles.length; i += 1) {
        const file = genericFiles[i]
        try {
          const dataUrl = await readGenericFileAsDataUrl(file)
          const position = dropPosition
            ? { x: dropPosition.x + i * 28, y: dropPosition.y + i * 28 }
            : getCenterPosition(136, 80)

          const newNode: FileNode = {
            id: `file-${crypto.randomUUID()}`,
            type: 'file',
            position,
            dragHandle: '.note-drag-handle',
            selected: i === genericFiles.length - 1,
            data: {
              name: file.name || 'Arquivo',
              mimeType: file.type || 'application/octet-stream',
              size: file.size,
              dataUrl,
            },
          }
          addNodeToCanvas(newNode)
        } catch {
          // Ignore unreadable files
        }
      }
    },
    [addNodeToCanvas, getCenterPosition],
  )

  const createImageNodesFromFiles = useCallback(
    async (files: FileList | File[], dropPosition?: { x: number; y: number }) => {
      const imageFiles = Array.from(files).filter((f) =>
        f.type.startsWith('image/'),
      )
      if (imageFiles.length === 0) return

      for (let i = 0; i < imageFiles.length; i += 1) {
        const file = imageFiles[i]
        try {
          const src = await readImageFileAsDataUrl(file)
          const position = dropPosition
            ? { x: dropPosition.x + i * 28, y: dropPosition.y + i * 28 }
            : getCenterPosition(140, 120)

          const newNode: ImageNode = {
            id: `image-${crypto.randomUUID()}`,
            type: 'image',
            position,
            dragHandle: '.note-drag-handle',
            selected: i === imageFiles.length - 1,
            data: {
              src,
              caption: '',
              fileName: file.name || 'Imagem',
              width: 280,
            },
          }
          addNodeToCanvas(newNode)
        } catch {
          // Ignore unreadable image files
        }
      }
    },
    [addNodeToCanvas, getCenterPosition],
  )

  const replaceBoardInSharedTree = useCallback(
    (boardId: string, nextNodes: BoardNode[], nextEdges: BoardEdge[]) => {
      const tree = sharedTreeRef.current
      if (!tree) return
      const now = Date.now()
      tree.nodes = [
        ...tree.nodes.filter((n) => n.boardId !== boardId),
        ...nextNodes.map((n) => ({
          id: n.id,
          boardId,
          type: n.type || 'note',
          position: n.position,
          data: n.data as Record<string, unknown>,
          createdAt: now,
          updatedAt: now,
        })),
      ]
      tree.edges = [
        ...tree.edges.filter((e) => e.boardId !== boardId),
        ...nextEdges.map((e) => ({
          id: e.id,
          boardId,
          source: e.source,
          target: e.target,
          sourceHandle: e.sourceHandle ?? null,
          targetHandle: e.targetHandle ?? null,
          type: e.type || 'labeled',
          data: (e.data ?? {}) as Record<string, unknown>,
        })),
      ]
      scheduleSharedSave()
    },
    [scheduleSharedSave],
  )

  const handleUndo = useCallback(() => {
    if (!canEdit) return
    const past = historyPastRef.current
    if (past.length === 0) return

    for (const timer of debounceTimersRef.current.values()) {
      clearTimeout(timer)
    }
    debounceTimersRef.current.clear()

    const previous = past[past.length - 1]!
    historyPastRef.current = past.slice(0, -1)
    historyFutureRef.current = [
      ...historyFutureRef.current,
      {
        nodes: structuredClone(latestNodesRef.current),
        edges: structuredClone(latestEdgesRef.current),
      },
    ].slice(-MAX_HISTORY)

    setNodes(previous.nodes)
    setEdges(previous.edges)
    syncHistoryFlags()

    const boardId = currentBoardIdRef.current
    const subboardIds = previous.nodes
      .filter((n): n is SubboardNode => n.type === 'subboard')
      .map((n) => n.data.targetBoardId)
      .filter(Boolean)

    if (sharedTreeRef.current) {
      replaceBoardInSharedTree(boardId, previous.nodes, previous.edges)
      return
    }

    void runPersist(async () => {
      await replaceBoardSnapshot(boardId, previous.nodes, previous.edges)
      if (subboardIds.length > 0) {
        const counts = await getBoardItemCounts(subboardIds)
        setSubboardItemCounts(counts)
      }
    })
  }, [canEdit, replaceBoardInSharedTree, runPersist, setEdges, setNodes, syncHistoryFlags])

  const handleRedo = useCallback(() => {
    if (!canEdit) return
    const future = historyFutureRef.current
    if (future.length === 0) return

    for (const timer of debounceTimersRef.current.values()) {
      clearTimeout(timer)
    }
    debounceTimersRef.current.clear()

    const next = future[future.length - 1]!
    historyFutureRef.current = future.slice(0, -1)
    historyPastRef.current = [
      ...historyPastRef.current,
      {
        nodes: structuredClone(latestNodesRef.current),
        edges: structuredClone(latestEdgesRef.current),
      },
    ].slice(-MAX_HISTORY)

    setNodes(next.nodes)
    setEdges(next.edges)
    syncHistoryFlags()

    const boardId = currentBoardIdRef.current
    const subboardIds = next.nodes
      .filter((n): n is SubboardNode => n.type === 'subboard')
      .map((n) => n.data.targetBoardId)
      .filter(Boolean)

    if (sharedTreeRef.current) {
      replaceBoardInSharedTree(boardId, next.nodes, next.edges)
      return
    }

    void runPersist(async () => {
      await replaceBoardSnapshot(boardId, next.nodes, next.edges)
      if (subboardIds.length > 0) {
        const counts = await getBoardItemCounts(subboardIds)
        setSubboardItemCounts(counts)
      }
    })
  }, [canEdit, replaceBoardInSharedTree, runPersist, setEdges, setNodes, syncHistoryFlags])

  const handleDuplicateSelected = useCallback(async () => {
    if (!canEdit) return
    const selectedNodes = latestNodesRef.current.filter((n) => n.selected)
    if (selectedNodes.length === 0) return

    pushHistorySnapshot()
    const boardId = currentBoardIdRef.current

    const tree = sharedTreeRef.current
    if (tree) {
      const now = Date.now()
      const duplicatedNodes: BoardNode[] = []
      const newSubboardCounts: Record<string, BoardBreakdownCount> = {}

      for (const node of selectedNodes) {
        const offsetPosition = {
          x: node.position.x + 36,
          y: node.position.y + 36,
        }
        if (node.type === 'subboard') {
          const copyTitle = `${node.data.title || 'Board'} (cópia)`
          const childBoard: BoardRecord = {
            id: `board-${crypto.randomUUID()}`,
            title: copyTitle,
            parentId: boardId,
            createdAt: now,
            updatedAt: now,
          }
          tree.boards.push(childBoard)
          const clonedSubboard: SubboardNode = {
            ...structuredClone(node),
            id: `subboard-${crypto.randomUUID()}`,
            position: offsetPosition,
            selected: true,
            data: {
              ...structuredClone(node.data),
              title: childBoard.title,
              targetBoardId: childBoard.id,
            },
          }
          newSubboardCounts[childBoard.id] = { boards: 0, cards: 0 }
          duplicatedNodes.push(clonedSubboard)
        } else {
          duplicatedNodes.push({
            ...structuredClone(node),
            id: `${node.type}-${crypto.randomUUID()}`,
            position: offsetPosition,
            selected: true,
          })
        }
      }

      if (Object.keys(newSubboardCounts).length > 0) {
        setSubboardItemCounts((prev) => ({
          ...prev,
          ...newSubboardCounts,
        }))
      }
      setNodes((prev) => [
        ...prev.map((n) => (n.selected ? { ...n, selected: false } : n)),
        ...duplicatedNodes,
      ])
      for (const dup of duplicatedNodes) {
        tree.nodes.push({
          id: dup.id,
          boardId,
          type: dup.type || 'note',
          position: dup.position,
          data: dup.data as Record<string, unknown>,
          createdAt: now,
          updatedAt: now,
        })
      }
      scheduleSharedSave()
      return
    }

    await runPersist(async () => {
      const duplicatedNodes: BoardNode[] = []
      const newSubboardCounts: Record<string, BoardBreakdownCount> = {}

      for (const node of selectedNodes) {
        const offsetPosition = {
          x: node.position.x + 36,
          y: node.position.y + 36,
        }

        if (node.type === 'subboard') {
          const copyTitle = `${node.data.title || 'Board'} (cópia)`
          const childBoard = await createChildBoard(boardId, copyTitle)
          const clonedSubboard: SubboardNode = {
            ...structuredClone(node),
            id: `subboard-${crypto.randomUUID()}`,
            position: offsetPosition,
            selected: true,
            data: {
              ...structuredClone(node.data),
              title: childBoard.title,
              targetBoardId: childBoard.id,
            },
          }
          newSubboardCounts[childBoard.id] = { boards: 0, cards: 0 }
          duplicatedNodes.push(clonedSubboard)
        } else {
          const clonedNode: BoardNode = {
            ...structuredClone(node),
            id: `${node.type}-${crypto.randomUUID()}`,
            position: offsetPosition,
            selected: true,
          }
          duplicatedNodes.push(clonedNode)
        }
      }

      if (Object.keys(newSubboardCounts).length > 0) {
        setSubboardItemCounts((prev) => ({
          ...prev,
          ...newSubboardCounts,
        }))
      }

      setNodes((prev) => [
        ...prev.map((n) => (n.selected ? { ...n, selected: false } : n)),
        ...duplicatedNodes,
      ])

      for (const dup of duplicatedNodes) {
        await createNodeRecord(boardId, dup)
      }
    })
  }, [canEdit, pushHistorySnapshot, runPersist, scheduleSharedSave, setNodes])

  // Keyboard shortcuts: Ctrl+K, Ctrl+D, Ctrl+Z/Y, N, L, T, B, C, D, Esc
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const key = e.key.toLowerCase()
      const mod = e.metaKey || e.ctrlKey

      if (mod && key === 'k') {
        e.preventDefault()
        setIsSearchOpen((prev) => !prev)
        return
      }

      if (!canEdit) return

      if (mod && key === 'd' && !isEditableElement(e.target)) {
        e.preventDefault()
        void handleDuplicateSelected()
        return
      }

      if (mod && key === 'z' && !isEditableElement(e.target)) {
        e.preventDefault()
        if (e.shiftKey) {
          handleRedo()
        } else {
          handleUndo()
        }
        return
      }

      if (mod && key === 'y' && !isEditableElement(e.target)) {
        e.preventDefault()
        handleRedo()
        return
      }

      if (e.key === 'Escape' && isDrawMode) {
        e.preventDefault()
        setIsDrawMode(false)
        return
      }

      if (mod || e.altKey) return
      if (isEditableElement(e.target)) return
      if (
        isSearchOpen ||
        isTrashOpen ||
        isUnsortedOpen ||
        isTemplatesOpen ||
        isSettingsOpen ||
        Boolean(activeDocumentId)
      ) {
        return
      }

      if (key === 'n') {
        e.preventDefault()
        createNoteNearCenter()
      } else if (key === 'l') {
        e.preventDefault()
        createLinkNearCenter()
      } else if (key === 't') {
        e.preventDefault()
        createTodoNearCenter()
      } else if (key === 'b') {
        e.preventDefault()
        createSubboardNearCenter()
      } else if (key === 'c') {
        e.preventDefault()
        createColumnNearCenter()
      } else if (key === 'd') {
        e.preventDefault()
        setIsDrawMode((prev) => !prev)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    activeDocumentId,
    canEdit,
    createColumnNearCenter,
    createLinkNearCenter,
    createNoteNearCenter,
    createSubboardNearCenter,
    createTodoNearCenter,
    handleDuplicateSelected,
    handleRedo,
    handleUndo,
    isDrawMode,
    isSearchOpen,
    isSettingsOpen,
    isTemplatesOpen,
    isTrashOpen,
    isUnsortedOpen,
  ])

  const updateNodeData = useCallback(
    (id: string, patch: BoardNodeDataPatch) => {
      if (!canEdit) return
      setNodes((prev) =>
        prev.map((node) =>
          node.id === id
            ? ({
                ...node,
                data: { ...node.data, ...patch },
              } as BoardNode)
            : node,
        ),
      )

      const existingTimer = debounceTimersRef.current.get(id)
      if (existingTimer) {
        clearTimeout(existingTimer)
      }

      const patchKeys = Object.keys(patch)
      const isAccentOnly =
        patchKeys.length === 1 && patchKeys[0] === 'accent'

      const persistSingleNode = (latestNode: BoardNode) => {
        const tree = sharedTreeRef.current
        if (tree) {
          const now = Date.now()
          const rec = tree.nodes.find((n) => n.id === id)
          if (rec) {
            rec.data = latestNode.data as Record<string, unknown>
            rec.updatedAt = now
          }
          if (latestNode.type === 'subboard' && latestNode.data.targetBoardId) {
            const b = tree.boards.find(
              (br) => br.id === latestNode.data.targetBoardId,
            )
            if (b) {
              b.title = latestNode.data.title.trim() || 'Sem título'
              b.updatedAt = now
            }
          }
          scheduleSharedSave()
          return
        }

        void runPersist(async () => {
          await updateNodeDataRecord(id, latestNode.data)
          if (latestNode.type === 'subboard' && latestNode.data.targetBoardId) {
            await updateBoardTitle(
              latestNode.data.targetBoardId,
              latestNode.data.title,
            )
          }
        })
      }

      if (isAccentOnly) {
        const currentNode = latestNodesRef.current.find((n) => n.id === id)
        if (!currentNode) return
        const nextNode = {
          ...currentNode,
          data: {
            ...currentNode.data,
            ...patch,
          },
        } as BoardNode
        persistSingleNode(nextNode)
        return
      }

      setSaveStatus('saving')
      const timer = setTimeout(() => {
        debounceTimersRef.current.delete(id)
        const latestNode = latestNodesRef.current.find((n) => n.id === id)
        if (!latestNode) {
          setSaveStatus('saved')
          return
        }
        persistSingleNode(latestNode)
      }, 300)

      debounceTimersRef.current.set(id, timer)
    },
    [canEdit, runPersist, scheduleSharedSave, setNodes],
  )

  const spawnConnectedCheckoutRef = useRef<
    ((sourceNodeId: string, checkoutUrl: string) => void) | null
  >(null)

  const autoCaptureLinkNode = useCallback(
    async (nodeId: string, url: string, initialTitle: string, isQuiz = false) => {
      if (isQuiz || isQuizUrl(url)) {
        updateNodeData(nodeId, {
          captureStatus: 'capturing',
          captureNote: 'Capturando quiz multi-etapas...',
        })

        try {
          const result = await captureQuiz(url)
          const latestNode = latestNodesRef.current.find((n) => n.id === nodeId)
          const currentData =
            latestNode?.type === 'link' ? latestNode.data : undefined

          const patch: Partial<LinkNodeData> = {
            captureStatus: 'done',
            captureNote: '',
          }

          if (
            result.title &&
            (!currentData?.title?.trim() || currentData.title.trim() === initialTitle)
          ) {
            patch.title = result.title
          }

          const desktopShots = (result.desktopScreenshots ?? []).filter(
            (s): s is string => Boolean(s),
          )
          if (desktopShots.length > 0) {
            const existingScreenshots = currentData?.screenshots ?? []
            patch.screenshots = [...existingScreenshots, ...desktopShots]
          }

          const mobileShots = (result.mobileScreenshots ?? []).filter(
            (s): s is string => Boolean(s),
          )
          if (mobileShots.length > 0) {
            const existingMobile = currentData?.mobileScreenshots ?? []
            patch.mobileScreenshots = [...existingMobile, ...mobileShots]
          }

          if (result.snapshotUrl) {
            patch.capturedSnapshotUrl = resolveCaptureFileUrl(result.snapshotUrl)
          }

          if (result.vsl?.status === 'downloaded' && result.vsl.downloadUrl) {
            patch.capturedVideoUrl = resolveCaptureFileUrl(result.vsl.downloadUrl)
          }

          updateNodeData(nodeId, patch)
          if (result.checkoutUrl) {
            spawnConnectedCheckoutRef.current?.(nodeId, result.checkoutUrl)
          }
        } catch (err) {
          updateNodeData(nodeId, {
            captureStatus: 'error',
            captureNote:
              err instanceof Error ? err.message : 'Erro ao capturar quiz.',
          })
        }
        return
      }

      updateNodeData(nodeId, {
        captureStatus: 'capturing',
        captureNote: 'Capturando LP e buscando VSL...',
      })

      try {
        const result = await capturePage(url, true)
        const latestNode = latestNodesRef.current.find((n) => n.id === nodeId)
        const currentData =
          latestNode?.type === 'link' ? latestNode.data : undefined

        const patch: Partial<LinkNodeData> = {
          captureStatus: 'done',
        }

        if (
          result.title &&
          (!currentData?.title?.trim() || currentData.title.trim() === initialTitle)
        ) {
          patch.title = result.title
        }

        if (result.screenshotDataUrl) {
          const existingScreenshots = currentData?.screenshots ?? []
          patch.screenshots = [...existingScreenshots, result.screenshotDataUrl]
        }

        if (result.screenshotMobileDataUrl) {
          const existingMobile = currentData?.mobileScreenshots ?? []
          patch.mobileScreenshots = [
            ...existingMobile,
            result.screenshotMobileDataUrl,
          ]
        }

        if (result.snapshotUrl) {
          patch.capturedSnapshotUrl = resolveCaptureFileUrl(result.snapshotUrl)
        }

        if (result.checkoutOffer) {
          const { productName, productPrice, orderBumpName, orderBumpPrice } =
            result.checkoutOffer
          if (productName && !currentData?.checkoutProduct?.trim()) {
            patch.checkoutProduct = productName
          }
          if (productPrice && !currentData?.checkoutPrice?.trim()) {
            patch.checkoutPrice = productPrice
          }
          if (orderBumpName && !currentData?.orderBumpName?.trim()) {
            patch.orderBumpName = orderBumpName
          }
          if (orderBumpPrice && !currentData?.orderBumpPrice?.trim()) {
            patch.orderBumpPrice = orderBumpPrice
          }
          if (!currentData?.funnelStage) {
            patch.funnelStage = 'checkout'
          }
        }

        if (result.vsl.status === 'downloaded' && result.vsl.downloadUrl) {
          patch.capturedVideoUrl = resolveCaptureFileUrl(result.vsl.downloadUrl)
          patch.captureNote = 'Print + VSL (.mp4) capturados'
        } else if (result.vsl.status === 'detected') {
          patch.captureNote =
            result.vsl.message || 'Print capturado • VSL detectada'
        } else if (result.vsl.status === 'error') {
          patch.captureNote =
            result.vsl.message || 'Print capturado • Erro ao baixar VSL'
        } else {
          patch.captureNote = 'Print capturado • Nenhuma VSL detectada'
        }

        updateNodeData(nodeId, patch)
        if (
          result.checkoutUrl &&
          currentData?.funnelStage !== 'checkout'
        ) {
          spawnConnectedCheckoutRef.current?.(nodeId, result.checkoutUrl)
        }
      } catch (err) {
        updateNodeData(nodeId, {
          captureStatus: 'error',
          captureNote:
            err instanceof Error ? err.message : 'Erro ao capturar página.',
        })
      }
    },
    [updateNodeData],
  )

  const spawnConnectedCheckout = useCallback(
    (sourceNodeId: string, checkoutUrl: string) => {
      if (!canEdit || !checkoutUrl) return
      const alreadyExists = latestNodesRef.current.some(
        (n) => n.type === 'link' && n.data.url === checkoutUrl,
      )
      if (alreadyExists) return

      const sourceNode = latestNodesRef.current.find((n) => n.id === sourceNodeId)
      if (!sourceNode) return

      const newCheckoutNode: LinkNode = {
        id: `link-${crypto.randomUUID()}`,
        type: 'link',
        position: {
          x: sourceNode.position.x + 380,
          y: sourceNode.position.y,
        },
        dragHandle: '.note-drag-handle',
        selected: false,
        data: {
          url: checkoutUrl,
          title: 'Checkout',
          description: '',
          accent: 'emerald',
          funnelStage: 'checkout',
        },
      }

      addNodeToCanvas(newCheckoutNode)

      const boardId = currentBoardIdRef.current
      const newEdge: BoardEdge = {
        id: `edge-${crypto.randomUUID()}`,
        source: sourceNodeId,
        target: newCheckoutNode.id,
        sourceHandle: 'right',
        targetHandle: 'left',
        type: 'labeled',
        markerEnd: { type: MarkerType.ArrowClosed, color: '#10B981' },
        data: { label: 'Checkout', color: '#10B981' },
      }
      setEdges((prev) => addEdge(newEdge, prev))
      void runPersist(() => upsertEdgeRecord(boardId, newEdge))

      void autoCaptureLinkNode(newCheckoutNode.id, checkoutUrl, 'Checkout', false)
    },
    [addNodeToCanvas, autoCaptureLinkNode, canEdit, runPersist, setEdges],
  )

  spawnConnectedCheckoutRef.current = spawnConnectedCheckout

  const spyAdLibraryIntoSubboard = useCallback(
    async (url: string) => {
      const parentBoardId = currentBoardIdRef.current
      showToast('Extraindo e baixando vídeos da Biblioteca de Anúncios...')

      try {
        const result = await captureAdLibrary(url)
        const creatives = result.uniqueCreatives ?? result.uniqueVideos ?? []
        if (creatives.length === 0) {
          showToast(
            `Nenhum criativo encontrado (${result.totalAdsFound} anúncios analisados).`,
          )
          return
        }

        const funnels: AdLibraryFunnelGroup[] = (() => {
          if (result.funnels && result.funnels.length > 0) {
            return result.funnels
          }
          const map = new Map<string, AdLibraryFunnelGroup>()
          for (const creative of creatives) {
            const normalized = normalizeFunnelUrl(creative.ctaUrl)
            const funnelKey = normalized || '__no_url__'
            let group = map.get(funnelKey)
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
                funnelIndex: 0,
                funnelKey,
                funnelUrl: normalized || null,
                funnelDomain,
                totalActiveCopies: 0,
                creatives: [],
              }
              map.set(funnelKey, group)
            }
            group.creatives.push(creative)
            group.totalActiveCopies += Number(creative.duplicateCount || 1)
          }
          return Array.from(map.values())
            .sort((a, b) => {
              if (a.funnelKey === '__no_url__' && b.funnelKey !== '__no_url__') return 1
              if (b.funnelKey === '__no_url__' && a.funnelKey !== '__no_url__') return -1
              return b.totalActiveCopies - a.totalActiveCopies
            })
            .map((group, idx) => ({ ...group, funnelIndex: idx + 1 }))
        })()

        const boardTitle = 'Criativos'
        const subboardPosition = getCenterPosition(138, 70)

        let targetBoardId = ''
        let totalNodesCreated = 0
        const pendingLpCaptures: Array<{
          nodeId: string
          url: string
          initialTitle: string
          isQuiz: boolean
        }> = []

        await runPersist(async () => {
          const childBoard = await createChildBoard(parentBoardId, boardTitle)
          targetBoardId = childBoard.id

          const subboardNode: SubboardNode = {
            id: `subboard-${crypto.randomUUID()}`,
            type: 'subboard',
            position: subboardPosition,
            dragHandle: '.note-drag-handle',
            selected: false,
            data: {
              title: childBoard.title,
              targetBoardId: childBoard.id,
              accent: 'indigo',
              icon: 'brand-meta',
              color: '#1864AB',
            },
          }

          await createNodeRecord(parentBoardId, subboardNode)

          let rowBaseY = 120

          for (let funnelIdx = 0; funnelIdx < funnels.length; funnelIdx += 1) {
            const funnel = funnels[funnelIdx]
            const sortedFunnelCreatives = [...funnel.creatives].sort(
              (a, b) =>
                (b.duplicateCount || 0) - (a.duplicateCount || 0) ||
                (b.daysOnline || 0) - (a.daysOnline || 0),
            )

            const headerNode: NoteNode = {
              id: `note-${crypto.randomUUID()}`,
              type: 'note',
              position: { x: 80, y: rowBaseY },
              dragHandle: '.note-drag-handle',
              selected: false,
              data: {
                title: `Funil ${funnelIdx + 1} • ${funnel.funnelDomain || 'Sem link'}`,
                body: `${sortedFunnelCreatives.length} criativo(s) único(s) • ${funnel.totalActiveCopies} anúncios ativos\n${funnel.funnelUrl || 'Sem URL de destino detectada'}`,
                accent: 'indigo',
              },
            }
            await createNodeRecord(childBoard.id, headerNode)
            totalNodesCreated += 1

            const firstRowCreatives: AdCreativeNode[] = []

            for (let colIdx = 0; colIdx < sortedFunnelCreatives.length; colIdx += 1) {
              const item = sortedFunnelCreatives[colIdx]
              const col = colIdx % 3
              const row = Math.floor(colIdx / 3)
              const isImg = item.mediaType === 'image'

              const creativeNode: AdCreativeNode = {
                id: `adcreative-${crypto.randomUUID()}`,
                type: 'adcreative',
                position: {
                  x: 400 + col * 350,
                  y: rowBaseY + row * 520,
                },
                dragHandle: '.note-drag-handle',
                data: {
                  rank: item.rank,
                  advertiserName: item.pageName || result.advertiserName,
                  libraryId: item.libraryId,
                  duplicateCount: item.duplicateCount,
                  daysOnline: item.daysOnline,
                  startedAtText: item.startedAtText,
                  adText: item.adText,
                  videoUrl: isImg ? '' : item.downloadUrl,
                  imageUrl: isImg ? item.imageUrl || item.downloadUrl : undefined,
                  mediaType: item.mediaType,
                  ctaUrl: item.ctaUrl,
                  fileName: item.fileName,
                  sourceLibraryUrl: url,
                },
              }

              await createNodeRecord(childBoard.id, creativeNode)
              totalNodesCreated += 1

              if (row === 0) {
                firstRowCreatives.push(creativeNode)
              }
            }

            if (funnel.funnelUrl) {
              const isQuiz = isQuizUrl(funnel.funnelUrl)
              const lpTitle = isQuiz ? 'Quiz / Presell' : 'Página / VSL'
              const lpX =
                400 + Math.min(sortedFunnelCreatives.length, 3) * 350 + 60

              const lpNode: LinkNode = {
                id: `link-${crypto.randomUUID()}`,
                type: 'link',
                position: { x: lpX, y: rowBaseY },
                dragHandle: '.note-drag-handle',
                selected: false,
                data: {
                  url: funnel.funnelUrl,
                  title: lpTitle,
                  description: '',
                  accent: 'indigo',
                  funnelStage: isQuiz ? 'presell' : 'vsl',
                },
              }
              await createNodeRecord(childBoard.id, lpNode)
              totalNodesCreated += 1

              const sourceCreative =
                firstRowCreatives[firstRowCreatives.length - 1]
              if (sourceCreative) {
                const edge: BoardEdge = {
                  id: `edge-${crypto.randomUUID()}`,
                  source: sourceCreative.id,
                  target: lpNode.id,
                  sourceHandle: 'right',
                  targetHandle: 'left',
                  type: 'labeled',
                  markerEnd: { type: MarkerType.ArrowClosed, color: '#6366F1' },
                  data: { label: lpTitle, color: '#6366F1' },
                }
                await upsertEdgeRecord(childBoard.id, edge)
              }

              pendingLpCaptures.push({
                nodeId: lpNode.id,
                url: funnel.funnelUrl,
                initialTitle: lpTitle,
                isQuiz,
              })
            }

            const creativeRows = Math.max(
              1,
              Math.ceil(sortedFunnelCreatives.length / 3),
            )
            rowBaseY += Math.max(760, creativeRows * 520 + 240)
          }

          if (currentBoardIdRef.current === parentBoardId) {
            setSubboardItemCounts((prev) => ({
              ...prev,
              [childBoard.id]: {
                boards: 0,
                cards: totalNodesCreated,
              },
            }))
            setNodes((prev) => [...prev, subboardNode])
          }
        })

        if (targetBoardId) {
          await openBoard(targetBoardId)
          showToast(
            `${creatives.length} criativos em ${funnels.length} funil(is) extraídos!`,
          )

          if (pendingLpCaptures.length > 0) {
            void (async () => {
              await new Promise((r) => setTimeout(r, 150))
              for (let idx = 0; idx < pendingLpCaptures.length; idx += 1) {
                const target = pendingLpCaptures[idx]
                if (currentBoardIdRef.current !== targetBoardId) break
                showToast(
                  `Capturando funil ${idx + 1}/${pendingLpCaptures.length}...`,
                )
                await autoCaptureLinkNode(
                  target.nodeId,
                  target.url,
                  target.initialTitle,
                  target.isQuiz,
                )
              }
              if (currentBoardIdRef.current === targetBoardId) {
                showToast('Mapeamento dos funis concluído!')
              }
            })()
          }
        }
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : 'Erro ao extrair Biblioteca de Anúncios.',
        )
      }
    },
    [autoCaptureLinkNode, getCenterPosition, openBoard, runPersist, setNodes, showToast],
  )

  // Global Ctrl+V paste listener for images and http(s) URLs
  useEffect(() => {
    if (!canEdit) return
    function handlePaste(e: ClipboardEvent) {
      if (isEditableElement(document.activeElement) || isEditableElement(e.target)) {
        return
      }
      const clipboard = e.clipboardData
      if (!clipboard) return

      const imageFiles: File[] = []
      if (clipboard.files && clipboard.files.length > 0) {
        for (const file of Array.from(clipboard.files)) {
          if (file.type.startsWith('image/')) {
            imageFiles.push(file)
          }
        }
      } else if (clipboard.items && clipboard.items.length > 0) {
        for (const item of Array.from(clipboard.items)) {
          if (item.kind === 'file' && item.type.startsWith('image/')) {
            const file = item.getAsFile()
            if (file) imageFiles.push(file)
          }
        }
      }

      if (imageFiles.length > 0) {
        e.preventDefault()
        void createImageNodesFromFiles(imageFiles)
        return
      }

      const text = clipboard.getData('text/plain')?.trim() ?? ''
      const validUrl = isValidHttpUrl(text)
      if (validUrl) {
        e.preventDefault()
        if (isAdLibraryUrl(validUrl)) {
          void spyAdLibraryIntoSubboard(validUrl)
          return
        }
        const isQuiz = isQuizUrl(validUrl)
        const createdNode = createLinkNearCenter(validUrl)
        if (isQuiz) {
          updateNodeData(createdNode.id, { funnelStage: 'presell' })
        }
        if (!parseVideoEmbed(validUrl)) {
          void autoCaptureLinkNode(
            createdNode.id,
            validUrl,
            createdNode.data.title,
            isQuiz,
          )
        }
      }
    }

    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [
    autoCaptureLinkNode,
    canEdit,
    createImageNodesFromFiles,
    createLinkNearCenter,
    spyAdLibraryIntoSubboard,
    updateNodeData,
  ])

  const deleteNode = useCallback(
    (id: string) => {
      if (!canEdit) return
      const pendingTimer = debounceTimersRef.current.get(id)
      if (pendingTimer) {
        clearTimeout(pendingTimer)
        debounceTimersRef.current.delete(id)
      }

      const targetNode = latestNodesRef.current.find((n) => n.id === id)
      const boardId = currentBoardIdRef.current
      pushHistorySnapshot()

      setNodes((prev) => prev.filter((n) => n.id !== id))
      setEdges((prev) => prev.filter((e) => e.source !== id && e.target !== id))

      const tree = sharedTreeRef.current
      if (tree) {
        tree.nodes = tree.nodes.filter((n) => n.id !== id)
        tree.edges = tree.edges.filter((e) => e.source !== id && e.target !== id)
        scheduleSharedSave()
        return
      }

      void runPersist(async () => {
        if (targetNode) {
          const trashed = await moveToTrash(boardId, targetNode)
          setTrashItems((prev) => [trashed, ...prev])
        }
        await deleteNodeRecords([id])
      })
    },
    [canEdit, pushHistorySnapshot, runPersist, scheduleSharedSave, setEdges, setNodes],
  )

  const handleNodeDragStart: OnNodeDrag<BoardNode> = useCallback(() => {
    pushHistorySnapshot()
  }, [pushHistorySnapshot])

  const handleNodeDragStop: OnNodeDrag<BoardNode> = useCallback(
    (_event, node) => {
      const currentNodes = latestNodesRef.current
      const nodeW = node.measured?.width ?? (node.type === 'swatch' ? 176 : 260)
      const nodeH = node.measured?.height ?? 140
      const centerX = node.position.x + nodeW / 2
      const centerY = node.position.y + nodeH / 2

      // 1. Check drop into a Column (for note, link, todo, document)
      if (
        node.type === 'note' ||
        node.type === 'link' ||
        node.type === 'todo' ||
        node.type === 'document'
      ) {
        const targetColumn = currentNodes.find((candidate): candidate is ColumnNode => {
          if (candidate.type !== 'column' || candidate.id === node.id) return false
          const colW = candidate.measured?.width ?? 300
          const colH = candidate.measured?.height ?? 260
          return (
            centerX >= candidate.position.x &&
            centerX <= candidate.position.x + colW &&
            centerY >= candidate.position.y &&
            centerY <= candidate.position.y + colH
          )
        })

        if (targetColumn) {
          let newItem: ColumnItem
          if (node.type === 'note') {
            newItem = {
              id: `col-item-${crypto.randomUUID()}`,
              title: node.data.title || 'Nota',
              body: node.data.body,
              accent: node.data.accent,
            }
          } else if (node.type === 'document') {
            newItem = {
              id: `col-item-${crypto.randomUUID()}`,
              title: node.data.title || 'Documento',
              body: node.data.content,
              accent: node.data.accent,
            }
          } else if (node.type === 'link') {
            newItem = {
              id: `col-item-${crypto.randomUUID()}`,
              title: node.data.title || node.data.url || 'Link',
              body: [node.data.url, node.data.description]
                .filter(Boolean)
                .join('\n'),
              accent: node.data.accent,
            }
          } else {
            newItem = {
              id: `col-item-${crypto.randomUUID()}`,
              title: node.data.title || 'To-do',
              body: node.data.items
                .map((i) => `${i.done ? '[x]' : '[ ]'} ${i.text}`)
                .join('\n'),
              accent: node.data.accent,
            }
          }

          const nextColumnData = {
            ...targetColumn.data,
            items: [...(targetColumn.data.items ?? []), newItem],
          }

          setNodes((prev) =>
            prev
              .filter((n) => n.id !== node.id)
              .map((n) =>
                n.id === targetColumn.id
                  ? ({ ...n, data: nextColumnData } as BoardNode)
                  : n,
              ),
          )
          setEdges((prev) =>
            prev.filter((e) => e.source !== node.id && e.target !== node.id),
          )

          const tree = sharedTreeRef.current
          if (tree) {
            const now = Date.now()
            const colRec = tree.nodes.find((n) => n.id === targetColumn.id)
            if (colRec) {
              colRec.data = nextColumnData as Record<string, unknown>
              colRec.updatedAt = now
            }
            tree.nodes = tree.nodes.filter((n) => n.id !== node.id)
            tree.edges = tree.edges.filter(
              (e) => e.source !== node.id && e.target !== node.id,
            )
            scheduleSharedSave()
            showToast(`Cartão movido para "${targetColumn.data.title || 'Coluna'}"`)
            return
          }

          void runPersist(async () => {
            await updateNodeDataRecord(targetColumn.id, nextColumnData)
            await deleteNodeRecords([node.id])
          })
          showToast(`Cartão movido para "${targetColumn.data.title || 'Coluna'}"`)
          return
        }
      }

      // 2. Check drop into a Sub-board (for any non-subboard node)
      if (node.type !== 'subboard') {
        const targetSubboard = currentNodes.find(
          (candidate): candidate is SubboardNode => {
            if (candidate.type !== 'subboard' || candidate.id === node.id) {
              return false
            }
            const sbW = candidate.measured?.width ?? 160
            const sbH = candidate.measured?.height ?? 140
            return (
              centerX >= candidate.position.x &&
              centerX <= candidate.position.x + sbW &&
              centerY >= candidate.position.y &&
              centerY <= candidate.position.y + sbH
            )
          },
        )

        if (targetSubboard && targetSubboard.data.targetBoardId) {
          const targetBoardId = targetSubboard.data.targetBoardId
          setNodes((prev) => prev.filter((n) => n.id !== node.id))
          setEdges((prev) =>
            prev.filter((e) => e.source !== node.id && e.target !== node.id),
          )

          const tree = sharedTreeRef.current
          if (tree) {
            const now = Date.now()
            const movedRec = tree.nodes.find((n) => n.id === node.id)
            if (movedRec) {
              movedRec.boardId = targetBoardId
              movedRec.updatedAt = now
            }
            tree.edges = tree.edges.filter(
              (e) => e.source !== node.id && e.target !== node.id,
            )
            const subboardIds = latestNodesRef.current
              .filter((n): n is SubboardNode => n.type === 'subboard')
              .map((n) => n.data.targetBoardId)
              .filter(Boolean)
            const counts: Record<string, BoardBreakdownCount> = {}
            for (const sid of subboardIds) {
              counts[sid] = { boards: 0, cards: 0 }
            }
            for (const n of tree.nodes) {
              if (!counts[n.boardId]) continue
              if (n.type === 'subboard') counts[n.boardId]!.boards += 1
              else counts[n.boardId]!.cards += 1
            }
            setSubboardItemCounts(counts)
            scheduleSharedSave()
            showToast(
              `Cartão movido para "${targetSubboard.data.title || 'Sub-board'}"`,
            )
            return
          }

          void runPersist(async () => {
            await moveNodeToBoard(node.id, targetBoardId)
            const subboardIds = latestNodesRef.current
              .filter((n): n is SubboardNode => n.type === 'subboard')
              .map((n) => n.data.targetBoardId)
              .filter(Boolean)
            const counts = await getBoardItemCounts(subboardIds)
            setSubboardItemCounts(counts)
          })
          showToast(
            `Cartão movido para "${targetSubboard.data.title || 'Sub-board'}"`,
          )
          return
        }
      }

      const tree = sharedTreeRef.current
      if (tree) {
        const rec = tree.nodes.find((n) => n.id === node.id)
        if (rec) {
          rec.position = node.position
          rec.updatedAt = Date.now()
          scheduleSharedSave()
        }
        return
      }

      void runPersist(() => updateNodePositionRecord(node.id, node.position))
    },
    [runPersist, scheduleSharedSave, setEdges, setNodes, showToast],
  )

  const handleNodesDelete = useCallback(
    (deletedNodes: BoardNode[]) => {
      if (!canEdit || deletedNodes.length === 0) return
      pushHistorySnapshot()
      const boardId = currentBoardIdRef.current
      const ids = deletedNodes.map((n) => n.id)
      for (const id of ids) {
        const timer = debounceTimersRef.current.get(id)
        if (timer) {
          clearTimeout(timer)
          debounceTimersRef.current.delete(id)
        }
      }

      const tree = sharedTreeRef.current
      if (tree) {
        const idSet = new Set(ids)
        tree.nodes = tree.nodes.filter((n) => !idSet.has(n.id))
        tree.edges = tree.edges.filter(
          (e) => !idSet.has(e.source) && !idSet.has(e.target),
        )
        scheduleSharedSave()
        return
      }

      void runPersist(async () => {
        const trashedRecords = await Promise.all(
          deletedNodes.map((n) => moveToTrash(boardId, n)),
        )
        setTrashItems((prev) => [...trashedRecords.reverse(), ...prev])
        await deleteNodeRecords(ids)
      })
    },
    [canEdit, pushHistorySnapshot, runPersist, scheduleSharedSave],
  )

  const handleConnect = useCallback(
    (connection: Connection) => {
      if (!canEdit || !connection.source || !connection.target) return
      pushHistorySnapshot()
      const boardId = currentBoardIdRef.current
      const newEdge: BoardEdge = {
        id: `edge-${crypto.randomUUID()}`,
        source: connection.source,
        target: connection.target,
        sourceHandle: connection.sourceHandle ?? undefined,
        targetHandle: connection.targetHandle ?? undefined,
        type: 'labeled',
        markerEnd: { type: MarkerType.ArrowClosed, color: '#52525B' },
        data: {},
      }
      setEdges((prev) => addEdge(newEdge, prev))

      const tree = sharedTreeRef.current
      if (tree) {
        tree.edges.push({
          id: newEdge.id,
          boardId,
          source: newEdge.source,
          target: newEdge.target,
          sourceHandle: newEdge.sourceHandle ?? null,
          targetHandle: newEdge.targetHandle ?? null,
          type: 'labeled',
          data: (newEdge.data ?? {}) as Record<string, unknown>,
        })
        scheduleSharedSave()
        return
      }

      void runPersist(() => upsertEdgeRecord(boardId, newEdge))
    },
    [canEdit, pushHistorySnapshot, runPersist, scheduleSharedSave, setEdges],
  )

  const handleEdgesDelete = useCallback(
    (deletedEdges: Edge[]) => {
      if (!canEdit || deletedEdges.length === 0) return
      pushHistorySnapshot()
      const ids = deletedEdges.map((e) => e.id)

      const tree = sharedTreeRef.current
      if (tree) {
        const idSet = new Set(ids)
        tree.edges = tree.edges.filter((e) => !idSet.has(e.id))
        scheduleSharedSave()
        return
      }

      void runPersist(() => deleteEdgeRecords(ids))
    },
    [canEdit, pushHistorySnapshot, runPersist, scheduleSharedSave],
  )

  const updateEdgeData = useCallback(
    (id: string, patch: Partial<BoardEdgeData>) => {
      if (!canEdit) return
      const boardId = currentBoardIdRef.current
      const target = latestEdgesRef.current.find((edge) => edge.id === id)
      if (!target) return
      const nextEdge: BoardEdge = {
        ...target,
        data: { ...target.data, ...patch },
      }
      setEdges((prev) =>
        prev.map((edge) => (edge.id === id ? nextEdge : edge)),
      )

      const tree = sharedTreeRef.current
      if (tree) {
        const rec = tree.edges.find((e) => e.id === id)
        if (rec) {
          rec.data = (nextEdge.data ?? {}) as Record<string, unknown>
          scheduleSharedSave()
        }
        return
      }

      void runPersist(() => upsertEdgeRecord(boardId, nextEdge))
    },
    [canEdit, runPersist, scheduleSharedSave, setEdges],
  )

  const deleteEdge = useCallback(
    (id: string) => {
      if (!canEdit) return
      pushHistorySnapshot()
      setEdges((prev) => prev.filter((e) => e.id !== id))

      const tree = sharedTreeRef.current
      if (tree) {
        tree.edges = tree.edges.filter((e) => e.id !== id)
        scheduleSharedSave()
        return
      }

      void runPersist(() => deleteEdgeRecords([id]))
    },
    [canEdit, pushHistorySnapshot, runPersist, scheduleSharedSave, setEdges],
  )

  const handleAddDrawing = useCallback(
    (points: DrawingPoint[], color: string, width: number) => {
      if (!canEdit) return
      const now = Date.now()
      const record: DrawingRecord = {
        id: `draw-${crypto.randomUUID()}`,
        boardId: currentBoardIdRef.current,
        points,
        color,
        width,
        createdAt: now,
        updatedAt: now,
      }
      setDrawings((prev) => [...prev, record])

      const tree = sharedTreeRef.current
      if (tree) {
        tree.drawings.push(record)
        scheduleSharedSave()
        return
      }

      void runPersist(() => createDrawingRecord(record))
    },
    [canEdit, runPersist, scheduleSharedSave],
  )

  const handleClearDrawings = useCallback(() => {
    if (!canEdit) return
    const boardId = currentBoardIdRef.current
    setDrawings([])

    const tree = sharedTreeRef.current
    if (tree) {
      tree.drawings = tree.drawings.filter((d) => d.boardId !== boardId)
      scheduleSharedSave()
      return
    }

    void runPersist(() => clearBoardDrawings(boardId))
  }, [canEdit, runPersist, scheduleSharedSave])

  const handleRestoreFromTrash = useCallback(
    async (trashId: string) => {
      const targetBoardId = currentBoardIdRef.current
      const existingBeforeRestore = latestNodesRef.current
      const restored = await restoreFromTrash(trashId, targetBoardId)
      if (!restored) return

      pushHistorySnapshot()

      const existingConflict = existingBeforeRestore.find(
        (n) => n.id === restored.id,
      )
      let finalNode: BoardNode = restored

      if (existingConflict) {
        finalNode = {
          ...restored,
          id: `${restored.type}-${crypto.randomUUID()}`,
        }
        await runPersist(async () => {
          await createNodeRecord(targetBoardId, existingConflict)
          await createNodeRecord(targetBoardId, finalNode)
        })
      }

      if (finalNode.type === 'subboard' && finalNode.data.targetBoardId) {
        const counts = await getBoardItemCounts([finalNode.data.targetBoardId])
        setSubboardItemCounts((prev) => ({ ...prev, ...counts }))
      }

      setTrashItems((prev) => prev.filter((item) => item.id !== trashId))
      setNodes((prev) => [...prev, finalNode])
    },
    [pushHistorySnapshot, runPersist, setNodes],
  )

  const handleDeleteTrashForever = useCallback(async (trashId: string) => {
    await deleteTrashItem(trashId)
    setTrashItems((prev) => prev.filter((item) => item.id !== trashId))
  }, [])

  const handleEmptyTrash = useCallback(async () => {
    await emptyTrash()
    setTrashItems([])
  }, [])

  const handleAddUnsorted = useCallback(async (text: string) => {
    const record = await addUnsorted(text)
    setUnsortedItems((prev) => [record, ...prev])
  }, [])

  const handleDeleteUnsorted = useCallback(async (id: string) => {
    await deleteUnsorted(id)
    setUnsortedItems((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const handleSendUnsortedToBoard = useCallback(
    async (item: UnsortedRecord) => {
      const validUrl = isValidHttpUrl(item.text)
      if (validUrl) {
        createLinkNearCenter(validUrl)
      } else {
        const newNode: NoteNode = {
          id: `note-${crypto.randomUUID()}`,
          type: 'note',
          position: getCenterPosition(138, 70),
          dragHandle: '.note-drag-handle',
          selected: true,
          data: {
            title: '',
            body: item.text,
            accent: 'neutral',
          },
        }
        addNodeToCanvas(newNode)
      }
      await deleteUnsorted(item.id)
      setUnsortedItems((prev) => prev.filter((u) => u.id !== item.id))
    },
    [addNodeToCanvas, createLinkNearCenter, getCenterPosition],
  )

  const handleExportBackup = useCallback(async () => {
    const payload = await exportWorkspaceJson()
    const json = JSON.stringify(payload, null, 2)
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const dateStr = new Date().toISOString().slice(0, 10)
    const a = document.createElement('a')
    a.href = url
    a.download = `visual-board-backup-${dateStr}.json`
    a.click()
    URL.revokeObjectURL(url)
  }, [])

  const handleImportBackup = useCallback(
    async (file: File) => {
      try {
        const text = await file.text()
        const parsed: unknown = JSON.parse(text)
        await importWorkspaceJson(parsed)
        await loadBoardById(ROOT_BOARD_ID, true)
        const [trash, unsorted] = await Promise.all([
          listTrash(),
          listUnsorted(),
        ])
        setTrashItems(trash)
        setUnsortedItems(unsorted)
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Erro ao importar backup JSON.'
        window.alert(msg)
      }
    },
    [loadBoardById],
  )

  const handleFitView = useCallback(() => {
    void fitView({ padding: 0.25, duration: 350 })
  }, [fitView])

  const handleOpenBoard = useCallback(
    (boardId: string) => {
      void openBoard(boardId)
    },
    [openBoard],
  )

  const handleDragOver = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      if (!canEdit) return
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
      }
    },
    [canEdit],
  )

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      if (!canEdit) return
      const files = e.dataTransfer?.files
      if (!files || files.length === 0) return
      e.preventDefault()
      const position = screenToFlowPosition({
        x: e.clientX - 140,
        y: e.clientY - 90,
      })
      const fileList = Array.from(files)
      const imageFiles = fileList.filter((f) => f.type.startsWith('image/'))
      const otherFiles = fileList.filter((f) => !f.type.startsWith('image/'))
      if (imageFiles.length > 0) {
        void createImageNodesFromFiles(imageFiles, position)
      }
      if (otherFiles.length > 0) {
        void createFileNodesFromFiles(otherFiles, {
          x: position.x + imageFiles.length * 28,
          y: position.y + imageFiles.length * 28,
        })
      }
    },
    [canEdit, createFileNodesFromFiles, createImageNodesFromFiles, screenToFlowPosition],
  )

  const handleSelectTemplate = useCallback(
    async (template: BoardTemplateDefinition) => {
      const parentBoardId = currentBoardIdRef.current
      const position = getCenterPosition(80, 70)
      setIsTemplatesOpen(false)

      let createdBoardId = ''
      await runPersist(async () => {
        const childBoard = await createChildBoard(parentBoardId, template.title)
        createdBoardId = childBoard.id
        const subboardNode: SubboardNode = {
          id: `subboard-${crypto.randomUUID()}`,
          type: 'subboard',
          position,
          dragHandle: '.note-drag-handle',
          data: {
            title: template.title,
            targetBoardId: childBoard.id,
            accent: template.accent,
            icon: template.icon,
            color: template.accent === 'neutral' ? 'charcoal' : template.accent,
          },
        }
        await createNodeRecord(parentBoardId, subboardNode)

        const templateNodes = template.buildNodes()
        for (const tNode of templateNodes) {
          await createNodeRecord(childBoard.id, tNode)
        }
        if (template.buildEdges) {
          const templateEdges = template.buildEdges(templateNodes)
          for (const tEdge of templateEdges) {
            await upsertEdgeRecord(childBoard.id, tEdge)
          }
        }
      })

      if (createdBoardId) {
        await openBoard(createdBoardId)
      }
      showToast(`Template "${template.title}" criado`)
    },
    [getCenterPosition, openBoard, runPersist, showToast],
  )

  const currentBoardTitle =
    breadcrumbs[breadcrumbs.length - 1]?.title || 'Visual Board'

  const handleExportPng = useCallback(async () => {
    try {
      await exportBoardAsPng(currentBoardTitle)
      showToast('Imagem PNG exportada')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao exportar PNG.'
      window.alert(msg)
    }
  }, [currentBoardTitle, showToast])

  const handleExportMarkdown = useCallback(() => {
    exportBoardAsMarkdown(currentBoardTitle, latestNodesRef.current)
    showToast('Markdown (.md) exportado')
  }, [currentBoardTitle, showToast])

  const handleExportPdf = useCallback(() => {
    exportBoardAsPdf()
  }, [])

  const handleExportZip = useCallback(async () => {
    try {
      showToast('Empacotando workspace e mídias (.zip)...')
      const payload = await exportWorkspaceJson()
      await exportWorkspaceAsZip(currentBoardTitle, payload)
      showToast('Pacote Completo (.zip) exportado')
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Erro ao exportar pacote .zip.'
      showToast(msg)
    }
  }, [currentBoardTitle, showToast])

  const handleCloudPulled = useCallback(async () => {
    await loadBoardById(ROOT_BOARD_ID, true)
    const [trash, unsorted] = await Promise.all([listTrash(), listUnsorted()])
    setTrashItems(trash)
    setUnsortedItems(unsorted)
    showToast('Workspace atualizado a partir da nuvem')
  }, [loadBoardById, showToast])

  const mapAdLandingPage = useCallback(
    (rawUrl: string, sourceNodeId: string) => {
      const validUrl = isValidHttpUrl(rawUrl)
      if (!validUrl) {
        showToast('URL da Landing Page inválida.')
        return
      }

      const sourceNode = latestNodesRef.current.find((n) => n.id === sourceNodeId)
      const position = sourceNode
        ? { x: sourceNode.position.x + 360, y: sourceNode.position.y }
        : getCenterPosition(140, 80)

      let initialTitle = ''
      try {
        initialTitle = new URL(validUrl).hostname.replace(/^www\./, '')
      } catch {
        initialTitle = ''
      }

      const newLinkNode: LinkNode = {
        id: `link-${crypto.randomUUID()}`,
        type: 'link',
        position,
        dragHandle: '.note-drag-handle',
        selected: true,
        data: {
          url: validUrl,
          title: initialTitle,
          description: '',
          accent: 'emerald',
          funnelStage: 'presell',
        },
      }

      addNodeToCanvas(newLinkNode)

      if (sourceNode) {
        const boardId = currentBoardIdRef.current
        const newEdge: BoardEdge = {
          id: `edge-${crypto.randomUUID()}`,
          source: sourceNode.id,
          target: newLinkNode.id,
          sourceHandle: 'right',
          targetHandle: 'left',
          type: 'labeled',
          markerEnd: { type: MarkerType.ArrowClosed, color: '#52525B' },
          data: { label: 'LP' },
        }
        setEdges((prev) => addEdge(newEdge, prev))
        void runPersist(() => upsertEdgeRecord(boardId, newEdge))
      }

      if (!parseVideoEmbed(validUrl)) {
        void autoCaptureLinkNode(
          newLinkNode.id,
          validUrl,
          newLinkNode.data.title,
        )
      }
      showToast('Landing Page mapeada e em captura...')
    },
    [
      addNodeToCanvas,
      autoCaptureLinkNode,
      getCenterPosition,
      runPersist,
      setEdges,
      showToast,
    ],
  )

  const selectedNodes = useMemo(
    () => nodes.filter((n) => n.selected),
    [nodes],
  )

  const alignSelectedNodes = useCallback(
    (mode: 'horizontal' | 'vertical' | 'grid') => {
      if (!canEdit) return
      const currentSelected = latestNodesRef.current.filter((n) => n.selected)
      if (currentSelected.length < 2) return

      pushHistorySnapshot()

      const minX = Math.min(...currentSelected.map((n) => n.position.x))
      const minY = Math.min(...currentSelected.map((n) => n.position.y))

      const sorted = [...currentSelected].sort((a, b) => {
        if (mode === 'horizontal') {
          return a.position.x - b.position.x || a.position.y - b.position.y
        }
        return a.position.y - b.position.y || a.position.x - b.position.x
      })

      const nextPositions = new Map<string, { x: number; y: number }>()
      sorted.forEach((node, idx) => {
        if (mode === 'horizontal') {
          nextPositions.set(node.id, {
            x: Math.round(minX + idx * 330),
            y: Math.round(minY),
          })
        } else if (mode === 'vertical') {
          nextPositions.set(node.id, {
            x: Math.round(minX),
            y: Math.round(minY + idx * 300),
          })
        } else {
          const col = idx % 3
          const row = Math.floor(idx / 3)
          nextPositions.set(node.id, {
            x: Math.round(minX + col * 330),
            y: Math.round(minY + row * 300),
          })
        }
      })

      setNodes((prev) =>
        prev.map((node) => {
          const nextPos = nextPositions.get(node.id)
          return nextPos ? { ...node, position: nextPos } : node
        }),
      )

      const tree = sharedTreeRef.current
      if (tree) {
        const now = Date.now()
        for (const [id, pos] of nextPositions.entries()) {
          const rec = tree.nodes.find((n) => n.id === id)
          if (rec) {
            rec.position = pos
            rec.updatedAt = now
          }
        }
        scheduleSharedSave()
        return
      }

      void runPersist(async () => {
        await Promise.all(
          Array.from(nextPositions.entries()).map(([id, pos]) =>
            updateNodePositionRecord(id, pos),
          ),
        )
      })
    },
    [canEdit, pushHistorySnapshot, runPersist, scheduleSharedSave, setNodes],
  )

  const openDocument = useCallback((nodeId: string) => {
    setActiveDocumentId(nodeId)
  }, [])

  const activeDocumentNode = useMemo(() => {
    if (!activeDocumentId) return null
    const found = nodes.find(
      (n): n is DocumentNode => n.id === activeDocumentId && n.type === 'document',
    )
    return found ?? null
  }, [activeDocumentId, nodes])

  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null)
  const [funnelFilterMode, setFunnelFilterMode] = useState<FunnelFilterMode>('all')
  const [storyboardRootNodeId, setStoryboardRootNodeId] = useState<string | null>(null)

  const openFunnelStoryboard = useCallback((nodeId: string) => {
    setStoryboardRootNodeId(nodeId)
  }, [])

  const funnelStats = useMemo(() => {
    let adsCount = 0
    let pagesCount = 0
    let checkoutsCount = 0
    const tickets: number[] = []
    for (const node of nodes) {
      if (node.type === 'adcreative') {
        adsCount++
      } else if (node.type === 'link') {
        if (node.data.funnelStage === 'checkout') {
          checkoutsCount++
        } else {
          pagesCount++
        }
        const rawPrice = node.data.checkoutPrice || node.data.price
        if (rawPrice) {
          const parsed = Number(
            rawPrice.replace(/[^\d.,]/g, '').replace(/\./g, '').replace(',', '.'),
          )
          if (Number.isFinite(parsed) && parsed > 0) {
            tickets.push(parsed)
          }
        }
      }
    }
    let ticketLabel: string | null = null
    if (tickets.length === 1) {
      ticketLabel = `Ticket R$ ${tickets[0]}`
    } else if (tickets.length > 1) {
      const min = Math.min(...tickets)
      const max = Math.max(...tickets)
      ticketLabel = min === max ? `Ticket R$ ${min}` : `Ticket R$ ${min}–R$ ${max}`
    }
    return { adsCount, pagesCount, checkoutsCount, ticketLabel }
  }, [nodes])

  const activeFocusNodeId = useMemo(() => {
    if (hoveredNodeId) return hoveredNodeId
    const selected = nodes.filter((n) => n.selected)
    return selected.length === 1 ? selected[0].id : null
  }, [hoveredNodeId, nodes])

  const { displayNodes, displayEdges } = useMemo(() => {
    let visibleSet: Set<string> | null = null

    if (funnelFilterMode === 'scaling_ads') {
      visibleSet = new Set<string>()
      for (const n of nodes) {
        if (n.type === 'adcreative' && n.data.duplicateCount >= 2) {
          visibleSet.add(n.id)
        }
      }
    } else if (funnelFilterMode === 'complete_funnels') {
      visibleSet = new Set<string>()
      const checkoutIds = nodes
        .filter((n) => n.type === 'link' && n.data.funnelStage === 'checkout')
        .map((n) => n.id)
      const q = [...checkoutIds]
      for (const id of q) visibleSet.add(id)
      while (q.length > 0) {
        const curr = q.shift()!
        for (const e of edges) {
          if (e.target === curr && !visibleSet.has(e.source)) {
            visibleSet.add(e.source)
            q.push(e.source)
          }
          if (e.source === curr && !visibleSet.has(e.target)) {
            visibleSet.add(e.target)
            q.push(e.target)
          }
        }
      }
    }

    let chainNodes: Set<string> | null = null
    let chainEdges: Set<string> | null = null
    if (activeFocusNodeId) {
      chainNodes = new Set<string>([activeFocusNodeId])
      chainEdges = new Set<string>()
      const q = [activeFocusNodeId]
      while (q.length > 0) {
        const curr = q.shift()!
        for (const e of edges) {
          if (e.source === curr) {
            chainEdges.add(e.id)
            if (!chainNodes.has(e.target)) {
              chainNodes.add(e.target)
              q.push(e.target)
            }
          }
          if (e.target === curr) {
            chainEdges.add(e.id)
            if (!chainNodes.has(e.source)) {
              chainNodes.add(e.source)
              q.push(e.source)
            }
          }
        }
      }
      // Only dim when the focused node actually has connections or is a funnel card
      if (chainNodes.size <= 1 && !visibleSet) {
        chainNodes = null
        chainEdges = null
      }
    }

    const mappedNodes = nodes.map((node) => {
      const passesFilter = !visibleSet || visibleSet.has(node.id)
      const inChain = !chainNodes || chainNodes.has(node.id)
      const dimmed = !passesFilter || !inChain
      return {
        ...node,
        style: {
          ...node.style,
          opacity: dimmed ? 0.22 : 1,
          transition: 'opacity 180ms ease',
        },
      }
    })

    const mappedEdges = edges.map((edge) => {
      const inChain = !chainEdges || chainEdges.has(edge.id)
      const passesFilter =
        !visibleSet || (visibleSet.has(edge.source) && visibleSet.has(edge.target))
      const highlighted = Boolean(chainEdges && chainEdges.has(edge.id))
      return {
        ...edge,
        animated: highlighted || edge.animated,
        style: {
          ...edge.style,
          opacity: inChain && passesFilter ? 1 : 0.14,
          strokeWidth: highlighted ? 2.5 : undefined,
          transition: 'opacity 180ms ease',
        },
      }
    })

    return { displayNodes: mappedNodes, displayEdges: mappedEdges }
  }, [nodes, edges, activeFocusNodeId, funnelFilterMode])

  const handleAutoLayoutFunnels = useCallback(() => {
    const funnelNodes = nodes.filter(
      (n) => n.type === 'adcreative' || n.type === 'link',
    )
    if (funnelNodes.length === 0) return

    const funnelSet = new Set(funnelNodes.map((n) => n.id))
    const nodeMap = new Map(funnelNodes.map((n) => [n.id, n]))
    const visited = new Set<string>()
    const components: BoardNode[][] = []

    for (const n of funnelNodes) {
      if (visited.has(n.id)) continue
      const comp: BoardNode[] = []
      const q = [n.id]
      visited.add(n.id)
      while (q.length > 0) {
        const curr = q.shift()!
        const nodeObj = nodeMap.get(curr)
        if (nodeObj) comp.push(nodeObj)
        for (const e of edges) {
          if (e.source === curr && funnelSet.has(e.target) && !visited.has(e.target)) {
            visited.add(e.target)
            q.push(e.target)
          }
          if (e.target === curr && funnelSet.has(e.source) && !visited.has(e.source)) {
            visited.add(e.source)
            q.push(e.source)
          }
        }
      }
      components.push(comp)
    }

    const stageCol = (n: BoardNode) => {
      if (n.type === 'adcreative') return 0
      if (n.type === 'link') {
        if (n.data.funnelStage === 'presell') return 1
        if (n.data.funnelStage === 'checkout') return 3
        return 2
      }
      return 2
    }

    const nextPositions = new Map<string, { x: number; y: number }>()
    let cursorY = 120

    for (const comp of components) {
      const cols = new Map<number, BoardNode[]>()
      for (const n of comp) {
        const c = stageCol(n)
        const list = cols.get(c) || []
        list.push(n)
        cols.set(c, list)
      }
      const sortedColKeys = Array.from(cols.keys()).sort((a, b) => a - b)
      let maxRows = 1
      sortedColKeys.forEach((colKey, colIdx) => {
        const list = cols.get(colKey) || []
        maxRows = Math.max(maxRows, list.length)
        list.forEach((n, rowIdx) => {
          nextPositions.set(n.id, {
            x: 120 + colIdx * 420,
            y: cursorY + rowIdx * 440,
          })
        })
      })
      cursorY += maxRows * 440 + 120
    }

    setNodes((prev) =>
      prev.map((n) => {
        const pos = nextPositions.get(n.id)
        return pos ? { ...n, position: pos } : n
      }),
    )

    const tree = sharedTreeRef.current
    if (tree) {
      const now = Date.now()
      for (const [id, pos] of nextPositions.entries()) {
        const rec = tree.nodes.find((n) => n.id === id)
        if (rec) {
          rec.position = pos
          rec.updatedAt = now
        }
      }
      scheduleSharedSave()
    } else {
      void runPersist(async () => {
        await Promise.all(
          Array.from(nextPositions.entries()).map(([id, pos]) =>
            updateNodePositionRecord(id, pos),
          ),
        )
      })
    }

    showToast('Funis organizados da esquerda para a direita!')
    setTimeout(() => {
      void fitView({ padding: 0.2, duration: 350 })
    }, 60)
  }, [nodes, edges, setNodes, sharedTreeRef, scheduleSharedSave, runPersist, showToast, fitView])

  const actionsValue = useMemo(
    () => ({
      updateNodeData,
      deleteNode,
      updateEdgeData,
      deleteEdge,
      openBoard: handleOpenBoard,
      openDocument,
      mapAdLandingPage,
      spawnConnectedCheckout,
      openFunnelStoryboard,
      subboardItemCounts,
      sharePermission,
      canEdit,
      canDownload,
    }),
    [
      updateNodeData,
      deleteNode,
      updateEdgeData,
      deleteEdge,
      handleOpenBoard,
      openDocument,
      mapAdLandingPage,
      spawnConnectedCheckout,
      openFunnelStoryboard,
      subboardItemCounts,
      sharePermission,
      canEdit,
      canDownload,
    ],
  )

  return (
    <BoardActionsContext.Provider value={actionsValue}>
      <div
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        className="relative w-screen h-screen bg-[#0A0A0C] overflow-hidden select-none"
      >
        {shareLoadError && (
          <div className="fixed inset-0 z-50 bg-[#0A0A0C]/95 flex flex-col items-center justify-center p-6 text-center">
            <div className="max-w-md rounded-2xl bg-[#141419] border border-white/12 p-6 shadow-2xl flex flex-col items-center gap-3">
              <p className="text-[15px] font-semibold text-zinc-100">
                Link compartilhado indisponível
              </p>
              <p className="text-[12.5px] text-zinc-400">{shareLoadError}</p>
              <button
                type="button"
                onClick={() => {
                  window.location.href = '/'
                }}
                className="mt-2 px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-[12.5px] font-medium transition-colors cursor-pointer"
              >
                Voltar ao meu Workspace
              </button>
            </div>
          </div>
        )}

        {isReady && !shareLoadError && (
          <ReactFlow<BoardNode, BoardEdge>
            nodes={displayNodes}
            edges={displayEdges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeMouseEnter={(_, node) => setHoveredNodeId(node.id)}
            onNodeMouseLeave={() => setHoveredNodeId(null)}
            onNodeDragStart={canEdit ? handleNodeDragStart : undefined}
            onNodeDragStop={canEdit ? handleNodeDragStop : undefined}
            onNodesDelete={canEdit ? handleNodesDelete : undefined}
            onEdgesDelete={canEdit ? handleEdgesDelete : undefined}
            onConnect={canEdit ? handleConnect : undefined}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            nodesDraggable={canEdit}
            nodesConnectable={canEdit}
            elementsSelectable={true}
            panOnDrag={!isDrawMode}
            connectionMode={ConnectionMode.Loose}
            defaultEdgeOptions={{
              type: 'labeled',
              markerEnd: { type: MarkerType.ArrowClosed, color: '#52525B' },
            }}
            fitView
            fitViewOptions={{ padding: 0.28 }}
            minZoom={0.2}
            maxZoom={2}
            deleteKeyCode={canEdit ? ['Delete', 'Backspace'] : null}
            proOptions={{ hideAttribution: true }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={22}
              size={1.25}
              color="#1E1E26"
            />
            <DrawOverlay
              drawings={drawings}
              isDrawMode={isDrawMode}
              onAddDrawing={handleAddDrawing}
              onClearDrawings={handleClearDrawings}
              onExitDrawMode={() => setIsDrawMode(false)}
            />
            <MiniMap
              position="bottom-right"
              pannable
              zoomable
              maskColor="rgba(10, 10, 12, 0.72)"
              nodeColor={(node) => {
                if (node.type === 'adcreative') return '#6366f1'
                if (node.type === 'link') {
                  const stage = (node.data as LinkNodeData).funnelStage
                  if (stage === 'presell') return '#f59e0b'
                  if (stage === 'checkout') return '#10b981'
                  if (stage === 'vsl') return '#8b5cf6'
                }
                const accent = (node.data as { accent?: NoteAccentColor } | undefined)
                  ?.accent
                return ACCENT_MINIMAP_COLORS[accent ?? 'neutral']
              }}
              style={{ width: 164, height: 108, marginBottom: 16, marginRight: 16 }}
            />
            <Controls
              position="bottom-right"
              showInteractive={false}
              style={{ marginBottom: 136, marginRight: 16 }}
            />
          </ReactFlow>
        )}

        {/* Floating Top Bar */}
        <div className="no-print pointer-events-none fixed top-4 left-4 right-4 z-20 flex justify-between items-start">
          <TopBar
            breadcrumbs={breadcrumbs}
            onNavigate={handleOpenBoard}
            saveStatus={saveStatus}
            nodeCount={nodes.length}
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onOpenSearch={() => setIsSearchOpen(true)}
            onOpenTemplates={() => setIsTemplatesOpen(true)}
            unsortedCount={unsortedItems.length}
            isUnsortedOpen={isUnsortedOpen}
            onToggleUnsorted={() => {
              setIsUnsortedOpen((prev) => !prev)
              setIsTrashOpen(false)
            }}
            onExportPng={() => void handleExportPng()}
            onExportMarkdown={handleExportMarkdown}
            onExportPdf={handleExportPdf}
            onExportBackup={() => void handleExportBackup()}
            onExportZip={() => void handleExportZip()}
            onImportBackup={(file) => void handleImportBackup(file)}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onOpenShare={() => setIsShareOpen(true)}
            sharePermission={sharePermission}
          />
        </div>

        {/* Floating Left Tool Dock */}
        {canEdit && (
          <div className="no-print pointer-events-none fixed left-4 top-[74px] z-20">
            <ToolDock
              onAddNote={createNoteNearCenter}
              onAddDocument={createDocumentNearCenter}
              onAddLink={() => createLinkNearCenter()}
              onAddTodo={createTodoNearCenter}
              onAddSubboard={createSubboardNearCenter}
              onAddColumn={createColumnNearCenter}
              onAddSwatch={createSwatchNearCenter}
              onAddComment={createCommentNearCenter}
              onAddImages={(files) => void createImageNodesFromFiles(files)}
              onAddFiles={(files) => void createFileNodesFromFiles(files)}
              onOpenTemplates={() => setIsTemplatesOpen(true)}
              onFitView={handleFitView}
              isDrawMode={isDrawMode}
              onToggleDrawMode={() => setIsDrawMode((prev) => !prev)}
              trashCount={trashItems.length}
              isTrashOpen={isTrashOpen}
              onToggleTrash={() => {
                setIsTrashOpen((prev) => !prev)
                setIsUnsortedOpen(false)
              }}
            />
          </div>
        )}

        {/* Multi-Select Alignment Bar */}
        {canEdit && selectedNodes.length >= 2 && (
          <div className="no-print fixed bottom-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 bg-[#141418]/95 border border-white/10 backdrop-blur-md rounded-xl px-2 py-1.5 shadow-xl">
            <span className="px-2 text-[11px] font-mono text-zinc-400 select-none">
              {selectedNodes.length} sel.
            </span>
            <div className="h-4 w-px bg-white/10 mx-0.5" />
            <button
              type="button"
              onClick={() => alignSelectedNodes('horizontal')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium text-zinc-200 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
              title="Alinhar selecionados em linha horizontal"
            >
              <Columns3 className="w-3.5 h-3.5 text-indigo-300" />
              <span>Alinhar Horizontal</span>
            </button>
            <button
              type="button"
              onClick={() => alignSelectedNodes('vertical')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium text-zinc-200 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
              title="Alinhar selecionados em coluna vertical"
            >
              <Rows3 className="w-3.5 h-3.5 text-emerald-300" />
              <span>Alinhar Vertical</span>
            </button>
            <button
              type="button"
              onClick={() => alignSelectedNodes('grid')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium text-zinc-200 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
              title="Organizar selecionados em grade (3 colunas)"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-amber-300" />
              <span>Organizar em Grade</span>
            </button>
          </div>
        )}

        {/* Floating Funnel HUD */}
        <FunnelHud
          adsCount={funnelStats.adsCount}
          pagesCount={funnelStats.pagesCount}
          checkoutsCount={funnelStats.checkoutsCount}
          ticketLabel={funnelStats.ticketLabel}
          filterMode={funnelFilterMode}
          onChangeFilter={setFunnelFilterMode}
          onAutoLayoutFunnels={handleAutoLayoutFunnels}
          canEdit={canEdit}
        />

        {/* Subtle Feedback Toast */}
        {toastMessage && (
          <div
            className={`no-print pointer-events-none fixed left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 rounded-full bg-[#16161C]/95 border border-indigo-400/30 text-[12px] font-medium text-zinc-100 shadow-[0_12px_32px_rgba(0,0,0,0.65)] backdrop-blur-md transition-all ${
              selectedNodes.length >= 2 ? 'bottom-16' : 'bottom-6'
            }`}
          >
            {toastMessage}
          </div>
        )}

        {/* Trash Drawer */}
        <TrashDrawer
          isOpen={isTrashOpen}
          items={trashItems}
          onClose={() => setIsTrashOpen(false)}
          onRestore={(id) => void handleRestoreFromTrash(id)}
          onDeleteForever={(id) => void handleDeleteTrashForever(id)}
          onEmptyTrash={() => void handleEmptyTrash()}
        />

        {/* Unsorted Drawer */}
        <UnsortedDrawer
          isOpen={isUnsortedOpen}
          items={unsortedItems}
          onClose={() => setIsUnsortedOpen(false)}
          onAdd={(text) => void handleAddUnsorted(text)}
          onSendToBoard={(item) => void handleSendUnsortedToBoard(item)}
          onDelete={(id) => void handleDeleteUnsorted(id)}
        />

        {/* Global Search Modal */}
        <SearchModal
          isOpen={isSearchOpen}
          onClose={() => setIsSearchOpen(false)}
          onSelectBoard={handleOpenBoard}
        />

        {/* Templates Modal */}
        <TemplatesModal
          isOpen={isTemplatesOpen}
          onClose={() => setIsTemplatesOpen(false)}
          onSelectTemplate={(template) => void handleSelectTemplate(template)}
        />

        {/* Settings & Cloud Sync Modal */}
        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          onCloudPulled={handleCloudPulled}
        />

        {/* Share Board Modal */}
        <ShareModal
          isOpen={isShareOpen}
          onClose={() => setIsShareOpen(false)}
          boardId={currentBoardId}
          boardTitle={currentBoardTitle}
        />

        {/* Funnel Storyboard Modal */}
        <FunnelStoryboardModal
          open={Boolean(storyboardRootNodeId)}
          rootNodeId={storyboardRootNodeId}
          nodes={nodes}
          edges={edges}
          onClose={() => setStoryboardRootNodeId(null)}
        />

        {/* Document Full Editor Modal */}
        <DocumentEditorModal
          node={activeDocumentNode}
          onClose={() => setActiveDocumentId(null)}
          onChangeTitle={(title) => {
            if (activeDocumentNode) {
              updateNodeData(activeDocumentNode.id, { title })
            }
          }}
          onChangeContent={(content) => {
            if (activeDocumentNode) {
              updateNodeData(activeDocumentNode.id, { content })
            }
          }}
        />
      </div>
    </BoardActionsContext.Provider>
  )
}
