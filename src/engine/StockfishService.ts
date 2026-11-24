import { parseUciInfo, type EngineAnalysis } from './UciParser'

interface EngineWorker {
  onmessage: ((event: MessageEvent<string>) => void) | null
  onerror: ((event: ErrorEvent) => void) | null
  postMessage(message: string): void
  terminate(): void
}

interface SearchJob {
  id: number
  fen: string
  depth: number
  onUpdate: (analysis: EngineAnalysis) => void
  latest: EngineAnalysis | null
  cancelled: boolean
}

export class StockfishService {
  private readonly createWorker: () => EngineWorker
  private worker: EngineWorker | null = null
  private initialization: Promise<void> | null = null
  private resolveInitialization: (() => void) | null = null
  private rejectInitialization: ((error: Error) => void) | null = null
  private initializationTimeout: ReturnType<typeof setTimeout> | null = null
  private ready = false
  private destroyed = false
  private nextJobId = 0
  private active: SearchJob | null = null
  private pending: SearchJob | null = null
  private stopping = false

  constructor(createWorker: () => EngineWorker = makeWorker) {
    this.createWorker = createWorker
  }

  initialize(): Promise<void> {
    if (this.ready) return Promise.resolve()
    if (this.initialization) return this.initialization
    if (this.destroyed) return Promise.reject(new Error('The engine has been closed.'))

    this.initialization = new Promise<void>((resolve, reject) => {
      this.resolveInitialization = resolve
      this.rejectInitialization = reject
      this.initializationTimeout = globalThis.setTimeout(() => {
        reject(new Error('Stockfish did not respond. Check that the local engine files are available.'))
      }, 15000)

      this.worker = this.createWorker()
      this.worker.onmessage = ({ data }) => {
        if (data === 'readyok') {
          if (this.initializationTimeout) globalThis.clearTimeout(this.initializationTimeout)
          this.initializationTimeout = null
          this.ready = true
          this.resolveInitialization?.()
          this.resolveInitialization = null
          this.rejectInitialization = null
          this.startPending()
          return
        }

        if (data === 'uciok') {
          this.worker?.postMessage('isready')
          return
        }

        this.handleSearchLine(data)
      }
      this.worker.onerror = () => {
        if (this.initializationTimeout) globalThis.clearTimeout(this.initializationTimeout)
        this.initializationTimeout = null
        const error = new Error('Stockfish could not start. Try reloading the page.')
        this.rejectInitialization?.(error)
        this.resolveInitialization = null
        this.rejectInitialization = null
      }
      this.worker.postMessage('uci')
    })

    return this.initialization
  }

  analyze(fen: string, depth: number, onUpdate: (analysis: EngineAnalysis) => void): number {
    const job: SearchJob = {
      id: ++this.nextJobId,
      fen,
      depth,
      onUpdate,
      latest: null,
      cancelled: false,
    }

    this.pending = job
    if (this.active && !this.stopping) {
      this.stopping = true
      this.worker?.postMessage('stop')
    } else {
      this.startPending()
    }

    return job.id
  }

  cancel(jobId: number): void {
    if (this.pending?.id === jobId) this.pending = null
    if (this.active?.id !== jobId || this.stopping) return

    this.active.cancelled = true
    this.stopping = true
    this.worker?.postMessage('stop')
  }

  destroy(): void {
    this.destroyed = true
    if (this.initializationTimeout) globalThis.clearTimeout(this.initializationTimeout)
    this.initializationTimeout = null
    this.rejectInitialization?.(new Error('The engine has been closed.'))
    this.resolveInitialization = null
    this.rejectInitialization = null
    this.worker?.terminate()
    this.worker = null
    this.active = null
    this.pending = null
  }

  private startPending(): void {
    if (!this.ready || this.active || this.destroyed || !this.pending) return

    const job = this.pending
    this.pending = null
    this.active = job
    this.worker?.postMessage(`position fen ${job.fen}`)
    this.worker?.postMessage(`go depth ${job.depth}`)
  }

  private handleSearchLine(line: string): void {
    const job = this.active
    if (!job) return

    if (line.startsWith('info ')) {
      const analysis = parseUciInfo(line, job.fen)
      if (!analysis) return
      job.latest = analysis
      if (!this.stopping && !job.cancelled) job.onUpdate(analysis)
      return
    }

    if (!line.startsWith('bestmove ')) return

    if (this.stopping || job.cancelled) {
      this.active = null
      this.stopping = false
      this.startPending()
      return
    }

    const bestMove = line.split(/\s+/)[1]
    const result: EngineAnalysis = {
      fen: job.fen,
      score: job.latest?.score ?? { kind: 'cp', value: 0 },
      depth: job.latest?.depth ?? 0,
      bestMove: bestMove && bestMove !== '(none)' && bestMove !== '0000' ? bestMove : null,
      pv: job.latest?.pv ?? [],
      complete: true,
    }
    job.onUpdate(result)
    this.active = null
    this.startPending()
  }
}

function makeWorker(): EngineWorker {
  const engineUrl = new URL(
    `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`,
    window.location.origin,
  )
  return new Worker(engineUrl, { type: 'classic' }) as EngineWorker
}
