import { useEffect, useState } from 'react'
import {
  choosePgnFolder,
  hasPgnFolderReadPermission,
  listPgnFiles,
  readPgnFile,
  type PgnDirectoryHandle,
  type PgnFileEntry,
} from '../utils/pgnFolder'

interface PgnFolderLibraryProps {
  folder: PgnDirectoryHandle | null
  onFolderChange: (folder: PgnDirectoryHandle | null) => void
  onImport: (pgn: string) => string | null
}

export function PgnFolderLibrary({ folder, onFolderChange, onImport }: PgnFolderLibraryProps) {
  const [hasPermission, setHasPermission] = useState(false)
  const [files, setFiles] = useState<PgnFileEntry[]>([])
  const [isScanning, setIsScanning] = useState(folder !== null)
  const [openingName, setOpeningName] = useState<string | null>(null)
  const [error, setError] = useState('')
  const pickerSupported = typeof window !== 'undefined' && 'showDirectoryPicker' in window

  useEffect(() => {
    if (!folder) return

    let active = true
    const scanFolder = async () => {
      try {
        const permitted = await hasPgnFolderReadPermission(folder)
        if (!active) return
        if (!permitted) {
          setHasPermission(false)
          setFiles([])
          return
        }

        const nextFiles = await listPgnFiles(folder)
        if (!active) return
        setHasPermission(true)
        setFiles(nextFiles)
        setError('')
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : 'Could not read this folder.')
          setHasPermission(false)
        }
      } finally {
        if (active) setIsScanning(false)
      }
    }

    void scanFolder()
    const interval = window.setInterval(() => void scanFolder(), 3000)
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void scanFolder()
    }
    document.addEventListener('visibilitychange', refreshWhenVisible)

    return () => {
      active = false
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [folder])

  async function refreshFolder(target: PgnDirectoryHandle) {
    setIsScanning(true)
    try {
      const permitted = await hasPgnFolderReadPermission(target)
      if (!permitted) {
        setHasPermission(false)
        setFiles([])
        return
      }

      const nextFiles = await listPgnFiles(target)
      setHasPermission(true)
      setFiles(nextFiles)
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not read this folder.')
      setHasPermission(false)
    } finally {
      setIsScanning(false)
    }
  }

  async function connectFolder() {
    setError('')
    try {
      if (folder && !hasPermission) {
        setIsScanning(true)
        const permission = await folder.requestPermission({ mode: 'read' })
        if (permission !== 'granted') {
          setIsScanning(false)
          setError('Folder access was not granted. You can still paste a PGN or choose one file above.')
          return
        }
        await refreshFolder(folder)
        return
      }

      const selectedFolder = await choosePgnFolder()
      setIsScanning(true)
      onFolderChange(selectedFolder)
    } catch (cause) {
      setIsScanning(false)
      if (cause instanceof DOMException && cause.name === 'AbortError') return
      setError(cause instanceof Error ? cause.message : 'Could not connect to this folder.')
    }
  }

  async function openFile(file: PgnFileEntry) {
    setOpeningName(file.name)
    setError('')
    try {
      const message = onImport(await readPgnFile(file.handle))
      if (message) setError(message)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Could not read ${file.name}.`)
    } finally {
      setOpeningName(null)
    }
  }

  const connectLabel = !folder
    ? 'Connect Downloads folder'
    : hasPermission
      ? 'Change folder'
      : 'Grant folder access'

  return (
    <section className="pgn-folder-library" aria-labelledby="pgn-folder-library-title">
      <div className="pgn-folder-heading">
        <div>
          <p className="eyebrow">Local library</p>
          <h3 id="pgn-folder-library-title">PGN files on your PC</h3>
        </div>
        <button
          className="button button-quiet pgn-folder-connect"
          type="button"
          onClick={() => void connectFolder()}
          disabled={!pickerSupported && !folder}
        >
          {connectLabel}
        </button>
      </div>

      {!pickerSupported && !folder ? (
        <p className="pgn-folder-note" role="status">
          Folder listing isn&apos;t supported in this browser. You can still paste a PGN or choose a single file above.
        </p>
      ) : (
        <>
          <div className="pgn-folder-status">
            <span>{folder ? `Folder: ${folder.name}` : 'Choose Downloads or another folder to list saved games.'}</span>
            {folder && hasPermission && (
              <button className="text-button" type="button" onClick={() => void refreshFolder(folder)} aria-label="Refresh PGN file list">
                Refresh
              </button>
            )}
          </div>
          {error && <p className="form-error pgn-folder-error" role="alert">{error}</p>}
          {!folder ? (
            <p className="pgn-folder-note">The folder is read-only. Its .pgn files refresh while this dialog is open.</p>
          ) : !hasPermission ? (
            <p className="pgn-folder-note" role="status">Grant read access to show files from {folder.name}.</p>
          ) : isScanning && files.length === 0 ? (
            <p className="pgn-folder-note" role="status">Checking for PGN files…</p>
          ) : files.length === 0 ? (
            <p className="pgn-folder-empty">No .pgn files in this folder yet.</p>
          ) : (
            <ul className="pgn-folder-list" aria-label="Local PGN files">
              {files.map((file) => (
                <li key={file.name}>
                  <button
                    className="pgn-folder-file"
                    type="button"
                    onClick={() => void openFile(file)}
                    disabled={openingName !== null}
                    aria-label={`Open ${file.name}`}
                  >
                    <span className="pgn-folder-file-name">{file.name}</span>
                    <span className="pgn-folder-file-meta">
                      <time dateTime={new Date(file.lastModified).toISOString()}>{formatModified(file.lastModified)}</time>
                      <span>{formatSize(file.size)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="pgn-folder-note pgn-folder-update-note">New .pgn downloads appear here automatically.</p>
        </>
      )}
    </section>
  )
}

function formatModified(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(timestamp)
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
