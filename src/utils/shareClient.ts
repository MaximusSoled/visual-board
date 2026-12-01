import { db } from '../db/boardDb'
import type {
  BoardEdgeRecord,
  BoardNodeRecord,
  BoardRecord,
  DrawingRecord,
  SharePermission,
} from '../types/board'

export interface SharedBoardPayload {
  version: number
  rootBoardId: string
  boards: BoardRecord[]
  nodes: BoardNodeRecord[]
  edges: BoardEdgeRecord[]
  drawings: DrawingRecord[]
}

export interface SharedBoardResponse {
  ok: boolean
  token: string
  boardId: string
  title: string
  permission: SharePermission
  payload: SharedBoardPayload
}

/**
 * Collects the target board and all descendant sub-boards (boards, nodes, edges, drawings)
 * so sharing a funnel or folder includes its entire subtree.
 */
export async function collectBoardSubtreePayload(
  rootBoardId: string,
): Promise<SharedBoardPayload> {
  const boards: BoardRecord[] = []
  const nodes: BoardNodeRecord[] = []
  const edges: BoardEdgeRecord[] = []
  const drawings: DrawingRecord[] = []

  const visited = new Set<string>()
  const queue: string[] = [rootBoardId]

  while (queue.length > 0) {
    const boardId = queue.shift()!
    if (!boardId || visited.has(boardId)) continue
    visited.add(boardId)

    const [board, boardNodes, boardEdges, boardDrawings] = await Promise.all([
      db.boards.get(boardId),
      db.nodes.where('boardId').equals(boardId).toArray(),
      db.edges.where('boardId').equals(boardId).toArray(),
      db.drawings.where('boardId').equals(boardId).toArray(),
    ])

    if (board) {
      boards.push(board)
    }
    nodes.push(...boardNodes)
    edges.push(...boardEdges)
    drawings.push(...boardDrawings)

    for (const node of boardNodes) {
      if (
        node.type === 'subboard' &&
        typeof node.data?.targetBoardId === 'string' &&
        node.data.targetBoardId &&
        !visited.has(node.data.targetBoardId)
      ) {
        queue.push(node.data.targetBoardId)
      }
    }
  }

  return {
    version: 1,
    rootBoardId,
    boards,
    nodes,
    edges,
    drawings,
  }
}

export async function createShareLink(params: {
  boardId: string
  title: string
  permission: SharePermission
  payload: SharedBoardPayload
}): Promise<{ ok: true; token: string }> {
  const res = await fetch('/api/share', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  })

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean
    token?: string
    error?: string
  }

  if (!res.ok || !data.ok || !data.token) {
    throw new Error(data.error || 'Falha ao gerar link de compartilhamento.')
  }

  return { ok: true, token: data.token }
}

export async function fetchSharedBoard(
  token: string,
): Promise<SharedBoardResponse> {
  const res = await fetch(`/api/share?token=${encodeURIComponent(token)}`)
  const data = (await res.json().catch(() => ({}))) as Partial<SharedBoardResponse> & {
    error?: string
  }

  if (!res.ok || !data.ok || !data.payload) {
    throw new Error(data.error || 'Link de compartilhamento inválido ou expirado.')
  }

  return data as SharedBoardResponse
}

export async function updateSharedBoard(
  token: string,
  payload: SharedBoardPayload,
): Promise<{ ok: true; token: string }> {
  const res = await fetch(`/api/share?token=${encodeURIComponent(token)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ payload }),
  })

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean
    token?: string
    error?: string
  }

  if (!res.ok || !data.ok || !data.token) {
    throw new Error(data.error || 'Falha ao salvar alterações no link compartilhado.')
  }

  return { ok: true, token: data.token }
}
