import { describe, expect, it } from 'vitest'
import { classifyMove } from './MoveClassifier'

describe('move classification', () => {
  it('classifies engine choices by evaluation loss instead of move mismatch', () => {
    expect(classifyMove({ kind: 'cp', value: 20 }, { kind: 'cp', value: 20 }, 'w', true)).toBe('Best')
    expect(classifyMove({ kind: 'cp', value: 80 }, { kind: 'cp', value: 45 }, 'w', false)).toBe('Good')
    expect(classifyMove({ kind: 'cp', value: 160 }, { kind: 'cp', value: 60 }, 'w', false)).toBe('Inaccuracy')
    expect(classifyMove({ kind: 'cp', value: 240 }, { kind: 'cp', value: 60 }, 'w', false)).toBe('Mistake')
    expect(classifyMove({ kind: 'cp', value: 400 }, { kind: 'cp', value: 50 }, 'w', false)).toBe('Blunder')
  })

  it('measures loss from the moving side and softens labels in won positions', () => {
    expect(classifyMove({ kind: 'cp', value: -20 }, { kind: 'cp', value: 80 }, 'b', false)).toBe('Inaccuracy')
    expect(classifyMove({ kind: 'cp', value: 800 }, { kind: 'cp', value: 500 }, 'w', false)).toBe('Good')
  })

  it('treats a lost mate as a blunder', () => {
    expect(classifyMove({ kind: 'mate', value: 2 }, { kind: 'cp', value: 30 }, 'w', false)).toBe('Blunder')
  })
})
