export interface PgnFileEntry {
  name: string
  lastModified: number
  size: number
  handle: FileSystemFileHandle
}

export interface PgnDirectoryHandle extends FileSystemDirectoryHandle {
  queryPermission(descriptor: { mode: 'read' | 'readwrite' }): Promise<PermissionState>
  requestPermission(descriptor: { mode: 'read' | 'readwrite' }): Promise<PermissionState>
}

interface PgnFolderPickerWindow extends Window {
  showDirectoryPicker?: (options: {
    id: string
    mode: 'read'
    startIn: 'downloads'
  }) => Promise<PgnDirectoryHandle>
}

export async function choosePgnFolder(): Promise<PgnDirectoryHandle> {
  if (typeof window === 'undefined') {
    throw new Error('This browser does not support choosing a folder.')
  }
  const pickerWindow = window as PgnFolderPickerWindow
  if (typeof pickerWindow.showDirectoryPicker !== 'function') {
    throw new Error('This browser does not support choosing a folder.')
  }

  return pickerWindow.showDirectoryPicker({
    id: 'chess-traces-pgn-folder',
    mode: 'read',
    startIn: 'downloads',
  })
}

export async function listPgnFiles(folder: PgnDirectoryHandle): Promise<PgnFileEntry[]> {
  const files: PgnFileEntry[] = []

  for await (const entry of folder.values()) {
    if (entry.kind !== 'file' || !entry.name.toLowerCase().endsWith('.pgn')) continue

    const handle = entry as FileSystemFileHandle
    const file = await handle.getFile()
    files.push({
      name: handle.name,
      lastModified: file.lastModified,
      size: file.size,
      handle,
    })
  }

  return files.sort((a, b) => {
    const modifiedOrder = b.lastModified - a.lastModified
    if (modifiedOrder !== 0) return modifiedOrder

    const localeOrder = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    if (localeOrder !== 0) return localeOrder
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0
  })
}

export async function readPgnFile(handle: FileSystemFileHandle): Promise<string> {
  const file = await handle.getFile()
  return file.text()
}

export async function hasPgnFolderReadPermission(folder: PgnDirectoryHandle): Promise<boolean> {
  return (await folder.queryPermission({ mode: 'read' })) === 'granted'
}

export async function savePgnFile(folder: PgnDirectoryHandle, pgn: string, title: string, requestedFilename?: string): Promise<string> {
  await ensureWritePermission(folder)

  const lockManager = typeof navigator !== 'undefined' ? navigator.locks : undefined
  const write = () => requestedFilename
    ? writePgnAsFile(folder, pgn, requestedFilename)
    : writeUniquePgnFile(folder, pgn, title)

  if (lockManager) return lockManager.request('chess-traces-pgn-file-write', write)
  return write()
}

export async function updatePgnFile(folder: PgnDirectoryHandle, existingFilename: string, requestedFilename: string, pgn: string): Promise<string> {
  await ensureWritePermission(folder)

  const lockManager = typeof navigator !== 'undefined' ? navigator.locks : undefined
  const update = () => writePgnUpdate(folder, existingFilename, requestedFilename, pgn)
  if (lockManager) return lockManager.request('chess-traces-pgn-file-write', update)
  return update()
}

export function normalizePgnFilename(filename: string): string {
  const withoutExtension = filename.trim().replace(/\.pgn$/i, '')
  if (!withoutExtension) throw new Error('Enter a file name.')
  return `${safeFilenameStem(withoutExtension)}.pgn`
}

async function ensureWritePermission(folder: PgnDirectoryHandle): Promise<void> {
  let permission = await folder.queryPermission({ mode: 'readwrite' })
  if (permission !== 'granted') permission = await folder.requestPermission({ mode: 'readwrite' })
  if (permission !== 'granted') {
    throw new Error(`Write access to ${folder.name} was not granted.`)
  }
}

async function writeUniquePgnFile(folder: PgnDirectoryHandle, pgn: string, title: string): Promise<string> {
  const existingNames = new Set<string>()
  for await (const entry of folder.values()) {
    if (entry.kind === 'file') existingNames.add(entry.name.toLowerCase())
  }

  const timestamp = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)
  const randomSuffix = globalThis.crypto?.randomUUID?.().slice(0, 8) ?? Math.random().toString(36).slice(2, 10)
  const stem = `${safeFilenameStem(title)} ${timestamp}-${randomSuffix}`
  let filename = `${stem}.pgn`
  let suffix = 2
  while (existingNames.has(filename.toLowerCase())) {
    filename = `${stem} (${suffix}).pgn`
    suffix += 1
  }

  return writePgnAsFile(folder, pgn, filename)
}

async function writePgnAsFile(folder: PgnDirectoryHandle, pgn: string, requestedFilename: string): Promise<string> {
  const filename = normalizePgnFilename(requestedFilename)
  const existingNames = new Set<string>()
  for await (const entry of folder.values()) {
    if (entry.kind === 'file') existingNames.add(entry.name.toLowerCase())
  }
  if (existingNames.has(filename.toLowerCase())) {
    throw new Error(`A file named ${filename} already exists. Choose another name.`)
  }

  const handle = await folder.getFileHandle(filename, { create: true })
  await writePgnContents(handle, pgn, filename)

  return filename
}

async function writePgnUpdate(folder: PgnDirectoryHandle, existingFilename: string, requestedFilename: string, pgn: string): Promise<string> {
  const filename = normalizePgnFilename(requestedFilename)
  if (filename.toLowerCase() === existingFilename.toLowerCase()) {
    const handle = await folder.getFileHandle(existingFilename)
    await writePgnContents(handle, pgn, existingFilename)
    return existingFilename
  }

  const existingNames = new Set<string>()
  for await (const entry of folder.values()) {
    if (entry.kind === 'file') existingNames.add(entry.name.toLowerCase())
  }
  if (existingNames.has(filename.toLowerCase())) {
    throw new Error(`A file named ${filename} already exists. Choose another name.`)
  }

  const destination = await folder.getFileHandle(filename, { create: true })
  await writePgnContents(destination, pgn, filename)

  try {
    await folder.removeEntry(existingFilename)
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'the original file could not be removed'
    throw new Error(`Saved ${filename}, but could not remove ${existingFilename}: ${message}. Both files may remain.`)
  }

  return filename
}

async function writePgnContents(handle: FileSystemFileHandle, pgn: string, filename: string): Promise<void> {
  let writable: FileSystemWritableFileStream | null = null
  try {
    writable = await handle.createWritable()
    await writable.write(pgn.trimEnd() + '\n')
    await writable.close()
  } catch (cause) {
    if (writable) await writable.abort().catch(() => undefined)
    const message = cause instanceof Error ? cause.message : 'The browser could not write the file.'
    throw new Error(`Could not save ${filename}: ${message}`)
  }
}

function safeFilenameStem(title: string): string {
  const normalized = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  const withoutControls = Array.from(normalized)
    .filter((character) => {
      const code = character.charCodeAt(0)
      return code >= 32 && code !== 127
    })
    .join('')
  const cleaned = withoutControls
    .replace(/[<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
    .replace(/[. ]+$/g, '')
  const safe = cleaned || 'chess-game'
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(safe) ? `game-${safe}` : safe
}
