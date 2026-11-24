import { describe, expect, it } from 'vitest'
import { createGameSession } from './GameSession'

describe('game session import', () => {
  it('parses a standard PGN and retains headers and every mainline move', () => {
    const session = createGameSession(
      '[White "Player1"]\n[Black "Player2"]\n[Result "*"]\n\n1. e4 e5 2. Nf3 Nc6 *',
    )

    expect(session.headers.White).toBe('Player1')
    expect(session.headers.Black).toBe('Player2')
    expect(session.tree.nodes[session.tree.rootId].childrenIds).toHaveLength(1)
    expect(Object.values(session.tree.nodes).map((node) => node.san)).toEqual([
      null,
      'e4',
      'e5',
      'Nf3',
      'Nc6',
    ])
  })

  it('preserves a PGN custom starting FEN', () => {
    const fen = '7k/P7/8/8/8/8/8/7K w - - 0 1'
    const session = createGameSession(
      `[SetUp "1"]\n[FEN "${fen}"]\n[Result "*"]\n\n1. a8=Q+ *`,
    )

    expect(session.tree.nodes[session.tree.rootId].fen).toBe(fen)
    expect(Object.values(session.tree.nodes).at(-1)?.san).toBe('a8=Q+')
  })

  it('rejects empty or invalid PGN with an actionable error', () => {
    expect(() => createGameSession('  ')).toThrow('Paste or choose a PGN file')
    expect(() => createGameSession('1. e5')).toThrow()
  })
})
