export interface PgnFileEntry {
  name: string
  lastModified: number
  size: number
  handle: FileSystemFileHandle
}

export interface PgnDirectoryHandle extends FileSystemDirectoryHandle {
  queryPermission(descriptor: { mode: 'read' }): Promise<PermissionState>
  requestPermission(descriptor: { mode: 'read' }): Promise<PermissionState>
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
