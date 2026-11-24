import { describe, expect, it, vi } from 'vitest'
import { StockfishService } from './StockfishService'

class FakeWorker {
  onmessage: ((event: MessageEvent<string>) => void) | null = null
  onerror: ((event: ErrorEvent) => void) | null = null
  messages: string[] = []
  terminated = false

  postMessage(message: string) {
    this.messages.push(message)
  }

  terminate() {
    this.terminated = true
  }

  emit(data: string) {
    this.onmessage?.({ data } as MessageEvent<string>)
  }
}

async function readyService(worker: FakeWorker) {
  const service = new StockfishService(() => worker)
  const ready = service.initialize()
  expect(worker.messages).toEqual(['uci'])
  worker.emit('uciok')
  expect(worker.messages).toEqual(['uci', 'isready'])
  worker.emit('readyok')
  await ready
  return service
}

describe('Stockfish service', () => {
  it('waits for a stopped search before starting the latest position', async () => {
    const worker = new FakeWorker()
    const service = await readyService(worker)
    const oldResult = vi.fn()
    const newResult = vi.fn()
    const firstFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    const secondFen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'

    service.analyze(firstFen, 8, oldResult)
    service.analyze(secondFen, 10, newResult)
    worker.emit('info depth 8 score cp 60 pv e2e4')
    worker.emit('bestmove e2e4')

    expect(oldResult).not.toHaveBeenCalled()
    expect(worker.messages.slice(-3)).toEqual([
      'stop',
      `position fen ${secondFen}`,
      'go depth 10',
    ])

    worker.emit('info depth 10 score cp 42 pv e2e4 e7e5')
    worker.emit('bestmove e2e4')

    expect(newResult).toHaveBeenCalledTimes(2)
    expect(newResult.mock.lastCall?.[0]).toMatchObject({
      fen: secondFen,
      score: { kind: 'cp', value: 42 },
      bestMove: 'e2e4',
      depth: 10,
    })
    service.destroy()
  })
})
