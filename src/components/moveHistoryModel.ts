import { Chess } from 'chess.js'
import type { MoveNode } from '../chess/MoveTree'

export function buildMoveRows(mainline: MoveNode[]) {
  const rows: Array<{ number: number; white: MoveNode | null; black: MoveNode | null }> = []
  let index = 1

  while (index < mainline.length) {
    const positionBeforeMove = new Chess(mainline[index - 1].fen)
    const number = positionBeforeMove.moveNumber()
    if (positionBeforeMove.turn() === 'b') {
      rows.push({ number, white: null, black: mainline[index] })
      index += 1
      continue
    }

    const white = mainline[index]
    index += 1
    const black = index < mainline.length ? mainline[index] : null
    rows.push({ number, white, black })
    if (black) index += 1
  }

  return rows
}
