import { Chess, type Square } from 'chess.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { classifyMove, type MoveClassification } from './analysis/MoveClassifier'
import { ChessboardPanel } from './components/ChessboardPanel'
import { EvaluationGraph } from './components/EvaluationGraph'
import { MoveHistory } from './components/MoveHistory'
import { PgnImportDialog } from './components/PgnImportDialog'
import { PgnQueuePanel } from './components/PgnQueuePanel'
import { PgnFolderLibrary } from './components/PgnFolderLibrary'
import { PgnEditDialog, type PgnEditTarget } from './components/PgnEditDialog'
import { createGameSession, createNewGameSession, type GameSession } from './chess/GameSession'
import { appendMove, getMainline, getNavigationLine, getPath } from './chess/MoveTree'
import { toSanVariation, type EngineAnalysis } from './engine/UciParser'
import { StockfishService } from './engine/StockfishService'
import { formatScore } from './engine/score'
import { DEFAULT_SETTINGS, loadSavedState, saveSavedState, type ChessTracesSettings } from './utils/storage'
import { normalizePgnFilename, savePgnFile, updatePgnFile, type PgnDirectoryHandle, type PgnFileEntry } from './utils/pgnFolder'
import { createPgnQueueEntry, getPgnDisplayTitle, type PgnQueueEntry } from './utils/pgnQueue'
import './App.css'

const SAMPLE_PGN = `[Event "Italian Game"]
[Site "ChessTraces"]
[Date "2026.11.24"]
[White "Mira Patel"]
[Black "Jonas Reed"]
[Result "*"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 6. O-O O-O *`

type EngineStatus = 'starting' | 'ready' | 'error'
type AnalysisMap = Record<string, EngineAnalysis>

function initialState(): { session: GameSession; settings: ChessTracesSettings } {
  try {
    const saved = loadSavedState(window.localStorage)
    if (saved) return saved
  } catch {
    // Browser storage can be disabled. The sample game remains available in memory.
  }

  return { session: createGameSession(SAMPLE_PGN), settings: DEFAULT_SETTINGS }
}

function App() {
  const [initial] = useState(initialState)
  const [session, setSession] = useState(initial.session)
  const [sessionRevision, setSessionRevision] = useState(0)
  const [settings, setSettings] = useState(initial.settings)
  const [analyses, setAnalyses] = useState<AnalysisMap>({})
  const [classifications, setClassifications] = useState<Record<string, MoveClassification>>({})
  const [engineStatus, setEngineStatus] = useState<EngineStatus>('starting')
  const [engineError, setEngineError] = useState('')
  const [importOpen, setImportOpen] = useState(false)
  const [pgnFolder, setPgnFolder] = useState<PgnDirectoryHandle | null>(null)
  const [pgnQueue, setPgnQueue] = useState<PgnQueueEntry[]>([])
  const [pgnEditDraft, setPgnEditDraft] = useState<{ target: PgnEditTarget; pgn: string } | null>(null)
  const [savingPgnQueueIds, setSavingPgnQueueIds] = useState<Set<string>>(() => new Set())
  const [folderRefreshToken, setFolderRefreshToken] = useState(0)
  const [pgnActionVersion, setPgnActionVersion] = useState(0)
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string } | null>(null)
  const [isReviewing, setIsReviewing] = useState(false)
  const [reviewProgress, setReviewProgress] = useState({ complete: 0, total: 0 })
  const engineRef = useRef<StockfishService | null>(null)
  const reviewHandleRef = useRef<{ cancel: () => void } | null>(null)
  const reviewCancelledRef = useRef(false)
  const pgnActionVersionRef = useRef(0)
  const pgnQueueSaveInProgressRef = useRef(new Set<string>())

  const currentNode = session.tree.nodes[session.currentNodeId]
  const currentPath = getPath(session.tree, session.currentNodeId)
  const navigationLine = getNavigationLine(session.tree, session.currentNodeId)
  const currentPly = navigationLine.findIndex((node) => node.id === session.currentNodeId)
  const mainline = getMainline(session.tree)
  const currentAnalysis = analyses[currentNode.fen]
  const engineScore = currentAnalysis?.score ?? null
  const lastMoveNode = currentPath.at(-1)
  const lastMove = lastMoveNode?.uci
    ? [lastMoveNode.uci.slice(0, 2), lastMoveNode.uci.slice(2, 4)] as [string, string]
    : null

  const cancelReview = useCallback(() => {
    if (!isReviewing) return
    reviewCancelledRef.current = true
    reviewHandleRef.current?.cancel()
    reviewHandleRef.current = null
    setIsReviewing(false)
  }, [isReviewing])

  const navigateTo = useCallback((nodeId: string) => {
    if (isReviewing) cancelReview()
    setPendingPromotion(null)
    setSession((previous) => ({ ...previous, currentNodeId: nodeId }))
  }, [cancelReview, isReviewing])

  const navigateByPly = useCallback((ply: number) => {
    const node = navigationLine[ply]
    if (node) navigateTo(node.id)
  }, [navigateTo, navigationLine])

  useEffect(() => {
    let mounted = true
    const engine = new StockfishService()
    engineRef.current = engine
    engine.initialize()
      .then(() => {
        if (mounted) setEngineStatus('ready')
      })
      .catch((error: unknown) => {
        if (mounted) {
          setEngineStatus('error')
          setEngineError(error instanceof Error ? error.message : 'Stockfish could not start.')
        }
      })

    return () => {
      mounted = false
      reviewHandleRef.current?.cancel()
      engine.destroy()
      engineRef.current = null
    }
  }, [])

  useEffect(() => {
    try {
      saveSavedState(window.localStorage, session, settings)
    } catch {
      // Browser storage can be disabled. The current game remains usable in memory.
    }
  }, [session, settings])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (importOpen || pendingPromotion) return
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable="true"]')) return

      if (event.key === 'ArrowLeft' && currentPly > 0) {
        event.preventDefault()
        navigateByPly(currentPly - 1)
      } else if (event.key === 'ArrowRight' && currentPly < navigationLine.length - 1) {
        event.preventDefault()
        navigateByPly(currentPly + 1)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [currentPly, importOpen, navigateByPly, navigationLine, pendingPromotion])

  useEffect(() => {
    if (engineStatus !== 'ready' || !settings.engineEnabled || isReviewing) return
    const engine = engineRef.current
    if (!engine) return

    const jobId = engine.analyze(currentNode.fen, settings.depth, (analysis) => {
      setAnalyses((previous) => ({ ...previous, [analysis.fen]: analysis }))
    })
    return () => engine.cancel(jobId)
  }, [currentNode.fen, engineStatus, isReviewing, sessionRevision, settings.depth, settings.engineEnabled])

  function playMove(from: string, to: string, promotion?: string): boolean {
    const position = new Chess(currentNode.fen)
    const candidates = position.moves({ square: from as Square, verbose: true })
      .filter((move) => move.to === to)
    if (candidates.length === 0) return false
    if (!promotion && candidates.some((move) => move.isPromotion())) {
      setPendingPromotion({ from, to })
      return false
    }

    try {
      position.move({ from, to, ...(promotion ? { promotion } : {}) })
    } catch {
      return false
    }

    if (isReviewing) cancelReview()
    const uci = `${from}${to}${promotion ?? ''}`
    const result = appendMove(session.tree, currentNode.id, uci)
    setSession((previous) => ({ ...previous, tree: result.tree, currentNodeId: result.nodeId }))
    return true
  }

  function beginPgnAction() {
    const nextVersion = pgnActionVersionRef.current + 1
    pgnActionVersionRef.current = nextVersion
    setPgnActionVersion(nextVersion)
  }

  function importPgn(pgn: string): string | null {
    beginPgnAction()
    return loadPgn(pgn)
  }

  function importLibraryPgn(pgn: string): string | null {
    return loadPgn(pgn)
  }

  function loadPgn(pgn: string): string | null {
    try {
      const next = createGameSession(pgn)
      if (isReviewing) cancelReview()
      setSession(next)
      setSessionRevision((revision) => revision + 1)
      setAnalyses({})
      setClassifications({})
      setImportOpen(false)
      scrollToPageSection('review-workspace')
      return null
    } catch (error) {
      return error instanceof Error ? `That PGN could not be imported. ${error.message}` : 'That PGN could not be imported.'
    }
  }

  async function addPgnToQueue(pgn: string): Promise<string | null> {
    let next: GameSession
    try {
      next = createGameSession(pgn)
    } catch (error) {
      return error instanceof Error
        ? `That PGN could not be added to the queue. ${error.message}`
        : 'That PGN could not be added to the queue.'
    }

    setPgnQueue((queue) => [...queue, createPgnQueueEntry(pgn, next.headers, null, null)])
    return null
  }

  async function saveQueuedPgn(id: string) {
    const entry = pgnQueue.find((queuedPgn) => queuedPgn.id === id)
    const targetFolder = pgnFolder
    if (!entry || entry.savedFileName || !targetFolder || pgnQueueSaveInProgressRef.current.has(id)) return

    pgnQueueSaveInProgressRef.current.add(id)
    setSavingPgnQueueIds((ids) => new Set(ids).add(id))
    setPgnQueue((queue) => queue.map((queuedPgn) => queuedPgn.id === id ? { ...queuedPgn, saveMessage: null } : queuedPgn))
    try {
      const savedFileName = await savePgnFile(targetFolder, entry.pgn, entry.title, entry.desiredFileName ?? undefined)
      setPgnQueue((queue) => queue.map((queuedPgn) => queuedPgn.id === id
        ? { ...queuedPgn, savedFileName, savedFolder: targetFolder, desiredFileName: null, saveMessage: null }
        : queuedPgn))
      setFolderRefreshToken((token) => token + 1)
    } catch (cause) {
      const saveMessage = cause instanceof Error
        ? `Not saved to disk: ${cause.message}`
        : 'Not saved to disk. Check write access to the connected folder.'
      setPgnQueue((queue) => queue.map((queuedPgn) => queuedPgn.id === id ? { ...queuedPgn, saveMessage } : queuedPgn))
    } finally {
      pgnQueueSaveInProgressRef.current.delete(id)
      setSavingPgnQueueIds((ids) => {
        const nextIds = new Set(ids)
        nextIds.delete(id)
        return nextIds
      })
    }
  }

  function openQueuedPgn(entry: PgnQueueEntry) {
    importPgn(entry.pgn)
  }

  function editQueuedPgn(entry: PgnQueueEntry) {
    setPgnEditDraft({ target: { kind: 'queue', entry }, pgn: entry.pgn })
  }

  function editLocalPgn(file: PgnFileEntry, pgn: string) {
    if (!pgnFolder) return
    setPgnEditDraft({ target: { kind: 'file', folder: pgnFolder, file }, pgn })
  }

  async function savePgnEdit(target: PgnEditTarget, filename: string, pgn: string): Promise<string | null> {
    let editedSession: GameSession
    let normalizedFilename: string
    try {
      editedSession = createGameSession(pgn)
      normalizedFilename = normalizePgnFilename(filename)
    } catch (cause) {
      return cause instanceof Error ? cause.message : 'Check the PGN and file name, then try again.'
    }

    const title = getPgnDisplayTitle(editedSession.headers)
    if (target.kind === 'file') {
      try {
        const savedFileName = await updatePgnFile(target.folder, target.file.name, normalizedFilename, pgn)
        setPgnQueue((queue) => queue.map((entry) => entry.savedFolder === target.folder && entry.savedFileName === target.file.name
          ? { ...entry, pgn, title, savedFileName, desiredFileName: null, saveMessage: null }
          : entry))
        if (target.folder === pgnFolder) setFolderRefreshToken((token) => token + 1)
        return null
      } catch (cause) {
        if (target.folder === pgnFolder) setFolderRefreshToken((token) => token + 1)
        return cause instanceof Error ? cause.message : 'Could not update this PGN file.'
      }
    }

    const entry = target.entry
    if (entry.savedFileName) {
      const savedFolder = entry.savedFolder ?? pgnFolder
      if (!savedFolder) return 'Reconnect the folder containing this saved game, then try again.'
      try {
        const savedFileName = await updatePgnFile(savedFolder, entry.savedFileName, normalizedFilename, pgn)
        setPgnQueue((queue) => queue.map((queuedPgn) => queuedPgn.id === entry.id
          ? { ...queuedPgn, pgn, title, savedFileName, savedFolder, desiredFileName: null, saveMessage: null }
          : queuedPgn))
        if (savedFolder === pgnFolder) setFolderRefreshToken((token) => token + 1)
        return null
      } catch (cause) {
        if (savedFolder === pgnFolder) setFolderRefreshToken((token) => token + 1)
        return cause instanceof Error ? cause.message : 'Could not update the saved PGN file.'
      }
    }

    setPgnQueue((queue) => queue.map((queuedPgn) => queuedPgn.id === entry.id
      ? { ...queuedPgn, pgn, title, desiredFileName: normalizedFilename, saveMessage: null }
      : queuedPgn))
    return null
  }

  function removeQueuedPgn(id: string) {
    setPgnQueue((queue) => queue.filter((entry) => entry.id !== id))
  }

  function focusLocalFolderLibrary() {
    setImportOpen(false)
    window.requestAnimationFrame(() => {
      const library = document.getElementById('pgn-folder-library')
      if (!library) return
      library.scrollIntoView({ behavior: 'smooth', block: 'center' })
      const connectButton = library.querySelector<HTMLButtonElement>('.pgn-folder-connect:not(:disabled)')
      connectButton?.focus({ preventScroll: true })
    })
  }

  function showGameList() {
    scrollToPageSection('pgn-queue-home')
  }

  function scrollToPageSection(id: string) {
    window.requestAnimationFrame(() => {
      const section = document.getElementById(id)
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
      section?.scrollIntoView({ behavior, block: 'start' })
      section?.focus({ preventScroll: true })
    })
  }

  function openImportDialog() {
    beginPgnAction()
    setImportOpen(true)
  }

  function startNewGame() {
    beginPgnAction()
    if (isReviewing) cancelReview()
    setSession(createNewGameSession())
    setSessionRevision((revision) => revision + 1)
    setAnalyses({})
    setClassifications({})
    setPendingPromotion(null)
  }

  function updateSetting<K extends keyof ChessTracesSettings>(key: K, value: ChessTracesSettings[K]) {
    setSettings((previous) => ({ ...previous, [key]: value }))
  }

  async function analyzeGame() {
    const engine = engineRef.current
    if (!engine || engineStatus !== 'ready' || !settings.engineEnabled) return

    reviewCancelledRef.current = false
    setIsReviewing(true)
    setReviewProgress({ complete: 0, total: mainline.length })
    const results: AnalysisMap = { ...analyses }
    const line = getMainline(session.tree)

    for (let index = 0; index < line.length; index += 1) {
      if (reviewCancelledRef.current) break
      const node = line[index]
      const cached = results[node.fen]
      if (!cached?.complete) {
        const handle = requestPositionAnalysis(engine, node.fen, settings.depth, (analysis) => {
          results[analysis.fen] = analysis
          setAnalyses((previous) => ({ ...previous, [analysis.fen]: analysis }))
        })
        reviewHandleRef.current = handle
        const result = await handle.promise
        reviewHandleRef.current = null
        if (!result || reviewCancelledRef.current) break
        results[node.fen] = result
      }
      setReviewProgress({ complete: index + 1, total: line.length })
    }

    if (!reviewCancelledRef.current) setClassifications(classifyMainline(line, results))
    reviewHandleRef.current = null
    setIsReviewing(false)
  }

  const handleBestMove = currentAnalysis?.bestMove
  const bestMoveSan = handleBestMove
    ? toSanVariation(currentNode.fen, [handleBestMove])[0] ?? handleBestMove
    : null
  const bestVariation = currentAnalysis
    ? toSanVariation(currentNode.fen, currentAnalysis.pv).join(' ')
    : ''
  const whiteName = session.headers.White || 'White'
  const blackName = session.headers.Black || 'Black'
  const result = session.headers.Result && session.headers.Result !== '*' ? session.headers.Result : 'In progress'

  return (
    <div className={`app-shell ${settings.darkMode ? 'theme-dark' : 'theme-light'}`}>
      <header className="topbar">
        <a className="brand-lockup" href="#top" aria-label="ChessTraces home">
          <BrandMark />
          <span>chess<span className="brand-light">traces</span></span>
        </a>
        <div className="topbar-right">
          <span className={`engine-pill ${engineStatus === 'ready' ? 'engine-ready' : ''}`}>
            <span className="status-dot" />
            {engineStatus === 'ready' ? 'Stockfish ready' : engineStatus === 'error' ? 'Engine unavailable' : 'Starting local engine'}
          </span>
          <button className="button button-new-game" type="button" onClick={startNewGame}>
            New Game
          </button>
          <button className="button button-import" type="button" onClick={openImportDialog}>
            <ImportIcon /> Import PGN
          </button>
        </div>
      </header>

      <main id="top" className="page-content">
        <div className="page-heading">
          <div>
            <p className="eyebrow">Local game review <span className="heading-dot">·</span> Private by design</p>
            <h1>Find the move that changed the game.</h1>
            <p className="page-subtitle">Replay your game, check the ideas, and follow every line you want to explore.</p>
          </div>
        </div>

        <PgnQueuePanel
          queue={pgnQueue}
          savingQueueIds={savingPgnQueueIds}
          folderConnected={pgnFolder !== null}
          variant="home"
          onOpen={openQueuedPgn}
          onRemove={removeQueuedPgn}
          onSave={(id) => void saveQueuedPgn(id)}
          onConnectFolder={focusLocalFolderLibrary}
          onRequestImport={openImportDialog}
          onEdit={editQueuedPgn}
        />

        <PgnFolderLibrary
          folder={pgnFolder}
          onFolderChange={setPgnFolder}
          onImport={importLibraryPgn}
          actionVersionRef={pgnActionVersionRef}
          actionVersion={pgnActionVersion}
          refreshToken={folderRefreshToken}
          onEditFile={editLocalPgn}
        />

        <div className="review-navigation" id="review-workspace" tabIndex={-1}>
          <button className="button button-quiet" type="button" onClick={showGameList}>Back to games</button>
        </div>

        <div className="review-layout">
          <div className="analysis-column">
            <ChessboardPanel
              fen={currentNode.fen}
              lastMove={lastMove}
              currentPly={currentPly}
              currentLineLength={navigationLine.length}
              orientation={settings.boardOrientation}
              showLegalHints={settings.showLegalHints}
              showBestMove={settings.showBestMove}
              bestMove={handleBestMove}
              score={engineScore}
              analysisLoading={engineStatus === 'ready' && !currentAnalysis}
              onMove={playMove}
              onNavigate={navigateByPly}
              onFlip={() => updateSetting('boardOrientation', settings.boardOrientation === 'white' ? 'black' : 'white')}
            />
            <EvaluationGraph
              mainline={mainline}
              analyses={analyses}
              currentNodeId={session.currentNodeId}
              onNavigate={navigateTo}
            />
          </div>

          <aside className="review-sidebar">
            <MoveHistory
              tree={session.tree}
              mainline={mainline}
              currentPath={currentPath}
              currentNodeId={session.currentNodeId}
              whiteName={whiteName}
              blackName={blackName}
              result={result}
              classifications={classifications}
              onNavigate={navigateTo}
            />
            <section className="engine-card">
              <div className="engine-card-heading">
                <div className="engine-title-wrap">
                  <span className="engine-glyph"><EngineIcon /></span>
                  <div><p className="eyebrow">Local engine</p><h2>Stockfish 19</h2></div>
                </div>
                <button className={`toggle ${settings.engineEnabled ? 'toggle-on' : ''}`} type="button" aria-label="Toggle engine analysis" aria-pressed={settings.engineEnabled} onClick={() => updateSetting('engineEnabled', !settings.engineEnabled)}>
                  <span />
                </button>
              </div>
              {engineError ? <p className="engine-error" role="alert">{engineError}</p> : null}
              {!settings.engineEnabled ? (
                <p className="engine-disabled">Turn on the local engine to evaluate this position.</p>
              ) : (
                <>
                  <div className="evaluation-summary">
                    <span className="evaluation-number">{engineScore ? formatScore(engineScore) : '—'}</span>
                    <span className="evaluation-depth">{currentAnalysis ? `Depth ${currentAnalysis.depth}` : engineStatus === 'ready' ? 'Analyzing position' : 'Loading engine'}</span>
                  </div>
                  <div className="engine-progress"><span className={currentAnalysis ? 'progress-has-value' : ''} /></div>
                  <div className="best-move-block">
                    <span className="best-move-label">Best move</span>
                    <strong>{bestMoveSan ?? 'Calculating…'}</strong>
                    {handleBestMove && (
                      <button className="button button-play-best" type="button" onClick={() => playMove(handleBestMove.slice(0, 2), handleBestMove.slice(2, 4), handleBestMove[4])}>
                        Play this move <ArrowIcon />
                      </button>
                    )}
                  </div>
                  <div className="principal-variation">
                    <span className="best-move-label">Recommended line</span>
                    <p>{bestVariation || 'The engine line will appear as the search deepens.'}</p>
                  </div>
                </>
              )}
              <div className="settings-grid">
                <label className="depth-setting" htmlFor="analysis-depth">
                  <span>Analysis depth</span>
                  <strong>{settings.depth}</strong>
                  <input id="analysis-depth" type="range" min="8" max="18" value={settings.depth} onChange={(event) => updateSetting('depth', Number(event.target.value))} />
                </label>
                <label className="check-setting">
                  <input type="checkbox" checked={settings.showBestMove} onChange={(event) => updateSetting('showBestMove', event.target.checked)} />
                  <span>Show best-move arrow</span>
                </label>
                <label className="check-setting">
                  <input type="checkbox" checked={settings.showLegalHints} onChange={(event) => updateSetting('showLegalHints', event.target.checked)} />
                  <span>Show legal-move hints</span>
                </label>
                <label className="check-setting">
                  <input type="checkbox" checked={settings.darkMode} onChange={(event) => updateSetting('darkMode', event.target.checked)} />
                  <span>Dark theme</span>
                </label>
              </div>
              <div className="review-action">
                {isReviewing ? (
                  <button className="button button-review-cancel" type="button" onClick={cancelReview}><StopIcon /> Stop review</button>
                ) : (
                  <button className="button button-review" type="button" disabled={engineStatus !== 'ready' || !settings.engineEnabled} onClick={analyzeGame}>
                    <AnalyzeIcon /> Analyze full game
                  </button>
                )}
                {isReviewing && (
                  <div className="review-progress" role="status">
                    <div className="review-progress-copy"><span>Reviewing main line</span><span>{reviewProgress.complete}/{reviewProgress.total}</span></div>
                    <div className="engine-progress"><span style={{ width: `${reviewProgress.total ? (reviewProgress.complete / reviewProgress.total) * 100 : 0}%` }} /></div>
                  </div>
                )}
                {!isReviewing && Object.keys(classifications).length > 0 && <span className="review-done">Review complete · {Object.keys(classifications).length} moves classified</span>}
              </div>
              <p className="privacy-note"><LockIcon /> Analysis runs on this device. Your games stay in this browser.</p>
            </section>
          </aside>
        </div>
        <footer className="page-footer"><span>ChessTraces</span><span>Take your time. Follow the line.</span><button type="button" onClick={() => updateSetting('darkMode', !settings.darkMode)}>{settings.darkMode ? 'Dark' : 'Light'} theme</button></footer>
      </main>

      {importOpen && (
        <PgnImportDialog
          onClose={() => setImportOpen(false)}
          onImport={importPgn}
          onAddToQueue={addPgnToQueue}
          onBeginImportAttempt={beginPgnAction}
          onOpenQueued={openQueuedPgn}
          onRemoveQueued={removeQueuedPgn}
          onSaveQueued={(id) => void saveQueuedPgn(id)}
          onConnectFolder={focusLocalFolderLibrary}
          onEditQueued={editQueuedPgn}
          savingQueueIds={savingPgnQueueIds}
          folderConnected={pgnFolder !== null}
          queue={pgnQueue}
        />
      )}
      {pgnEditDraft && (
        <PgnEditDialog
          target={pgnEditDraft.target}
          pgn={pgnEditDraft.pgn}
          onClose={() => setPgnEditDraft(null)}
          onSave={savePgnEdit}
        />
      )}
      {pendingPromotion && (
        <div className="modal-backdrop promotion-backdrop" role="presentation">
          <section className="promotion-dialog" role="dialog" aria-modal="true" aria-labelledby="promotion-title">
            <p className="eyebrow">Choose your promotion</p>
            <h2 id="promotion-title">Promote pawn</h2>
            <div className="promotion-options">
              {(['q', 'r', 'b', 'n'] as const).map((piece) => (
                <button key={piece} type="button" onClick={() => {
                  playMove(pendingPromotion.from, pendingPromotion.to, piece)
                  setPendingPromotion(null)
                }}>
                  <strong>{piece.toUpperCase()}</strong><span>{{ q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }[piece]}</span>
                </button>
              ))}
            </div>
            <button className="button button-quiet" type="button" onClick={() => setPendingPromotion(null)}>Cancel</button>
          </section>
        </div>
      )}
    </div>
  )
}

function requestPositionAnalysis(
  engine: StockfishService,
  fen: string,
  depth: number,
  onUpdate: (analysis: EngineAnalysis) => void,
) {
  let jobId = 0
  let resolveResult: (analysis: EngineAnalysis | null) => void = () => undefined
  const promise = new Promise<EngineAnalysis | null>((resolve) => { resolveResult = resolve })
  jobId = engine.analyze(fen, depth, (analysis) => {
    onUpdate(analysis)
    if (analysis.complete) resolveResult(analysis)
  })

  return {
    promise,
    cancel: () => {
      engine.cancel(jobId)
      resolveResult(null)
    },
  }
}

function classifyMainline(line: ReturnType<typeof getMainline>, results: AnalysisMap): Record<string, MoveClassification> {
  const classifications: Record<string, MoveClassification> = {}
  for (let index = 1; index < line.length; index += 1) {
    const node = line[index]
    const parent = line[index - 1]
    const before = results[parent.fen]
    const after = results[node.fen]
    if (!before || !after || !node.uci) continue
    const mover = new Chess(parent.fen).turn()
    classifications[node.id] = classifyMove(before.score, after.score, mover, before.bestMove === node.uci)
  }
  return classifications
}

function BrandMark() {
  return <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true"><rect x="2" y="2" width="13" height="13" rx="2" /><rect x="17" y="2" width="13" height="13" rx="2" className="mark-muted" /><rect x="2" y="17" width="13" height="13" rx="2" className="mark-muted" /><path d="M19 19h9v9h-9z" rx="2" /><path d="m20 25 2.4-2.4 1.8 1.8 2.2-2.2" className="mark-path" /></svg>
}
function ImportIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m0 0L8 7m4-4 4 4M5 13v6h14v-6" /></svg> }
function EngineIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l1 3 3 2v7l-3 2-1 3H9l-1-3-3-2V9l3-2z" /><path d="M9 12h6m-3-3v6" /></svg> }
function ArrowIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg> }
function AnalyzeIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V5m0 14h16M7 15l4-4 3 2 5-7" /></svg> }
function StopIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" /></svg> }
function LockIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" /></svg> }

export default App
