// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { useState } from 'react'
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
}: {
  initialFolder?: PgnDirectoryHandle | null
  onImport?: (pgn: string) => string | null
}) {
  const [folder, setFolder] = useState(initialFolder)
  return <PgnFolderLibrary folder={folder} onFolderChange={setFolder} onImport={onImport} />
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

    expect(screen.getByText(/Folder listing isn't supported in this browser/i)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Connect Downloads folder/i })).toBeDisabled()
  })

  it('connects a folder and renders its PGNs', async () => {
    const file = makeFileHandle('Italian-game.pgn')
    const folder = makeFolder([file])
    setDirectoryPicker(vi.fn().mockResolvedValue(folder))
    render(<FolderLibraryHarness />)

    fireEvent.click(screen.getByRole('button', { name: /Connect Downloads folder/i }))

    expect(await screen.findByRole('button', { name: 'Open Italian-game.pgn' })).toBeTruthy()
    expect(screen.getByText('Folder: Downloads')).toBeTruthy()
  })

  it('shows an empty state when no PGNs exist', async () => {
    render(<FolderLibraryHarness initialFolder={makeFolder([])} />)

    expect(await screen.findByText('No .pgn files in this folder yet.')).toBeTruthy()
  })

  it('offers reconnect when folder permission is missing', async () => {
    const file = makeFileHandle('saved-game.pgn')
    const folder = makeFolder([file], 'prompt', 'granted')
    render(<FolderLibraryHarness initialFolder={folder} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Grant folder access' }))

    expect(folder.requestPermission).toHaveBeenCalledWith({ mode: 'read' })
    expect(await screen.findByRole('button', { name: 'Open saved-game.pgn' })).toBeTruthy()
  })

  it('refreshes the list on the interval and when the tab returns to the foreground', async () => {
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

  it('renders the library inside the Import PGN dialog', () => {
    render(
      <PgnImportDialog
        onClose={vi.fn()}
        onImport={vi.fn().mockReturnValue(null)}
        folder={null}
        onFolderChange={vi.fn()}
      />,
    )

    expect(screen.getByRole('heading', { name: 'PGN files on your PC' })).toBeTruthy()
  })
})
