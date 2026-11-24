import type { MoveNode } from '../chess/MoveTree'
import type { EngineAnalysis } from '../engine/UciParser'

interface EvaluationGraphProps {
  mainline: MoveNode[]
  analyses: Record<string, EngineAnalysis>
  currentNodeId: string
  onNavigate: (nodeId: string) => void
}

export function EvaluationGraph({ mainline, analyses, currentNodeId, onNavigate }: EvaluationGraphProps) {
  const plotted = mainline.flatMap((node, index) => {
    const analysis = analyses[node.fen]
    if (!analysis) return []
    const score = analysis.score.kind === 'cp'
      ? analysis.score.value
      : Math.sign(analysis.score.value) * 1400
    const x = mainline.length <= 1 ? 300 : 16 + (index / (mainline.length - 1)) * 568
    const y = 44 - (Math.max(-1200, Math.min(1200, score)) / 1200) * 36
    return [{ node, x, y }]
  })
  const path = plotted.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`).join(' ')
  const selectedIndex = mainline.findIndex((node) => node.id === currentNodeId)
  const selectedX = selectedIndex < 0 || mainline.length <= 1
    ? null
    : 16 + (selectedIndex / (mainline.length - 1)) * 568

  return (
    <section className="graph-card">
      <div className="graph-heading">
        <div><p className="eyebrow">White perspective</p><h2>Evaluation</h2></div>
        <div className="graph-legend"><span className="legend-white" /> White advantage <span className="legend-black" /> Black advantage</div>
      </div>
      {plotted.length < 2 ? (
        <div className="graph-empty"><span>Run a game review to map the momentum.</span></div>
      ) : (
        <svg className="evaluation-graph" viewBox="0 0 600 88" role="img" aria-label="Game evaluation graph">
          <rect x="0" y="8" width="600" height="36" className="graph-white-zone" />
          <rect x="0" y="44" width="600" height="36" className="graph-black-zone" />
          <line x1="0" y1="44" x2="600" y2="44" className="graph-zero-line" />
          {selectedX !== null && <line x1={selectedX} y1="8" x2={selectedX} y2="80" className="graph-current-line" />}
          <path d={path} className="graph-line" />
          {plotted.map(({ node, x, y }) => (
            <circle
              key={node.id}
              cx={x}
              cy={y}
              r={node.id === currentNodeId ? 4.8 : 3}
              className={node.id === currentNodeId ? 'graph-point graph-point-current' : 'graph-point'}
              role="button"
              tabIndex={0}
              aria-label={`Go to ply ${node.ply}`}
              onClick={() => onNavigate(node.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onNavigate(node.id)
                }
              }}
            />
          ))}
        </svg>
      )}
      <div className="graph-axis"><span>Start</span><span>{Math.max(0, mainline.length - 1)} plies</span></div>
    </section>
  )
}
