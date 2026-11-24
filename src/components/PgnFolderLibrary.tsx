import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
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
  importVersion: number
  importVersionRef: { current: number }
}

type FolderPermission = 'checking' | 'granted' | 'missing' | 'error'

interface FolderValue<T> {
  folder: PgnDirectoryHandle
  value: T
}

export function PgnFolderLibrary({ folder, onFolderChange, onImport, importVersion, importVersionRef }: PgnFolderLibraryProps) {
  const [permission, setPermission] = useState<FolderValue<FolderPermission> | null>(null)
  const [listing, setListing] = useState<FolderValue<PgnFileEntry[]> | null>(null)
  const [scanningFolder, setScanningFolder] = useState<PgnDirectoryHandle | null>(null)
  const [openingRequest, setOpeningRequest] = useState<{ name: string; version: number } | null>(null)
  const [folderError, setFolderError] = useState('')
  const [importFailure, setImportFailure] = useState<{ message: string; version: number } | null>(null)
  const pickerSupported = typeof window !== 'undefined' && 'showDirectoryPicker' in window
  const folderRef = useRef(folder)
  const permissionRef = useRef(permission)
  const scanSequenceRef = useRef(0)
  const fileReadSequenceRef = useRef(0)
  const scanTaskRef = useRef<{ folder: PgnDirectoryHandle; promise: Promise<void> } | null>(null)
  const mountedRef = useRef(true)

  useLayoutEffect(() => {
    folderRef.current = folder
    permissionRef.current = permission
  }, [folder, permission])

  const runScan = useCallback((target: PgnDirectoryHandle): Promise<void> => {
    if (!mountedRef.current || folderRef.current !== target) return Promise.resolve()
    if (scanTaskRef.current?.folder === target) return scanTaskRef.current.promise

    const requestId = ++scanSequenceRef.current
    if (permissionRef.current?.folder !== target) {
      setPermission({ folder: target, value: 'checking' })
    }
    setScanningFolder(target)

    const isCurrent = () => mountedRef.current
      && folderRef.current === target
      && scanSequenceRef.current === requestId

    const promise = (async () => {
      let permissionGranted = false
      try {
        const permitted = await hasPgnFolderReadPermission(target)
        if (!isCurrent()) return
        if (!permitted) {
          setPermission({ folder: target, value: 'missing' })
          setListing({ folder: target, value: [] })
          setFolderError('')
          return
        }

        permissionGranted = true
        setPermission({ folder: target, value: 'granted' })
        const nextFiles = await listPgnFiles(target)
        if (!isCurrent()) return
        setListing({ folder: target, value: nextFiles })
        setFolderError('')
      } catch (cause) {
        if (!isCurrent()) return
        const currentPermission = permissionRef.current
        if (!permissionGranted && (currentPermission?.folder !== target || currentPermission.value === 'checking')) {
          setPermission({ folder: target, value: 'error' })
        }
        setFolderError(cause instanceof Error ? cause.message : 'Could not read this folder.')
      } finally {
        if (isCurrent()) setScanningFolder(null)
      }
    })()

    scanTaskRef.current = { folder: target, promise }
    void promise.finally(() => {
      if (scanTaskRef.current?.promise === promise) scanTaskRef.current = null
    })
    return promise
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      scanSequenceRef.current += 1
      fileReadSequenceRef.current += 1
      scanTaskRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!folder) return

    const scan = () => void runScan(folder)
    const refreshWhenActive = () => {
      if (document.visibilityState === 'visible') scan()
    }

    scan()
    const interval = window.setInterval(scan, 3000)
    document.addEventListener('visibilitychange', refreshWhenActive)
    window.addEventListener('focus', refreshWhenActive)

    return () => {
      scanSequenceRef.current += 1
      if (scanTaskRef.current?.folder === folder) scanTaskRef.current = null
      document.removeEventListener('visibilitychange', refreshWhenActive)
      window.removeEventListener('focus', refreshWhenActive)
      window.clearInterval(interval)
    }
  }, [folder, runScan])

  async function connectFolder() {
    setFolderError('')
    setImportFailure(null)
    fileReadSequenceRef.current += 1
    setOpeningRequest(null)
    try {
      const selectedFolder = await choosePgnFolder()
      if (!mountedRef.current) return
      scanSequenceRef.current += 1
      fileReadSequenceRef.current += 1
      scanTaskRef.current = null
      setOpeningRequest(null)
      onFolderChange(selectedFolder)
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return
      setFolderError(cause instanceof Error ? cause.message : 'Could not connect to this folder.')
    }
  }

  async function requestFolderAccess() {
    if (!folder) return
    setFolderError('')
    try {
      const result = await folder.requestPermission({ mode: 'read' })
      if (!mountedRef.current || folderRef.current !== folder) return
      if (result !== 'granted') {
        setPermission({ folder, value: 'missing' })
        setFolderError('Folder access was not granted. You can choose another folder, paste a PGN, or choose one file above.')
        return
      }
      setPermission({ folder, value: 'granted' })
      await runScan(folder)
    } catch (cause) {
      if (mountedRef.current && folderRef.current === folder) {
        setFolderError(cause instanceof Error ? cause.message : 'Could not request folder access.')
      }
    }
  }

  async function openFile(file: PgnFileEntry) {
    if (!folder) return
    const requestId = ++fileReadSequenceRef.current
    const importVersion = importVersionRef.current
    const isCurrent = () => mountedRef.current
      && fileReadSequenceRef.current === requestId
      && folderRef.current === folder
      && importVersionRef.current === importVersion

    setOpeningRequest({ name: file.name, version: importVersion })
    setImportFailure(null)
    try {
      const pgn = await readPgnFile(file.handle)
      if (!isCurrent()) return
      const message = onImport(pgn)
      if (message) setImportFailure({ message, version: importVersion })
    } catch (cause) {
      if (isCurrent()) {
        const message = cause instanceof Error ? cause.message : `Could not read ${file.name}.`
        setImportFailure({ message, version: importVersion })
      }
    } finally {
      if (mountedRef.current && fileReadSequenceRef.current === requestId && folderRef.current === folder) {
        setOpeningRequest(null)
      }
    }
  }

  const permissionStatus = folder
    ? permission?.folder === folder ? permission.value : 'checking'
    : null
  const hasPermission = permissionStatus === 'granted'
  const visibleFiles = listing?.folder === folder ? listing.value : []
  const isScanning = scanningFolder === folder
  const openingName = openingRequest?.version === importVersion ? openingRequest.name : null
  const importError = importFailure?.version === importVersion ? importFailure.message : ''

  return (
    <section className="pgn-folder-library" aria-labelledby="pgn-folder-library-title">
      <div className="pgn-folder-heading">
        <div>
          <p className="eyebrow">Local library</p>
          <h3 id="pgn-folder-library-title">PGN files on your PC</h3>
        </div>
        <div className="pgn-folder-actions">
          <button
            className="button button-quiet pgn-folder-connect"
            type="button"
            onClick={() => void connectFolder()}
            disabled={!pickerSupported}
          >
            {folder ? 'Choose another folder' : 'Connect Downloads folder'}
          </button>
          {folder && permissionStatus === 'missing' && (
            <button className="button button-quiet pgn-folder-connect" type="button" onClick={() => void requestFolderAccess()}>
              Grant folder access
            </button>
          )}
        </div>
      </div>

      {!pickerSupported && !folder ? (
        <p className="pgn-folder-note" role="status">
          Folder listing isn&apos;t supported in this browser. You can still paste a PGN or choose a single file above.
        </p>
      ) : (
        <>
          <div className="pgn-folder-status">
            <span>{folder ? `Folder: ${folder.name}` : 'Choose Downloads or another folder to list saved games.'}</span>
            {folder && (hasPermission || permissionStatus === 'error') && (
              <button className="text-button" type="button" onClick={() => void runScan(folder)} aria-label="Refresh PGN file list">
                Refresh
              </button>
            )}
          </div>
          {folderError && <p className="form-error pgn-folder-error" role="alert">{folderError}</p>}
          {importError && <p className="form-error pgn-folder-error" role="alert">{importError}</p>}
          {!folder ? (
            <p className="pgn-folder-note">The folder is read-only. Its .pgn files refresh while this dialog is open.</p>
          ) : permissionStatus === 'checking' ? (
            <p className="pgn-folder-note" role="status">Checking read access to {folder.name}…</p>
          ) : permissionStatus === 'error' ? (
            <p className="pgn-folder-note" role="status">Could not check folder access. Refresh or choose another folder.</p>
          ) : permissionStatus === 'missing' ? (
            <p className="pgn-folder-note" role="status">Grant read access to show files from {folder.name}, or choose another folder.</p>
          ) : listing?.folder !== folder ? (
            <p className="pgn-folder-note" role="status">
              {isScanning ? 'Checking for PGN files…' : 'Folder contents could not be loaded. Refresh or choose another folder.'}
            </p>
          ) : visibleFiles.length === 0 ? (
            <p className="pgn-folder-empty">No .pgn files in this folder yet.</p>
          ) : (
            <ul className="pgn-folder-list" aria-label="Local PGN files">
              {visibleFiles.map((file) => (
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
