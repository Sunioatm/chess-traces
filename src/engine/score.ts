import type { EngineScore } from './UciParser'

export function formatScore(score: EngineScore): string {
  if (score.kind === 'mate') return score.value === 0 ? 'M0' : `M${score.value > 0 ? '' : '−'}${Math.abs(score.value)}`
  const pawns = score.value / 100
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`
}

export function scoreToWhiteAdvantage(score: EngineScore): number {
  const centipawns = score.kind === 'mate' ? Math.sign(score.value) * 2000 : score.value
  return 1 / (1 + Math.exp(-centipawns / 400))
}
