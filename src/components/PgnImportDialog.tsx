import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { PgnQueuePanel } from './PgnQueuePanel'
import type { PgnQueueEntry } from '../utils/pgnQueue'

interface PgnImportDialogProps {
  onClose: () => void
  onImport: (pgn: string) => string | null
  onAddToQueue: (pgn: string) => Promise<string | null>
  onBeginImportAttempt: () => void
  onOpenQueued: (entry: PgnQueueEntry) => void
  onRemoveQueued: (id: string) => void
  onEditQueued?: (entry: PgnQueueEntry) => void
  onSaveQueued: (id: string) => void
  onConnectFolder: () => void
  savingQueueIds: ReadonlySet<string>
  folderConnected: boolean
  queue: PgnQueueEntry[]
}

type ImportMode = 'paste' | 'file'

export function PgnImportDialog({
  onClose,
  onImport,
  onAddToQueue,
  onBeginImportAttempt,
  onOpenQueued,
  onRemoveQueued,
  onEditQueued,
  onSaveQueued,
  onConnectFolder,
  savingQueueIds,
  folderConnected,
  queue,
}: PgnImportDialogProps) {
  const [mode, setMode] = useState<ImportMode>('paste')
  const [pgn, setPgn] = useState('')
  const [error, setError] = useState('')
  const [isQueueing, setIsQueueing] = useState(false)
  const [openingFile, setOpeningFile] = useState(false)
  const importVersionRef = useRef(0)
  const draftVersionRef = useRef(0)
  const dialogMountedRef = useRef(true)

  useEffect(() => {
    dialogMountedRef.current = true
    return () => {
      dialogMountedRef.current = false
    }
  }, [])

  function beginFileAttempt() {
    const nextVersion = importVersionRef.current + 1
    importVersionRef.current = nextVersion
    onBeginImportAttempt()
    return nextVersion
  }

  function selectMode(nextMode: ImportMode) {
    importVersionRef.current += 1
    setOpeningFile(false)
    onBeginImportAttempt()
    setMode(nextMode)
    setError('')
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return

    const version = beginFileAttempt()
    setError('')
    setOpeningFile(true)
    try {
      const contents = await file.text()
      if (!dialogMountedRef.current || version !== importVersionRef.current) return
      const message = onImport(contents)
      if (message) setError(message)
    } catch (cause) {
      if (dialogMountedRef.current && version === importVersionRef.current) {
        const message = cause instanceof Error ? cause.message : 'Could not read that PGN file.'
        setError(`Could not open ${file.name}. ${message}`)
      }
    } finally {
      if (dialogMountedRef.current && version === importVersionRef.current) setOpeningFile(false)
    }
  }

  async function handleQueueSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const submittedPgn = pgn
    const submittedDraftVersion = draftVersionRef.current
    importVersionRef.current += 1
    setOpeningFile(false)
    onBeginImportAttempt()
    setError('')
    setIsQueueing(true)
    try {
      const message = await onAddToQueue(submittedPgn)
      if (!dialogMountedRef.current) return
      if (message) {
        setError(message)
        return
      }
      if (draftVersionRef.current === submittedDraftVersion) setPgn('')
    } catch (cause) {
      if (dialogMountedRef.current) {
        setError(cause instanceof Error ? cause.message : 'Could not add this game to the queue.')
      }
    } finally {
      if (dialogMountedRef.current) setIsQueueing(false)
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="import-dialog" role="dialog" aria-modal="true" aria-labelledby="import-title">
        <div className="dialog-heading">
          <div>
            <p className="eyebrow">Bring a game to life</p>
            <h2 id="import-title">Import a chess game</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close import dialog">
            <CloseIcon />
          </button>
        </div>

        <div className="import-modes" role="group" aria-label="Choose how to import">
          <button
            className={`import-mode ${mode === 'paste' ? 'import-mode-active' : ''}`}
            type="button"
            aria-pressed={mode === 'paste'}
            onClick={() => selectMode('paste')}
          >
            <PasteIcon />
            <span><strong>Paste PGN</strong><small>Add text games to a queue</small></span>
          </button>
          <button
            className={`import-mode ${mode === 'file' ? 'import-mode-active' : ''}`}
            type="button"
            aria-pressed={mode === 'file'}
            onClick={() => selectMode('file')}
          >
            <UploadIcon />
            <span><strong>Choose PGN file</strong><small>Open one file for review</small></span>
          </button>
        </div>

        {mode === 'paste' ? (
          <form onSubmit={(event) => void handleQueueSubmit(event)}>
            <label className="field-label" htmlFor="pgn-text">Paste one game in PGN format</label>
            <textarea
              id="pgn-text"
              rows={9}
              value={pgn}
              onChange={(event) => {
                draftVersionRef.current += 1
                setPgn(event.target.value)
              }}
              placeholder={'[White "Player 1"]\n[Black "Player 2"]\n[Result "*"]\n\n1. e4 e5 2. Nf3 Nc6 *'}
              aria-describedby="pgn-text-help"
              autoFocus
            />
            <div className="import-footer">
              <span id="pgn-text-help">Each entry is one game. Add more games to build your queue.</span>
              <span>Standard chess PGN</span>
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
            {status && <p className="form-status" role="status">{status}</p>}
            <div className="import-submit-row">
              <button className="button button-primary" type="submit" disabled={!pgn.trim() || isQueueing}>
                <PlusIcon /> {isQueueing ? 'Adding game…' : 'Add to queue'}
              </button>
            </div>
          </form>
        ) : (
          <div className="file-import-panel">
            <p>Choose a single .pgn file to open it in the current review.</p>
            <label className="button button-primary file-picker">
              <input type="file" accept=".pgn,text/plain,application/x-chess-pgn" onChange={(event) => void handleFile(event)} />
              <UploadIcon />
              {openingFile ? 'Opening file…' : 'Choose a .pgn file'}
            </label>
            {error && <p className="form-error" role="alert">{error}</p>}
          </div>
        )}

        <PgnQueuePanel
          queue={queue}
          savingQueueIds={savingQueueIds}
          folderConnected={folderConnected}
          variant="dialog"
          onOpen={onOpenQueued}
          onRemove={onRemoveQueued}
          onSave={onSaveQueued}
          onConnectFolder={onConnectFolder}
          onEdit={onEditQueued}
        />

        <div className="dialog-actions">
          <button className="button button-quiet" type="button" onClick={onClose}>Done</button>
        </div>
      </section>
    </div>
  )
}

function CloseIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
}

function UploadIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M5 14v5h14v-5" /></svg>
}

function PasteIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5H6a2 2 0 0 0-2 2v12h12v-2M8 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m-6 0h6m0 0h2a2 2 0 0 1 2 2v12h-8z" /></svg>
}

function PlusIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
}
