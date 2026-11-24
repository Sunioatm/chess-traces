import { afterEach, describe, expect, it, vi } from 'vitest'
import { choosePgnFolder, hasPgnFolderReadPermission, listPgnFiles, readPgnFile, type PgnDirectoryHandle } from './pgnFolder'

function makeFileHandle(name: string, lastModified: number, contents = ''): FileSystemFileHandle {
  return {
    kind: 'file',
    name,
    getFile: async () => ({
      name,
      lastModified,
      size: contents.length,
      text: async () => contents,
    } as File),
  } as unknown as FileSystemFileHandle
}

function makeDirectory(entries: FileSystemHandle[], permission = 'granted'): PgnDirectoryHandle {
  return {
    async *values() {
      yield* entries
    },
    queryPermission: vi.fn().mockResolvedValue(permission),
  } as unknown as PgnDirectoryHandle
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('local PGN folder access', () => {
  it('lists direct PGN files newest first with a filename tie-breaker', async () => {
    const directory = makeDirectory([
      makeFileHandle('older.PGN', 100),
      makeFileHandle('zeta.pgn', 200),
      makeFileHandle('alpha.PGN', 200),
      makeFileHandle('notes.txt', 300),
      { kind: 'directory', name: 'nested' } as FileSystemDirectoryHandle,
    ])

    const files = await listPgnFiles(directory)

    expect(files.map((file) => file.name)).toEqual(['alpha.PGN', 'zeta.pgn', 'older.PGN'])
    expect(files.map((file) => file.lastModified)).toEqual([200, 200, 100])
  })

  it('orders distinct names deterministically when locale comparison considers them equivalent', async () => {
    const first = makeFileHandle('resume.pgn', 100)
    const second = makeFileHandle('résumé.pgn', 100)
    const forward = await listPgnFiles(makeDirectory([first, second]))
    const reversed = await listPgnFiles(makeDirectory([second, first]))

    expect(forward.map((file) => file.name)).toEqual(['resume.pgn', 'résumé.pgn'])
    expect(reversed.map((file) => file.name)).toEqual(['resume.pgn', 'résumé.pgn'])
  })

  it('returns an empty list when the folder has no PGNs', async () => {
    await expect(listPgnFiles(makeDirectory([makeFileHandle('notes.txt', 100)]))).resolves.toEqual([])
  })

  it('reads text from a selected PGN handle', async () => {
    const file = makeFileHandle('match.pgn', 100, '1. e4 e5 *')

    await expect(readPgnFile(file)).resolves.toBe('1. e4 e5 *')
  })

  it('starts folder picking in Downloads with read-only access', async () => {
    const folder = makeDirectory([])
    const picker = vi.fn().mockResolvedValue(folder)
    vi.stubGlobal('window', { showDirectoryPicker: picker })

    await expect(choosePgnFolder()).resolves.toBe(folder)
    expect(picker).toHaveBeenCalledWith({
      id: 'chess-traces-pgn-folder',
      mode: 'read',
      startIn: 'downloads',
    })
  })

  it('reports missing read permission', async () => {
    const folder = makeDirectory([], 'prompt')

    await expect(hasPgnFolderReadPermission(folder)).resolves.toBe(false)
    expect(folder.queryPermission).toHaveBeenCalledWith({ mode: 'read' })
  })
})
