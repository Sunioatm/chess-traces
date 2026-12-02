import { Chess } from 'chess.js'
import { createMoveTree, type MoveTree } from './MoveTree'

export interface GameSession {
  pgn: string
  headers: Record<string, string>
  tree: MoveTree
  currentNodeId: string
}

export function createGameSession(pgn: string): GameSession {
  if (!pgn.trim()) throw new Error('Paste or choose a PGN file to import.')

  const game = new Chess()
  game.loadPgn(pgn, { strict: true })

  return {
    pgn: game.pgn(),
    headers: game.getHeaders(),
    tree: createMoveTree(game),
    currentNodeId: 'root',
  }
}

export function createNewGameSession(): GameSession {
  const game = new Chess()
  game.setHeader('Event', 'Self-play')
  game.setHeader('White', 'White')
  game.setHeader('Black', 'Black')
  game.setHeader('Result', '*')
  const tree = createMoveTree(game)

  return {
    pgn: game.pgn(),
    headers: game.getHeaders(),
    tree,
    currentNodeId: tree.rootId,
  }
}
