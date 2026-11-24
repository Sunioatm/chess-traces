import { Chess } from 'chess.js'

export type EngineScore =
  | { kind: 'cp'; value: number }
  | { kind: 'mate'; value: number }

export interface EngineAnalysis {
  fen: string
  score: EngineScore
  depth: number
  bestMove: string | null
  pv: string[]
  complete: boolean
}

export function parseUciInfo(line: string, fen: string): EngineAnalysis | null {
  const tokens = line.trim().split(/\s+/)
  const depthIndex = tokens.indexOf('depth')
  const scoreIndex = tokens.indexOf('score')
  const pvIndex = tokens.indexOf('pv')
  if (depthIndex < 0 || scoreIndex < 0 || pvIndex < 0) return null

  const depth = Number(tokens[depthIndex + 1])
  const scoreValue = Number(tokens[scoreIndex + 2])
  const scoreKind = tokens[scoreIndex + 1]
  if (!Number.isFinite(depth) || !Number.isFinite(scoreValue)) return null
  if (scoreKind !== 'cp' && scoreKind !== 'mate') return null

  const sideToMove = fen.split(' ')[1]
  if (sideToMove !== 'w' && sideToMove !== 'b') return null
  const whitePerspectiveValue = sideToMove === 'w' ? scoreValue : -scoreValue
  const pv = tokens.slice(pvIndex + 1)
  const score: EngineScore =
    scoreKind === 'cp'
      ? { kind: 'cp', value: whitePerspectiveValue }
      : { kind: 'mate', value: whitePerspectiveValue }

  return { fen, score, depth, bestMove: pv[0] ?? null, pv, complete: false }
}

export function toSanVariation(fen: string, moves: string[]): string[] {
  const position = new Chess(fen)
  const sanMoves: string[] = []

  for (const uci of moves) {
    const match = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(uci)
    if (!match) break

    try {
      const move = position.move({
        from: match[1],
        to: match[2],
        ...(match[3] ? { promotion: match[3] } : {}),
      })
      sanMoves.push(move.san)
    } catch {
      break
    }
  }

  return sanMoves
}
