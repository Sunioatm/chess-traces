// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { StrictMode, useRef, useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PgnDirectoryHandle } from '../utils/pgnFolder'
import { PgnFolderLibrary } from './PgnFolderLibrary'
import { PgnImportDialog } from './PgnImportDialog'

function makeFileHandle(name: string, contents = '1. e4 e5 *', lastModified = 100): FileSystemFileHandle {
  return {
    kind: 'file',
    name,
    getFile: vi.fn().mockResolvedValue({
      name,
      lastModified,
      size: contents.length,
      text: async () => contents,
    } as File),
  } as unknown as FileSystemFileHandle
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((resolvePromise) => { resolve = resolvePromise })
  return { promise, resolve }
}

function makeFolder(
  entries: FileSystemHandle[] = [],
  permission = 'granted',
  requestResult = 'granted',
): PgnDirectoryHandle {
  let currentPermission = permission
  return {
    kind: 'directory',
    name: 'Downloads',
    async *values() {
      yield* entries
    },
    queryPermission: vi.fn().mockImplementation(async () => currentPermission),
    requestPermission: vi.fn().mockImplementation(async () => {
      currentPermission = requestResult
      return requestResult
    }),
  } as unknown as PgnDirectoryHandle
}

function FolderLibraryHarness({
  initialFolder = null,
  onImport = vi.fn().mockReturnValue(null),
  importVersion = 0,
}: {
  initialFolder?: PgnDirectoryHandle | null
  onImport?: (pgn: string) => string | null
  importVersion?: number
}) {
  const [folder, setFolder] = useState(initialFolder)
  const importVersionRef = useRef(importVersion)
  return (
    <PgnFolderLibrary
      folder={folder}
      onFolderChange={setFolder}
      onImport={onImport}
      actionVersionRef={importVersionRef}
      actionVersion={importVersion}
      refreshToken={importVersion}
    />
  )
}

function setDirectoryPicker(picker: ReturnType<typeof vi.fn>) {
  Object.defineProperty(window, 'showDirectoryPicker', { configurable: true, value: picker })
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  Reflect.deleteProperty(window, 'showDirectoryPicker')
})

describe('local PGN folder library', () => {
  it('explains folder listing is unavailable when the picker is unsupported', () => {
    render(<FolderLibraryHarness />)

    expect(screen.getByText(/Folder listing is not supported in this browser/i)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Connect local folder/i })).toBeDisabled()
  })

  it('connects a folder and renders its PGNs', async () => {
    const file = makeFileHandle('Italian-game.pgn')
    const folder = makeFolder([file])
    setDirectoryPicker(vi.fn().mockResolvedValue(folder))
    render(<FolderLibraryHarness />)

    fireEvent.click(screen.getByRole('button', { name: /Connect local folder/i }))

    expect(await screen.findByRole('button', { name: 'Open Italian-game.pgn' })).toBeTruthy()
    expect(screen.getByText('Folder: Downloads')).toBeTruthy()
  })

  it('shows an empty state when no PGNs exist', async () => {
    render(<FolderLibraryHarness initialFolder={makeFolder([])} />)

    expect(await screen.findByText('No .pgn files in this folder yet.')).toBeTruthy()
  })

  it('shows a permission check before offering to grant access', async () => {
    const permission = deferred<PermissionState>()
    const folder = makeFolder([])
    ;(folder.queryPermission as ReturnType<typeof vi.fn>).mockReturnValueOnce(permission.promise)
    render(<FolderLibraryHarness initialFolder={folder} />)

    expect(screen.getByRole('status')).toHaveTextContent('Checking access to Downloads')
    expect(screen.queryByRole('button', { name: 'Grant folder access' })).toBeNull()
    await act(async () => {
      permission.resolve('prompt')
      await permission.promise
    })

    expect(await screen.findByRole('button', { name: 'Grant folder access' })).toBeTruthy()
  })

  it('offers reconnect when folder permission is missing', async () => {
    const file = makeFileHandle('saved-game.pgn')
    const folder = makeFolder([file], 'prompt', 'granted')
    setDirectoryPicker(vi.fn().mockResolvedValue(makeFolder([])))
    render(<FolderLibraryHarness initialFolder={folder} />)

    expect(screen.getByRole('button', { name: 'Choose another folder' })).toBeEnabled()
    fireEvent.click(await screen.findByRole('button', { name: 'Grant folder access' }))

    expect(folder.requestPermission).toHaveBeenCalledWith({ mode: 'read' })
    expect(await screen.findByRole('button', { name: 'Open saved-game.pgn' })).toBeTruthy()
  })

  it('refreshes on the interval, tab visibility, and window focus', async () => {
    vi.useFakeTimers()
    const file = makeFileHandle('live-game.pgn')
    const folder = makeFolder([file])
    render(<FolderLibraryHarness initialFolder={folder} />)
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    const readsAfterInitialScan = (file.getFile as ReturnType<typeof vi.fn>).mock.calls.length

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect((file.getFile as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(readsAfterInitialScan)

    const readsAfterInterval = (file.getFile as ReturnType<typeof vi.fn>).mock.calls.length
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
      await Promise.resolve()
      await Promise.resolve()
    })
    expect((file.getFile as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(readsAfterInterval)

    const readsAfterVisibility = (file.getFile as ReturnType<typeof vi.fn>).mock.calls.length
    await act(async () => {
      window.dispatchEvent(new Event('focus'))
      await Promise.resolve()
      await Promise.resolve()
    })
    expect((file.getFile as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(readsAfterVisibility)
  })

  it('imports the selected PGN', async () => {
    const file = makeFileHandle('match.pgn', '1. e4 e5 2. Nf3 *')
    const onImport = vi.fn().mockReturnValue(null)
    render(<FolderLibraryHarness initialFolder={makeFolder([file])} onImport={onImport} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Open match.pgn' }))

    await waitFor(() => expect(onImport).toHaveBeenCalledWith('1. e4 e5 2. Nf3 *'))
  })

  it('keeps the dialog open when a listed PGN is invalid', async () => {
    const file = makeFileHandle('broken.pgn', 'not a pgn')
    const onImport = vi.fn().mockReturnValue('That PGN could not be imported.')
    render(<FolderLibraryHarness initialFolder={makeFolder([file])} onImport={onImport} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Open broken.pgn' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('That PGN could not be imported.')
  })

  it('keeps an invalid-PGN error visible after a background refresh', async () => {
    vi.useFakeTimers()
    const file = makeFileHandle('broken.pgn', 'not a pgn')
    const onImport = vi.fn().mockReturnValue('That PGN could not be imported.')
    render(<FolderLibraryHarness initialFolder={makeFolder([file])} onImport={onImport} />)
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Open broken.pgn' }))
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(screen.getByRole('alert')).toHaveTextContent('That PGN could not be imported.')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })

    expect(screen.getByRole('alert')).toHaveTextContent('That PGN could not be imported.')
  })

  it('shows the first malformed folder import error under StrictMode', async () => {
    const file = makeFileHandle('broken.pgn', 'not a pgn')
    const onImport = vi.fn().mockReturnValue('That PGN could not be imported.')
    render(
      <StrictMode>
        <PgnFolderLibrary
          folder={makeFolder([file])}
          onFolderChange={vi.fn()}
          onImport={onImport}
          actionVersionRef={{ current: 0 }}
          actionVersion={0}
          refreshToken={0}
        />
      </StrictMode>,
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Open broken.pgn' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('That PGN could not be imported.')
  })

  it('clears a listed-PGN error when a newer manual import attempt starts', async () => {
    const file = makeFileHandle('broken.pgn', 'not a pgn')
    const folder = makeFolder([file])
    const onImport = vi.fn().mockReturnValue('That PGN could not be imported.')
    const importVersionRef = { current: 0 }
    let importVersion = 0
    const { rerender } = render(
      <PgnFolderLibrary
        folder={folder}
        onFolderChange={vi.fn()}
        onImport={onImport}
        actionVersionRef={importVersionRef}
        actionVersion={importVersion}
        refreshToken={importVersion}
      />,
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Open broken.pgn' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('That PGN could not be imported.')
    importVersion += 1
    importVersionRef.current = importVersion
    rerender(
      <PgnFolderLibrary
        folder={folder}
        onFolderChange={vi.fn()}
        onImport={onImport}
        actionVersionRef={importVersionRef}
        actionVersion={importVersion}
        refreshToken={importVersion}
      />,
    )

    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('does not import a listed PGN after the dialog is unmounted', async () => {
    const pendingFile = deferred<File>()
    const file = makeFileHandle('slow.pgn')
    const onImport = vi.fn().mockReturnValue(null)
    const { unmount } = render(<FolderLibraryHarness initialFolder={makeFolder([file])} onImport={onImport} />)
    await screen.findByRole('button', { name: 'Open slow.pgn' })
    ;(file.getFile as ReturnType<typeof vi.fn>).mockReturnValueOnce(pendingFile.promise)

    fireEvent.click(screen.getByRole('button', { name: 'Open slow.pgn' }))
    unmount()
    await act(async () => {
      pendingFile.resolve({ text: async () => '1. e4 e5 *' } as File)
      await pendingFile.promise
    })

    expect(onImport).not.toHaveBeenCalled()
  })

  it('does not import a selected PGN file after the dialog closes while reading', async () => {
    const pendingContents = deferred<string>()
    const file = { name: 'slow.pgn', text: () => pendingContents.promise } as File
    const onImport = vi.fn().mockReturnValue(null)
    const onClose = vi.fn()
    const { unmount } = render(
      <PgnImportDialog
        onClose={onClose}
        onImport={onImport}
        onAddToQueue={vi.fn().mockResolvedValue(null)}
        onBeginImportAttempt={vi.fn()}
        onOpenQueued={vi.fn()}
        onRemoveQueued={vi.fn()}
        onSaveQueued={vi.fn()}
        onConnectFolder={vi.fn()}
        savingQueueIds={new Set()}
        folderConnected={false}
        queue={[]}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /Choose PGN file/ }))
    fireEvent.change(screen.getByLabelText(/Choose a .pgn file/), { target: { files: [file] } })
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(onClose).toHaveBeenCalledOnce()
    unmount()
    await act(async () => {
      pendingContents.resolve('1. e4 e5 *')
      await pendingContents.promise
    })

    expect(onImport).not.toHaveBeenCalled()
  })

  it('keeps a newer queued PGN from being replaced by a slower folder read', async () => {
    const pendingFile = deferred<File>()
    const file = makeFileHandle('slow.pgn')
    const folder = makeFolder([file])
    const actionVersionRef = { current: 0 }
    const onImport = vi.fn().mockReturnValue(null)
    const onAddToQueue = vi.fn().mockResolvedValue(null)
    render(
      <>
        <PgnFolderLibrary
          folder={folder}
          onFolderChange={vi.fn()}
          onImport={onImport}
          actionVersionRef={actionVersionRef}
          actionVersion={0}
          refreshToken={0}
        />
        <PgnImportDialog
          onClose={vi.fn()}
          onImport={onImport}
          onAddToQueue={onAddToQueue}
          onBeginImportAttempt={() => { actionVersionRef.current += 1 }}
          onOpenQueued={vi.fn()}
          onRemoveQueued={vi.fn()}
          onSaveQueued={vi.fn()}
          onConnectFolder={vi.fn()}
          savingQueueIds={new Set()}
          folderConnected={false}
          queue={[]}
        />
      </>,
    )
    await screen.findByRole('button', { name: 'Open slow.pgn' })
    ;(file.getFile as ReturnType<typeof vi.fn>).mockReturnValueOnce(pendingFile.promise)

    fireEvent.click(screen.getByRole('button', { name: 'Open slow.pgn' }))
    fireEvent.change(screen.getByLabelText('Paste one game in PGN format'), { target: { value: '1. d4 d5 *' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add to queue' }))
    await waitFor(() => expect(onAddToQueue).toHaveBeenCalledWith('1. d4 d5 *'))
    await act(async () => {
      pendingFile.resolve({ text: async () => '1. e4 e5 *' } as File)
      await pendingFile.promise
    })

    expect(onImport).not.toHaveBeenCalled()
  })

  it('does not import a listed PGN after a newer manual import attempt starts', async () => {
    const pendingFile = deferred<File>()
    const file = makeFileHandle('slow.pgn')
    const folder = makeFolder([file])
    const onImport = vi.fn().mockReturnValue(null)
    const importVersionRef = { current: 0 }
    let importVersion = 0
    const { rerender } = render(
      <PgnFolderLibrary
        folder={folder}
        onFolderChange={vi.fn()}
        onImport={onImport}
        actionVersionRef={importVersionRef}
        actionVersion={importVersion}
        refreshToken={importVersion}
      />,
    )
    await screen.findByRole('button', { name: 'Open slow.pgn' })
    ;(file.getFile as ReturnType<typeof vi.fn>).mockReturnValueOnce(pendingFile.promise)

    fireEvent.click(screen.getByRole('button', { name: 'Open slow.pgn' }))
    importVersion += 1
    importVersionRef.current = importVersion
    rerender(
      <PgnFolderLibrary
        folder={folder}
        onFolderChange={vi.fn()}
        onImport={onImport}
        actionVersionRef={importVersionRef}
        actionVersion={importVersion}
        refreshToken={importVersion}
      />,
    )
    await act(async () => {
      pendingFile.resolve({ text: async () => '1. e4 e5 *' } as File)
      await pendingFile.promise
    })

    expect(onImport).not.toHaveBeenCalled()
  })

  it('shows a newly chosen folder without restoring stale results from the previous folder', async () => {
    const oldFolderFile = makeFileHandle('old-folder.pgn')
    const nextFolderFile = makeFileHandle('new-folder.pgn')
    const nextFolder = makeFolder([nextFolderFile])
    const pendingFile = deferred<File>()
    const oldFolder = makeFolder([oldFolderFile])
    setDirectoryPicker(vi.fn().mockResolvedValue(nextFolder))
    render(<FolderLibraryHarness initialFolder={oldFolder} />)
    await screen.findByRole('button', { name: 'Open old-folder.pgn' })
    ;(oldFolderFile.getFile as ReturnType<typeof vi.fn>).mockReturnValueOnce(pendingFile.promise)

    fireEvent.click(screen.getByRole('button', { name: 'Refresh PGN file list' }))
    fireEvent.click(screen.getByRole('button', { name: 'Choose another folder' }))

    expect(await screen.findByRole('button', { name: 'Open new-folder.pgn' })).toBeTruthy()
    await act(async () => {
      pendingFile.resolve({ text: async () => '1. e4 e5 *', lastModified: 100, size: 10 } as File)
      await pendingFile.promise
    })

    expect(screen.queryByRole('button', { name: 'Open old-folder.pgn' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Open new-folder.pgn' })).toBeTruthy()
  })

  it('keeps folder listing errors separate from permission recovery', async () => {
    const folder = makeFolder([])
    Object.defineProperty(folder, 'values', {
      configurable: true,
      value: async function* () { yield* []; throw new Error('Folder is temporarily unavailable.') },
    })
    render(<FolderLibraryHarness initialFolder={folder} />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Folder is temporarily unavailable.')
    expect(screen.queryByText('No .pgn files in this folder yet.')).toBeNull()
    expect(screen.getByRole('button', { name: 'Refresh PGN file list' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Choose another folder' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Grant folder access' })).toBeNull()
  })

  it('does not show an empty state when the first scan fails after permission is granted', async () => {
    const folder = makeFolder([], 'prompt', 'granted')
    Object.defineProperty(folder, 'values', {
      configurable: true,
      value: async function* () { yield* []; throw new Error('Folder is temporarily unavailable.') },
    })
    render(<FolderLibraryHarness initialFolder={folder} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Grant folder access' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Folder is temporarily unavailable.')
    expect(screen.queryByText('No .pgn files in this folder yet.')).toBeNull()
    expect(screen.getByRole('button', { name: 'Refresh PGN file list' })).toBeTruthy()
  })

  it('shows separate paste and file import modes with the current queue count', () => {
    render(
      <PgnImportDialog
        onClose={vi.fn()}
        onImport={vi.fn().mockReturnValue(null)}
        onAddToQueue={vi.fn().mockResolvedValue(null)}
        onBeginImportAttempt={vi.fn()}
        onOpenQueued={vi.fn()}
        onRemoveQueued={vi.fn()}
        onSaveQueued={vi.fn()}
        onConnectFolder={vi.fn()}
        savingQueueIds={new Set()}
        folderConnected={false}
        queue={[]}
      />,
    )

    expect(screen.getByRole('button', { name: /Paste PGN/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /Choose PGN file/ })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('heading', { name: 'Pasted game queue' })).toBeTruthy()
    expect(screen.getByLabelText('0 queued games')).toBeTruthy()
  })
})
