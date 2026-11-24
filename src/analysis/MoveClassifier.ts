import type { EngineScore } from '../engine/UciParser'

export type MoveClassification = 'Best' | 'Good' | 'Inaccuracy' | 'Mistake' | 'Blunder'

export function classifyMove(
  before: EngineScore,
  after: EngineScore,
  mover: 'w' | 'b',
  playedBestMove: boolean,
): MoveClassification {
  if (playedBestMove) return 'Best'

  const sign = mover === 'w' ? 1 : -1
  const beforeForMover = scoreAsCentipawns(before) * sign
  const afterForMover = scoreAsCentipawns(after) * sign
  const loss = beforeForMover - afterForMover

  if (beforeForMover >= 600 && afterForMover >= 400) return 'Good'
  if (loss < 50) return 'Good'
  if (loss < 130) return 'Inaccuracy'
  if (loss < 280) return 'Mistake'
  return 'Blunder'
}

function scoreAsCentipawns(score: EngineScore): number {
  if (score.kind === 'cp') return score.value
  if (score.value === 0) return 0

  const magnitude = 10_000 - Math.min(Math.abs(score.value), 50) * 100
  return Math.sign(score.value) * magnitude
}
