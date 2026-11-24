import { Chess, DEFAULT_POSITION } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { appendMove, createMoveTree, getMainline, getPath } from './MoveTree'

describe('move tree', () => {
  it('keeps the imported mainline when an alternative line is added', () => {
    const game = new Chess()
    game.loadPgn('1. e4 e5 2. Nf3 Nc6 *')
    const tree = createMoveTree(game)
    const e5NodeId = getMainline(tree)[2].id

    const alternative = appendMove(tree, e5NodeId, 'f1c4')
    const nested = appendMove(alternative.tree, alternative.nodeId, 'd7d6')

    expect(getPath(nested.tree, nested.nodeId).map((node) => node.san)).toEqual([
      null,
      'e4',
      'e5',
      'Bc4',
      'd6',
    ])
    expect(getMainline(nested.tree).map((node) => node.san)).toEqual([
      null,
      'e4',
      'e5',
      'Nf3',
      'Nc6',
    ])
  })

  it('reuses an existing child when the same variation move is replayed', () => {
    const tree = createMoveTree(new Chess())
    const first = appendMove(tree, tree.rootId, 'e2e4')
    const second = appendMove(first.tree, tree.rootId, 'e2e4')

    expect(second.nodeId).toBe(first.nodeId)
    expect(Object.keys(second.tree.nodes)).toHaveLength(2)
  })

  it('preserves custom starting positions and promotion moves', () => {
    const customFen = '7k/P7/8/8/8/8/8/7K w - - 0 1'
    const game = new Chess(customFen)
    game.setHeader('SetUp', '1')
    game.setHeader('FEN', customFen)
    game.move({ from: 'a7', to: 'a8', promotion: 'q' })

    const tree = createMoveTree(game)
    const promoted = getMainline(tree)[1]

    expect(tree.nodes[tree.rootId].fen).toBe(customFen)
    expect(promoted.san).toBe('a8=Q+')
    expect(promoted.uci).toBe('a7a8q')
    expect(promoted.fen).toBe(game.fen())
  })

  it('starts standard games from the normal initial position', () => {
    const tree = createMoveTree(new Chess())

    expect(tree.nodes[tree.rootId].fen).toBe(DEFAULT_POSITION)
    expect(getMainline(tree)).toHaveLength(1)
  })
})
