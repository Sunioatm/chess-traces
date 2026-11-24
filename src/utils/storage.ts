import { Chess } from 'chess.js'
import { createGameSession, type GameSession } from '../chess/GameSession'
import { getMainline, type MoveNode, type MoveTree } from '../chess/MoveTree'

export interface ChessTracesSettings {
  engineEnabled: boolean
  depth: number
  boardOrientation: 'white' | 'black'
  showBestMove: boolean
  showLegalHints: boolean
  darkMode: boolean
}

export const DEFAULT_SETTINGS: ChessTracesSettings = {
  engineEnabled: true,
  depth: 12,
  boardOrientation: 'white',
  showBestMove: true,
  showLegalHints: true,
  darkMode: true,
}

const STORAGE_KEY = 'chess-traces-session-v1'

export function saveSavedState(
  storage: Pick<Storage, 'setItem'>,
  session: GameSession,
  settings: ChessTracesSettings,
): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, session, settings }))
  } catch {
    // Storage can be full or unavailable. The current game remains usable in memory.
  }
}

export function loadSavedState(
  storage: Pick<Storage, 'getItem'>,
): { session: GameSession; settings: ChessTracesSettings } | null {
  try {
    const serialized = storage.getItem(STORAGE_KEY)
    if (!serialized) return null

    const parsed: unknown = JSON.parse(serialized)
    if (!isRecord(parsed) || parsed.version !== 1) return null
    if (!isRecord(parsed.session) || typeof parsed.session.pgn !== 'string') return null

    const baseSession = createGameSession(parsed.session.pgn)
    const tree = parsed.session.tree
    const currentNodeId = parsed.session.currentNodeId
    if (!isValidTree(tree, baseSession.tree)) return null
    if (typeof currentNodeId !== 'string' || !tree.nodes[currentNodeId]) return null

    const session: GameSession = {
      ...baseSession,
      tree,
      currentNodeId,
    }

    return { session, settings: readSettings(parsed.settings) }
  } catch {
    return null
  }
}

function readSettings(value: unknown): ChessTracesSettings {
  if (!isRecord(value)) return DEFAULT_SETTINGS

  const depth = value.depth
  return {
    engineEnabled:
      typeof value.engineEnabled === 'boolean' ? value.engineEnabled : DEFAULT_SETTINGS.engineEnabled,
    depth:
      typeof depth === 'number' && Number.isInteger(depth) && depth >= 6 && depth <= 20
        ? depth
        : DEFAULT_SETTINGS.depth,
    boardOrientation: value.boardOrientation === 'black' ? 'black' : 'white',
    showBestMove:
      typeof value.showBestMove === 'boolean' ? value.showBestMove : DEFAULT_SETTINGS.showBestMove,
    showLegalHints:
      typeof value.showLegalHints === 'boolean'
        ? value.showLegalHints
        : DEFAULT_SETTINGS.showLegalHints,
    darkMode: typeof value.darkMode === 'boolean' ? value.darkMode : DEFAULT_SETTINGS.darkMode,
  }
}

function isValidTree(value: unknown, importedTree: MoveTree): value is MoveTree {
  if (!isRecord(value) || typeof value.rootId !== 'string' || !isRecord(value.nodes)) return false
  const nodes = value.nodes
  const root = nodes[value.rootId]
  if (!isValidNode(root) || root.parentId !== null || root.fen !== importedTree.nodes[importedTree.rootId].fen) {
    return false
  }

  for (const [id, candidate] of Object.entries(nodes)) {
    if (!isValidNode(candidate) || candidate.id !== id) return false
    try {
      new Chess(candidate.fen)
    } catch {
      return false
    }
    for (const childId of candidate.childrenIds) {
      const child = nodes[childId]
      if (!isValidNode(child) || child.parentId !== id) return false
    }
    if (candidate.parentId !== null) {
      const parent = nodes[candidate.parentId]
      if (!isValidNode(parent) || !parent.childrenIds.includes(id)) return false
    }
  }

  const reachable = new Set<string>()
  const pending = [value.rootId]
  while (pending.length) {
    const id = pending.pop()
    if (!id || reachable.has(id)) continue
    const node = nodes[id]
    if (!isValidNode(node)) return false
    reachable.add(id)
    pending.push(...node.childrenIds)
  }
  if (reachable.size !== Object.keys(nodes).length) return false

  const storedTree = value as unknown as MoveTree
  const actualMainline = getMainline(storedTree)
  const expectedMainline = getMainline(importedTree)
  return (
    actualMainline.length >= expectedMainline.length &&
    expectedMainline.every((node, index) => {
      const stored = actualMainline[index]
      return stored.san === node.san && stored.uci === node.uci && stored.fen === node.fen
    })
  )
}

function isValidNode(value: unknown): value is MoveNode {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    (typeof value.parentId === 'string' || value.parentId === null) &&
    Array.isArray(value.childrenIds) &&
    value.childrenIds.every((id) => typeof id === 'string') &&
    typeof value.fen === 'string' &&
    (typeof value.san === 'string' || value.san === null) &&
    (typeof value.uci === 'string' || value.uci === null) &&
    typeof value.ply === 'number' &&
    Number.isInteger(value.ply) &&
    value.ply >= 0 &&
    typeof value.isMainline === 'boolean'
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
