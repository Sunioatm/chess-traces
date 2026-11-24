import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import type { PgnDirectoryHandle } from '../utils/pgnFolder'
import { PgnFolderLibrary } from './PgnFolderLibrary'

interface PgnImportDialogProps {
  onClose: () => void
  onImport: (pgn: string) => string | null
  folder: PgnDirectoryHandle | null
  onFolderChange: (folder: PgnDirectoryHandle | null) => void
}

export function PgnImportDialog({ onClose, onImport, folder, onFolderChange }: PgnImportDialogProps) {
  const [pgn, setPgn] = useState('')
  const [error, setError] = useState('')
  const [filename, setFilename] = useState('')
  const [importVersion, setImportVersion] = useState(0)
  const importVersionRef = useRef(0)
  const dialogMountedRef = useRef(true)

  useEffect(() => {
    dialogMountedRef.current = true
    return () => {
      dialogMountedRef.current = false
    }
  }, [])

  function beginImportAttempt() {
    const nextVersion = importVersionRef.current + 1
    importVersionRef.current = nextVersion
    setImportVersion(nextVersion)
    return nextVersion
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    if (!file) return
    const version = beginImportAttempt()
    setFilename(file.name)
    const contents = await file.text()
    if (!dialogMountedRef.current || version !== importVersionRef.current) return
    setPgn(contents)
    setError('')
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    beginImportAttempt()
    const message = onImport(pgn)
    if (message) setError(message)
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
        <form onSubmit={handleSubmit}>
          <label className="field-label" htmlFor="pgn-text">Paste your PGN</label>
          <textarea
            id="pgn-text"
            rows={11}
            value={pgn}
            onChange={(event) => setPgn(event.target.value)}
            placeholder={'[White "Player 1"]\n[Black "Player 2"]\n[Result "*"]\n\n1. e4 e5 2. Nf3 Nc6 *'}
            autoFocus
          />
          <div className="import-footer">
            <label className="file-picker">
              <input type="file" accept=".pgn,text/plain,application/x-chess-pgn" onChange={handleFile} />
              <UploadIcon />
              {filename || 'Choose a .pgn file'}
            </label>
            <span>Standard chess PGN</span>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <PgnFolderLibrary
            folder={folder}
            onFolderChange={onFolderChange}
            onImport={onImport}
            importVersion={importVersion}
            importVersionRef={importVersionRef}
          />
          <div className="dialog-actions">
            <button className="button button-quiet" type="button" onClick={onClose}>Cancel</button>
            <button className="button button-primary" type="submit"><UploadIcon /> Import game</button>
          </div>
        </form>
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
