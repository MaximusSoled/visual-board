import type { Edge, Node } from '@xyflow/react'

export type NoteAccentColor = 'neutral' | 'indigo' | 'emerald' | 'amber' | 'rose'

export type NoteNodeData = {
  title: string
  body: string
  accent: NoteAccentColor
}

export type SubboardIconKey = string

export type SubboardNodeData = {
  title: string
  targetBoardId: string
  accent: NoteAccentColor
  icon?: string
  color?: string
}

export type ColumnItem = {
  id: string
  title: string
  body: string
  accent: NoteAccentColor
}

export type ColumnNodeData = {
  title: string
  accent: NoteAccentColor
  items: ColumnItem[]
}

export type ImageNodeData = {
  src: string
  caption: string
  fileName?: string
  width?: number
}

export type FunnelStage =
  | 'ad'
  | 'presell'
  | 'vsl'
  | 'checkout'
  | 'upsell'
  | 'thankyou'

export type LinkNodeData = {
  url: string
  title: string
  description: string
  accent: NoteAccentColor
  funnelStage?: FunnelStage
  price?: string
  checkoutProduct?: string
  checkoutPrice?: string
  orderBumpName?: string
  orderBumpPrice?: string
  screenshots?: string[]
  mobileScreenshots?: string[]
  capturedVideoUrl?: string
  capturedSnapshotUrl?: string
  captureStatus?: 'idle' | 'capturing' | 'done' | 'error'
  captureNote?: string
  width?: number
}

export type TodoItem = {
  id: string
  text: string
  done: boolean
}

export type TodoNodeData = {
  title: string
  items: TodoItem[]
  accent: NoteAccentColor
}

export type DocumentNodeData = {
  title: string
  content: string
  accent: NoteAccentColor
}

export type SwatchNodeData = {
  color: string
  label: string
}

export type CommentNodeData = {
  author: string
  text: string
  resolved: boolean
}

export type FileNodeData = {
  name: string
  mimeType: string
  size: number
  dataUrl: string
}

export type AdCreativeNodeData = {
  rank: number
  advertiserName: string
  libraryId: string
  duplicateCount: number
  daysOnline: number
  startedAtText: string
  adText: string
  videoUrl: string
  fileName: string
  sourceLibraryUrl?: string
  mediaType?: 'video' | 'image'
  imageUrl?: string
  ctaUrl?: string
}

export type NoteNode = Node<NoteNodeData, 'note'>
export type SubboardNode = Node<SubboardNodeData, 'subboard'>
export type ColumnNode = Node<ColumnNodeData, 'column'>
export type ImageNode = Node<ImageNodeData, 'image'>
export type LinkNode = Node<LinkNodeData, 'link'>
export type TodoNode = Node<TodoNodeData, 'todo'>
export type DocumentNode = Node<DocumentNodeData, 'document'>
export type SwatchNode = Node<SwatchNodeData, 'swatch'>
export type CommentNode = Node<CommentNodeData, 'comment'>
export type FileNode = Node<FileNodeData, 'file'>
export type AdCreativeNode = Node<AdCreativeNodeData, 'adcreative'>

export type BoardNode =
  | NoteNode
  | SubboardNode
  | ColumnNode
  | ImageNode
  | LinkNode
  | TodoNode
  | DocumentNode
  | SwatchNode
  | CommentNode
  | FileNode
  | AdCreativeNode

export type BoardNodeData =
  | NoteNodeData
  | SubboardNodeData
  | ColumnNodeData
  | ImageNodeData
  | LinkNodeData
  | TodoNodeData
  | DocumentNodeData
  | SwatchNodeData
  | CommentNodeData
  | FileNodeData
  | AdCreativeNodeData

export type BoardNodeDataPatch =
  | Partial<NoteNodeData>
  | Partial<SubboardNodeData>
  | Partial<ColumnNodeData>
  | Partial<ImageNodeData>
  | Partial<LinkNodeData>
  | Partial<TodoNodeData>
  | Partial<DocumentNodeData>
  | Partial<SwatchNodeData>
  | Partial<CommentNodeData>
  | Partial<FileNodeData>
  | Partial<AdCreativeNodeData>

export type BoardEdgeData = {
  label?: string
  dashed?: boolean
  color?: string
}

export type BoardEdge = Edge<BoardEdgeData>

export interface BoardBreakdownCount {
  boards: number
  cards: number
}

export interface BoardRecord {
  id: string
  title: string
  parentId: string | null
  createdAt: number
  updatedAt: number
}

export interface BoardNodeRecord {
  id: string
  boardId: string
  type: string
  position: { x: number; y: number }
  data: Record<string, unknown>
  createdAt: number
  updatedAt: number
}

export interface BoardEdgeRecord {
  id: string
  boardId: string
  source: string
  target: string
  sourceHandle?: string | null
  targetHandle?: string | null
  type: string
  data: Record<string, unknown>
}

export interface DrawingPoint {
  x: number
  y: number
}

export interface DrawingRecord {
  id: string
  boardId: string
  points: DrawingPoint[]
  color: string
  width: number
  createdAt: number
  updatedAt: number
}

export interface TrashRecord {
  id: string
  originalBoardId: string
  node: BoardNodeRecord
  deletedAt: number
}

export interface UnsortedRecord {
  id: string
  text: string
  createdAt: number
}

export interface SearchResultItem {
  kind: 'board' | 'node'
  id: string
  boardId: string
  boardTitle: string
  title: string
  snippet: string
  nodeType?: string
}

export interface WorkspaceBackupPayload {
  version: number
  exportedAt: number
  boards: BoardRecord[]
  nodes: BoardNodeRecord[]
  edges: BoardEdgeRecord[]
  drawings?: DrawingRecord[]
  trash?: TrashRecord[]
  unsorted?: UnsortedRecord[]
}

export type SaveStatus = 'idle' | 'saving' | 'saved'

export type SharePermission = 'view' | 'download' | 'edit'
