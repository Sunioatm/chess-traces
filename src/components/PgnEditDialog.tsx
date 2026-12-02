import { useState, type FormEvent } from 'react'
import type { PgnFileEntry, PgnDirectoryHandle } from '../utils/pgnFolder'
import type { PgnQueueEntry } from '../utils/pgnQueue'

export type PgnEditTarget =
  | { kind: 'queue'; entry: PgnQueueEntry }
  | { kind: 'file'; folder: PgnDirectoryHandle; file: PgnFileEntry }

interface PgnEditDialogProps {
  target: PgnEditTarget
  pgn: string
  onClose: () => void
  onSave: (target: PgnEditTarget, filename: string, pgn: string) => Promise<string | null>
}

export function PgnEditDialog({ target, pgn: initialPgn, onClose, onSave }: PgnEditDialogProps) {
  const initialFilename = target.kind === 'file'
    ? target.file.name
    : target.entry.savedFileName ?? target.entry.desiredFileName ?? `${target.entry.title}.pgn`
  const [filename, setFilename] = useState(initialFilename)
  const [pgn, setPgn] = useState(initialPgn)
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setIsSaving(true)
    try {
      const message = await onSave(target, filename, pgn)
      if (message) {
        setError(message)
        return
      }
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save these edits.')
    } finally {
      setIsSaving(false)
    }
  }

  const saveHint = target.kind === 'file'
    ? `Changes will be written to ${target.folder.name}.`
    : target.entry.savedFileName
      ? `Changes will also update ${target.entry.savedFileName}.`
      : 'Changes update the queued game. Save it to your local folder when you are ready.'

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !isSaving) onClose()
    }}>
      <section className="import-dialog pgn-edit-dialog" role="dialog" aria-modal="true" aria-labelledby="edit-pgn-title">
        <div className="dialog-heading">
          <div>
            <p className="eyebrow">Edit game</p>
            <h2 id="edit-pgn-title">PGN details</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close PGN editor" disabled={isSaving}>
            <CloseIcon />
          </button>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)}>
          <label className="field-label" htmlFor="edit-pgn-filename">PGN file name</label>
          <input
            id="edit-pgn-filename"
            className="pgn-edit-filename"
            type="text"
            value={filename}
            onChange={(event) => setFilename(event.target.value)}
            spellCheck={false}
            required
          />

          <label className="field-label pgn-edit-text-label" htmlFor="edit-pgn-text">PGN</label>
          <textarea
            id="edit-pgn-text"
            rows={14}
            value={pgn}
            onChange={(event) => setPgn(event.target.value)}
            spellCheck={false}
            required
          />
          <p className="pgn-edit-hint">{saveHint}</p>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="dialog-actions">
            <button className="button button-quiet" type="button" onClick={onClose} disabled={isSaving}>Cancel</button>
            <button className="button button-primary" type="submit" disabled={isSaving || !filename.trim() || !pgn.trim()}>
              {isSaving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

function CloseIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
}
