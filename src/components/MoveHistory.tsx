import { useEffect, useRef } from 'react'
import type { MoveClassification } from '../analysis/MoveClassifier'
import type { MoveNode, MoveTree } from '../chess/MoveTree'
import { buildMoveRows } from './moveHistoryModel'

interface MoveHistoryProps {
  tree: MoveTree
  mainline: MoveNode[]
  currentPath: MoveNode[]
  currentNodeId: string
  whiteName: string
  blackName: string
  result: string
  classifications: Record<string, MoveClassification>
  onNavigate: (nodeId: string) => void
}

export function MoveHistory({
  tree,
  mainline,
  currentPath,
  currentNodeId,
  whiteName,
  blackName,
  result,
  classifications,
  onNavigate,
}: MoveHistoryProps) {
  const rows = buildMoveRows(mainline)
  const movesScrollRef = useRef<HTMLDivElement>(null)
  const activeMoveRowRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const movesScroll = movesScrollRef.current
    const activeRow = activeMoveRowRef.current
    if (!movesScroll) return

    if (activeRow) {
      const rowBounds = activeRow.getBoundingClientRect()
      const scrollBounds = movesScroll.getBoundingClientRect()
      if (rowBounds.top < scrollBounds.top) {
        movesScroll.scrollTop -= scrollBounds.top - rowBounds.top
      } else if (rowBounds.bottom > scrollBounds.bottom) {
        movesScroll.scrollTop += rowBounds.bottom - scrollBounds.bottom
      }
    } else if (currentNodeId === tree.rootId) {
      movesScroll.scrollTop = 0
    }
  }, [currentNodeId, mainline.length, tree.rootId])

  const branchPoint = currentPath.find((node) => {
    const originalNext = node.childrenIds.map((id) => tree.nodes[id]).find((child) => child.isMainline)
    const activeNext = currentPath[currentPath.indexOf(node) + 1]
    return activeNext && !activeNext.isMainline && originalNext
  })
  const alternatives = branchPoint?.childrenIds.map((id) => tree.nodes[id]) ?? []
  const current = tree.nodes[currentNodeId]
  const continuations = current.childrenIds.map((id) => tree.nodes[id])

  return (
    <section className="move-panel">
      <div className="players-card">
        <div className="player-row">
          <span className="player-avatar white-avatar">W</span>
          <span className="player-name">{whiteName}</span>
          <span className="player-rating">White</span>
        </div>
        <div className="player-row">
          <span className="player-avatar black-avatar">B</span>
          <span className="player-name">{blackName}</span>
          <span className="player-rating">Black</span>
        </div>
      </div>
      <div className="move-list-heading">
        <div>
          <p className="eyebrow">Game score</p>
          <h2>Moves <span className="result-pill">{result}</span></h2>
        </div>
        <span className="move-total">{mainline.length - 1} plies</span>
      </div>
      <div className="moves-scroll" ref={movesScrollRef} aria-label="Game moves">
        {rows.length === 0 ? (
          <p className="empty-moves">Play a move on the board, or import a PGN to review a game.</p>
        ) : rows.map(({ number, white, black }, rowIndex) => (
          <div
            className="move-row"
            key={white?.id ?? black?.id ?? rowIndex}
            ref={white?.id === currentNodeId || black?.id === currentNodeId ? activeMoveRowRef : undefined}
          >
            <span className="move-number">{number}{black && !white ? '…' : '.'}</span>
            {white ? <MoveButton node={white} active={currentNodeId === white.id} classification={classifications[white.id]} onNavigate={onNavigate} /> : <span />}
            {black ? <MoveButton node={black} active={currentNodeId === black.id} classification={classifications[black.id]} onNavigate={onNavigate} /> : <span />}
          </div>
        ))}
      </div>
      {alternatives.length > 0 && (
        <div className="variation-section">
          <div className="section-label"><span>Explored line</span><span className="line-tag">Variation</span></div>
          <div className="variation-sequence">
            {currentPath.slice(currentPath.findIndex((node) => !node.isMainline)).map((node) => (
              <button key={node.id} type="button" className={`variation-move ${currentNodeId === node.id ? 'is-current' : ''}`} onClick={() => onNavigate(node.id)}>
                {node.san}
              </button>
            ))}
          </div>
          <div className="section-label branch-label">At this position</div>
          <div className="variation-options">
            {alternatives.map((node) => (
              <button key={node.id} type="button" className={`variation-option ${currentPath.some((pathNode) => pathNode.id === node.id) ? 'is-current' : ''}`} onClick={() => onNavigate(node.id)}>
                {node.san}{node.isMainline ? <span>Main line</span> : <span>Variation</span>}
              </button>
            ))}
          </div>
        </div>
      )}
      {continuations.length > 0 && (
        <div className="continue-section">
          <span className="section-label">Continue this line</span>
          <div className="continue-options">
            {continuations.map((node) => (
              <button key={node.id} type="button" className="continue-move" onClick={() => onNavigate(node.id)}>
                {node.san}{node.isMainline ? <span>Main</span> : <span>Line</span>}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

function MoveButton({
  node,
  active,
  classification,
  onNavigate,
}: {
  node: MoveNode
  active: boolean
  classification?: MoveClassification
  onNavigate: (nodeId: string) => void
}) {
  return (
    <button type="button" className={`move-button ${active ? 'is-current' : ''}`} onClick={() => onNavigate(node.id)} aria-pressed={active} aria-label={classification ? `${node.san}, ${classification}` : node.san ?? 'Starting position'}>
      {node.san}
      {classification && <span className={`classification-dot classification-${classification.toLowerCase()}`} aria-label={classification} title={classification} />}
    </button>
  )
}
