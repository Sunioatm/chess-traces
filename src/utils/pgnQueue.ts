import type { PgnDirectoryHandle } from './pgnFolder'

export interface PgnQueueEntry {
  id: string
  pgn: string
  title: string
  savedFileName: string | null
  savedFolder: PgnDirectoryHandle | null
  desiredFileName: string | null
  saveMessage: string | null
}

export function getPgnDisplayTitle(headers: Record<string, string>): string {
  const event = usableHeader(headers.Event)
  const white = usableHeader(headers.White)
  const black = usableHeader(headers.Black)
  const players = [white, black].filter(Boolean).join(' vs ')

  if (event && players) return `${event} — ${players}`
  return event || players || 'Untitled game'
}

export function createPgnQueueEntry(
  pgn: string,
  headers: Record<string, string>,
  savedFileName: string | null,
  saveMessage: string | null,
): PgnQueueEntry {
  return {
    id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    pgn,
    title: getPgnDisplayTitle(headers),
    savedFileName,
    savedFolder: null,
    desiredFileName: null,
    saveMessage,
  }
}

function usableHeader(value: string | undefined): string {
  const trimmed = value?.trim()
  return trimmed && trimmed !== '?' ? trimmed : ''
}
