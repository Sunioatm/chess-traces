import { Chess, DEFAULT_POSITION, type Move } from 'chess.js'

export interface MoveNode {
  id: string
  parentId: string | null
  childrenIds: string[]
  fen: string
  san: string | null
  uci: string | null
  ply: number
  isMainline: boolean
}

export interface MoveTree {
  rootId: string
  nodes: Record<string, MoveNode>
}

export interface MoveResult {
  tree: MoveTree
  nodeId: string
}

export function createMoveTree(game: Chess): MoveTree {
  const moves = game.history({ verbose: true })
  const headers = game.getHeaders()
  const rootFen = moves[0]?.before ?? headers.FEN ?? DEFAULT_POSITION
  const root: MoveNode = {
    id: 'root',
    parentId: null,
    childrenIds: [],
    fen: rootFen,
    san: null,
    uci: null,
    ply: 0,
    isMainline: true,
  }
  const tree: MoveTree = { rootId: root.id, nodes: { [root.id]: root } }
  let parentId = root.id

  moves.forEach((move, index) => {
    const node = makeNode(move, parentId, index + 1, true)
    tree.nodes[node.id] = node
    tree.nodes[parentId].childrenIds.push(node.id)
    parentId = node.id
  })

  return tree
}

export function appendMove(tree: MoveTree, parentId: string, uci: string): MoveResult {
  const parent = tree.nodes[parentId]
  if (!parent) throw new Error(`Unknown move node: ${parentId}`)

  const existing = parent.childrenIds
    .map((childId) => tree.nodes[childId])
    .find((child) => child.uci === uci)
  const hasMainlineChild = parent.childrenIds.some((childId) => tree.nodes[childId].isMainline)
  if (existing) {
    if (parent.isMainline && !hasMainlineChild && !existing.isMainline) {
      return {
        tree: {
          ...tree,
          nodes: {
            ...tree.nodes,
            [existing.id]: { ...existing, isMainline: true },
          },
        },
        nodeId: existing.id,
      }
    }
    return { tree, nodeId: existing.id }
  }

  const nextPosition = new Chess(parent.fen)
  const move = nextPosition.move(uciToMove(uci))
  const node = makeNode(move, parentId, parent.ply + 1, parent.isMainline && !hasMainlineChild)

  return {
    tree: {
      rootId: tree.rootId,
      nodes: {
        ...tree.nodes,
        [parentId]: { ...parent, childrenIds: [...parent.childrenIds, node.id] },
        [node.id]: node,
      },
    },
    nodeId: node.id,
  }
}

export function getPath(tree: MoveTree, nodeId: string): MoveNode[] {
  const path: MoveNode[] = []
  let current = tree.nodes[nodeId]
  if (!current) throw new Error(`Unknown move node: ${nodeId}`)

  while (current) {
    path.push(current)
    if (current.parentId === null) break
    current = tree.nodes[current.parentId]
    if (!current) throw new Error('Move tree contains an orphaned node')
  }

  return path.reverse()
}

export function getNavigationLine(tree: MoveTree, nodeId: string): MoveNode[] {
  const line = getPath(tree, nodeId)
  let current = tree.nodes[nodeId]

  while (current) {
    const children = current.childrenIds.map((childId) => tree.nodes[childId])
    const next = children.find((child) => child.isMainline) ?? children[0]
    if (!next) break
    line.push(next)
    current = next
  }

  return line
}

export function getMainline(tree: MoveTree): MoveNode[] {
  const line = [tree.nodes[tree.rootId]]
  let current = line[0]

  while (current) {
    const next = current.childrenIds
      .map((childId) => tree.nodes[childId])
      .find((child) => child.isMainline)
    if (!next) break
    line.push(next)
    current = next
  }

  return line
}

function makeNode(move: Move, parentId: string, ply: number, isMainline: boolean): MoveNode {
  return {
    id: isMainline ? `main-${ply}` : `variation-${crypto.randomUUID()}`,
    parentId,
    childrenIds: [],
    fen: move.after,
    san: move.san,
    uci: `${move.from}${move.to}${move.promotion ?? ''}`,
    ply,
    isMainline,
  }
}

function uciToMove(uci: string): { from: string; to: string; promotion?: string } {
  const match = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(uci)
  if (!match) throw new Error(`Invalid UCI move: ${uci}`)

  return {
    from: match[1],
    to: match[2],
    ...(match[3] ? { promotion: match[3] } : {}),
  }
}
