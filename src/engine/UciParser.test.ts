import { describe, expect, it } from 'vitest'
import { parseUciInfo, toSanVariation } from './UciParser'

describe('UCI analysis parsing', () => {
  it('normalizes centipawn evaluations to White perspective', () => {
    const whiteToMove = parseUciInfo(
      'info depth 14 score cp 63 nodes 150 pv e2e4 e7e5 g1f3',
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    )
    const blackToMove = parseUciInfo(
      'info depth 14 score cp 63 nodes 150 pv e7e5 g1f3 b8c6',
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    )

    expect(whiteToMove?.score).toEqual({ kind: 'cp', value: 63 })
    expect(blackToMove?.score).toEqual({ kind: 'cp', value: -63 })
    expect(blackToMove?.depth).toBe(14)
    expect(blackToMove?.pv).toEqual(['e7e5', 'g1f3', 'b8c6'])
  })

  it('keeps mate scores distinct and flips their perspective', () => {
    const result = parseUciInfo(
      'info depth 22 score mate 3 pv e2e4 e7e5',
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 1',
    )

    expect(result?.score).toEqual({ kind: 'mate', value: -3 })
  })

  it('converts only legal principal-variation moves to SAN', () => {
    expect(
      toSanVariation(
        'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        ['e2e4', 'e7e5', 'g1f3'],
      ),
    ).toEqual(['e4', 'e5', 'Nf3'])
  })
})
