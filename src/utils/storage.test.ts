import { describe, expect, it } from 'vitest'
import { createGameSession } from '../chess/GameSession'
import { DEFAULT_SETTINGS, loadSavedState, saveSavedState } from './storage'

class MemoryStorage {
  private values = new Map<string, string>()

  getItem(key: string) {
    return this.values.get(key) ?? null
  }

  setItem(key: string, value: string) {
    this.values.set(key, value)
  }
}

describe('local session storage', () => {
  it('restores the imported game, selected line, and settings', () => {
    const storage = new MemoryStorage()
    const session = createGameSession('1. e4 e5 2. Nf3 *')
    const savedSession = { ...session, currentNodeId: 'main-2' }

    saveSavedState(storage, savedSession, { ...DEFAULT_SETTINGS, depth: 15 })
    const restored = loadSavedState(storage)

    expect(restored?.session.currentNodeId).toBe('main-2')
    expect(restored?.session.tree.nodes['main-2'].san).toBe('e5')
    expect(restored?.settings.depth).toBe(15)
  })

  it('ignores malformed data and incompatible saved sessions', () => {
    const storage = new MemoryStorage()
    storage.setItem('chess-traces-session-v1', '{broken json')
    expect(loadSavedState(storage)).toBeNull()

    storage.setItem(
      'chess-traces-session-v1',
      JSON.stringify({ version: 1, pgn: '1. e5', settings: DEFAULT_SETTINGS }),
    )
    expect(loadSavedState(storage)).toBeNull()
  })
})
