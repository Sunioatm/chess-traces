import { useId } from 'react'
import type { PgnQueueEntry } from '../utils/pgnQueue'

interface PgnQueuePanelProps {
  queue: PgnQueueEntry[]
  savingQueueIds: ReadonlySet<string>
  folderConnected: boolean
  variant: 'home' | 'dialog'
  onOpen: (entry: PgnQueueEntry) => void
  onRemove: (id: string) => void
  onSave: (id: string) => void
  onConnectFolder: () => void
  onRequestImport?: () => void
  onEdit?: (entry: PgnQueueEntry) => void
}

export function PgnQueuePanel({
  queue,
  savingQueueIds,
  folderConnected,
  variant,
  onOpen,
  onRemove,
  onSave,
  onConnectFolder,
  onRequestImport,
  onEdit,
}: PgnQueuePanelProps) {
  const headingId = useId()
  const Heading = variant === 'home' ? 'h2' : 'h3'

  return (
    <section
      id={variant === 'home' ? 'pgn-queue-home' : undefined}
      className={`pgn-queue ${variant === 'home' ? 'pgn-home-queue' : ''}`}
      aria-labelledby={headingId}
      tabIndex={variant === 'home' ? -1 : undefined}
    >
      <div className="pgn-queue-heading">
        <div>
          <p className="eyebrow">Current visit</p>
          <Heading id={headingId}>Pasted game queue</Heading>
        </div>
        <div className="pgn-queue-heading-actions">
          {variant === 'home' && onRequestImport && (
            <button className="button button-quiet pgn-queue-import" type="button" onClick={onRequestImport}>
              Import PGN
            </button>
          )}
          <span className="queue-count" aria-label={`${queue.length} queued games`}>{queue.length}</span>
        </div>
      </div>
      {queue.length === 0 ? (
        <p className="pgn-queue-empty">Games you add from text will appear here. The queue clears when you close this page.</p>
      ) : (
        <ul className="pgn-queue-list" aria-label="Queued PGN games">
          {queue.map((entry) => {
            const isSaving = savingQueueIds.has(entry.id)
            const saveState = entry.savedFileName
              ? `Saved${entry.savedFolder ? ` in ${entry.savedFolder.name}` : ''} as ${entry.savedFileName}`
              : entry.desiredFileName
                ? `Ready to save as ${entry.desiredFileName}`
                : entry.saveMessage ?? 'Not saved to your local folder yet.'

            return (
              <li className="pgn-queue-item" key={entry.id}>
                <button className="pgn-queue-game" type="button" onClick={() => onOpen(entry)} aria-label={`Open ${entry.title}`}>
                  <strong title={entry.title}>{entry.title}</strong>
                  <small className={entry.saveMessage ? 'pgn-queue-save-error' : undefined}>{isSaving ? 'Saving…' : saveState}</small>
                </button>
                <div className="pgn-queue-actions">
                  {!entry.savedFileName && (folderConnected ? (
                    <button
                      className="button button-quiet pgn-queue-save"
                      type="button"
                      onClick={() => onSave(entry.id)}
                      disabled={isSaving}
                    >
                      {isSaving ? 'Saving…' : 'Save to local folder'}
                    </button>
                  ) : (
                    <button className="button button-quiet pgn-queue-save" type="button" onClick={onConnectFolder}>
                      Connect local folder
                    </button>
                  ))}
                  {onEdit && (
                    <button className="icon-button pgn-queue-edit" type="button" onClick={() => onEdit(entry)} disabled={isSaving} aria-label={`Edit ${entry.title}`}>
                      <PencilIcon />
                    </button>
                  )}
                  <button className="icon-button pgn-queue-remove" type="button" onClick={() => onRemove(entry.id)} disabled={isSaving} aria-label={`Remove ${entry.title} from queue`}>
                    <CloseIcon />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function CloseIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
}

function PencilIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6 4 4M4 20l4.5-1 10.2-10.2a2.1 2.1 0 0 0-3-3L5.5 16z" /></svg>
}
