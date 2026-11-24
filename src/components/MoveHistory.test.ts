import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { createGameSession } from '../chess/GameSession'
import { getMainline } from '../chess/MoveTree'
import { buildMoveRows } from './moveHistoryModel'

describe('move history rows', () => {
  it('keeps standard white and black moves on the same row', () => {
    const session = createGameSession('1. e4 e5 2. Nf3 *')
    const rows = buildMoveRows(getMainline(session.tree))

    expect(rows.map((row) => [row.number, row.white?.san, row.black?.san])).toEqual([
      [1, 'e4', 'e5'],
      [2, 'Nf3', undefined],
    ])
  })

  it('shows a custom FEN that starts with Black to move at its correct move number', () => {
    const game = new Chess('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 10')
    game.setHeader('SetUp', '1')
    game.setHeader('FEN', game.fen())
    game.move('e5')
    game.move('Nf3')
    const session = createGameSession(game.pgn())
    const rows = buildMoveRows(getMainline(session.tree))

    expect(rows.map((row) => [row.number, row.white?.san, row.black?.san])).toEqual([
      [10, undefined, 'e5'],
      [11, 'Nf3', undefined],
    ])
  })
})
