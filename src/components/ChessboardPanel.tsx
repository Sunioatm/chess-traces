import { Chess, type Square } from 'chess.js'
import { useMemo, useState } from 'react'
import { Chessboard } from 'react-chessboard'
import type { EngineScore } from '../engine/UciParser'
import { formatScore, scoreToWhiteAdvantage } from '../engine/score'

interface ChessboardPanelProps {
  fen: string
  lastMove: [string, string] | null
  currentPly: number
  currentPathLength: number
  orientation: 'white' | 'black'
  showLegalHints: boolean
  showBestMove: boolean
  bestMove: string | null
  score: EngineScore | null
  analysisLoading: boolean
  onMove: (from: string, to: string, promotion?: string) => boolean
  onNavigate: (ply: number) => void
  onFlip: () => void
}

export function ChessboardPanel({
  fen,
  lastMove,
  currentPly,
  currentPathLength,
  orientation,
  showLegalHints,
  showBestMove,
  bestMove,
  score,
  analysisLoading,
  onMove,
  onNavigate,
  onFlip,
}: ChessboardPanelProps) {
  const [selection, setSelection] = useState<{ fen: string; square: Square } | null>(null)
  const selectedSquare = selection?.fen === fen ? selection.square : null
  function setSelectedSquare(square: Square | null) {
    setSelection(square ? { fen, square } : null)
  }
  const game = useMemo(() => new Chess(fen), [fen])
  const legalMoves = useMemo(() => {
    if (!selectedSquare) return []
    return game.moves({ square: selectedSquare, verbose: true })
  }, [game, selectedSquare])
  const destinationSquares = new Set(legalMoves.map((move) => move.to))
  const squareStyles: Record<string, React.CSSProperties> = {}

  if (selectedSquare) squareStyles[selectedSquare] = { boxShadow: 'inset 0 0 0 4px #dfb96d' }
  if (showLegalHints) {
    for (const square of destinationSquares) {
      squareStyles[square] = {
        ...squareStyles[square],
        backgroundImage: game.get(square)?.color
          ? 'radial-gradient(transparent 62%, rgba(19, 30, 25, .34) 63%)'
          : 'radial-gradient(rgba(19, 30, 25, .32) 18%, transparent 19%)',
      }
    }
  }
  if (lastMove) {
    for (const square of lastMove) {
      squareStyles[square] = {
        ...squareStyles[square],
        backgroundColor: 'rgba(234, 197, 103, .34)',
      }
    }
  }

  const arrows = showBestMove && bestMove && /^[a-h][1-8][a-h][1-8]/.test(bestMove)
    ? [{ startSquare: bestMove.slice(0, 2), endSquare: bestMove.slice(2, 4), color: 'rgba(53, 150, 108, 0.9)' }]
    : []
  const whiteAdvantage = score ? scoreToWhiteAdvantage(score) : 0.5
  const evaluation = score ? formatScore(score) : '—'

  function tryMove(from: string, to: string): boolean {
    const candidate = game.moves({ square: from as Square, verbose: true })
      .find((move) => move.to === to)
    if (!candidate) return false

    const succeeded = onMove(from, to)
    if (succeeded) setSelectedSquare(null)
    return succeeded
  }

  function handleSquareClick(squareName: string) {
    const square = squareName as Square
    if (selectedSquare && destinationSquares.has(square)) {
      if (tryMove(selectedSquare, square)) return
    }

    const piece = game.get(square)
    if (piece?.color === game.turn()) setSelectedSquare(square)
    else setSelectedSquare(null)
  }

  return (
    <section className="board-card" aria-label="Chessboard and navigation">
      <div className="board-card-header">
        <div className="player-line">
          <span className={`player-dot ${game.turn() === 'w' ? 'player-dot-white' : ''}`} />
          <span>{game.turn() === 'w' ? 'White to move' : 'Black to move'}</span>
          {game.isCheck() && <span className="check-chip">Check</span>}
        </div>
        <button className="text-button flip-button" type="button" onClick={onFlip}>
          <FlipIcon /> Flip board
        </button>
      </div>
      <div className="board-and-eval">
        <div className="evaluation-bar" aria-label={`Evaluation ${evaluation}`}>
          <div className="eval-black-fill" style={{ height: `${Math.round((1 - whiteAdvantage) * 100)}%` }} />
          <div className="eval-white-fill" style={{ height: `${Math.round(whiteAdvantage * 100)}%` }} />
          <span className={`eval-bar-label ${whiteAdvantage > 0.62 ? 'eval-bar-label-dark' : ''}`}>
            {analysisLoading && !score ? '…' : evaluation}
          </span>
        </div>
        <div className="chessboard-frame">
          <Chessboard
            options={{
              position: fen,
              boardOrientation: orientation,
              allowDragging: true,
              showNotation: true,
              showAnimations: false,
              animationDurationInMs: 120,
              boardStyle: { borderRadius: '9px', overflow: 'hidden', width: '100%' },
              darkSquareStyle: { backgroundColor: '#5b806b' },
              lightSquareStyle: { backgroundColor: '#e5e1d4' },
              squareStyles,
              arrows,
              onPieceDrop: ({ sourceSquare, targetSquare }) => {
                setSelectedSquare(null)
                return targetSquare ? tryMove(sourceSquare, targetSquare) : false
              },
              onSquareClick: ({ square }) => handleSquareClick(square),
            }}
          />
          {game.isCheckmate() && <span className="board-status">Checkmate</span>}
          {game.isDraw() && <span className="board-status">Draw</span>}
        </div>
      </div>
      <div className="board-controls" aria-label="Move navigation">
        <button type="button" className="control-button" disabled={currentPly === 0} onClick={() => onNavigate(0)} aria-label="Go to starting position"><FirstIcon /></button>
        <button type="button" className="control-button" disabled={currentPly === 0} onClick={() => onNavigate(Math.max(0, currentPly - 1))} aria-label="Previous move"><ChevronLeftIcon /></button>
        <span className="move-counter">{currentPly} <span>/</span> {currentPathLength - 1}</span>
        <button type="button" className="control-button" disabled={currentPly >= currentPathLength - 1} onClick={() => onNavigate(Math.min(currentPathLength - 1, currentPly + 1))} aria-label="Next move"><ChevronRightIcon /></button>
        <button type="button" className="control-button" disabled={currentPly >= currentPathLength - 1} onClick={() => onNavigate(currentPathLength - 1)} aria-label="Go to end of line"><LastIcon /></button>
      </div>
    </section>
  )
}

function FlipIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3 3 7l4 4M3 7h13a5 5 0 0 1 0 10h-2M17 21l4-4-4-4m4 4H8a5 5 0 0 1 0-10h2" /></svg> }
function FirstIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5v14M19 5l-9 7 9 7z" /></svg> }
function LastIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 5v14M5 5l9 7-9 7z" /></svg> }
function ChevronLeftIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg> }
function ChevronRightIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg> }
