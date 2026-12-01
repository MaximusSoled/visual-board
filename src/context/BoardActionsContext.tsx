import { createContext, useContext } from 'react'
import type {
  BoardBreakdownCount,
  BoardEdgeData,
  BoardNodeDataPatch,
  SharePermission,
} from '../types/board'

export type { BoardNodeDataPatch, SharePermission }

export interface BoardActionsContextValue {
  updateNodeData: (id: string, patch: BoardNodeDataPatch) => void
  deleteNode: (id: string) => void
  updateEdgeData: (id: string, patch: Partial<BoardEdgeData>) => void
  deleteEdge: (id: string) => void
  openBoard: (boardId: string) => void
  openDocument: (nodeId: string) => void
  mapAdLandingPage?: (url: string, sourceNodeId: string) => void
  spawnConnectedCheckout?: (sourceNodeId: string, checkoutUrl: string) => void
  openFunnelStoryboard?: (nodeId: string) => void
  subboardItemCounts: Record<string, BoardBreakdownCount>
  sharePermission?: SharePermission | null
  canEdit: boolean
  canDownload: boolean
}

export const BoardActionsContext = createContext<BoardActionsContextValue | null>(
  null,
)

export function useBoardActions(): BoardActionsContextValue {
  const ctx = useContext(BoardActionsContext)
  if (!ctx) {
    throw new Error('useBoardActions must be used within a BoardActionsContext.Provider')
  }
  return ctx
}
