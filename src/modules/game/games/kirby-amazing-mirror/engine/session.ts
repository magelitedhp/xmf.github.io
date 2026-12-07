import { FixedClock } from './clock'
import { InputState, type InputFrame } from './input'

export type SessionPhase = 'idle' | 'loading' | 'playing' | 'paused' | 'game-over' | 'ending' | 'error' | 'disposed'
/** Return ending only AFTER the interactive finale/credits and their save events finish. */
export type TickOutcome = 'continue' | 'game-over' | 'ending'

/** A real game implementation supplies these methods; no demonstration world is substituted. */
export interface GameWorld<Snapshot> {
  tick(frame: number, input: InputFrame): TickOutcome
  render(alpha: number): void
  setPaused(paused: boolean): void
  snapshot(): Snapshot
  dispose(): void
}

export interface FrameScheduler {
  request(callback: (timestamp: number) => void): number
  cancel(id: number): void
}

export class GameSession<Snapshot> {
  readonly input = new InputState()
  readonly clock: FixedClock
  private world: GameWorld<Snapshot> | null = null
  private phaseValue: SessionPhase = 'idle'
  private errorValue: unknown = null
  private requestId: number | null = null
  private loading: AbortController | null = null
  private generation = 0
  private frameGeneration = 0

  constructor(
    ticksPerSecond: number,
    private scheduler: FrameScheduler,
    private changed: (phase: SessionPhase) => void = () => {},
  ) {
    this.clock = new FixedClock(ticksPerSecond)
  }

  get phase() { return this.phaseValue }
  get error() { return this.errorValue }

  private setPhase(phase: SessionPhase) {
    this.phaseValue = phase
    this.changed(phase)
  }

  private stopFrames() {
    this.frameGeneration++
    if (this.requestId !== null) this.scheduler.cancel(this.requestId)
    this.requestId = null
    this.clock.pause()
    this.input.clear()
  }

  private releaseWorld() {
    const previous = this.world
    this.world = null
    previous?.dispose()
  }

  private fail(error: unknown) {
    this.stopFrames()
    this.errorValue = error
    try { this.releaseWorld() } catch { /* Preserve the original failure. */ }
    this.setPhase('error')
  }

  async start(load: (signal: AbortSignal) => Promise<GameWorld<Snapshot>>): Promise<boolean> {
    if (this.phase === 'disposed') throw new Error('Session has been disposed')
    const generation = ++this.generation
    this.loading?.abort()
    const controller = new AbortController()
    this.loading = controller
    this.stopFrames()
    this.clock.reset()
    this.errorValue = null
    try {
      this.releaseWorld()
      this.setPhase('loading')
      const world = await load(controller.signal)
      if (generation !== this.generation || controller.signal.aborted) {
        world.dispose()
        return false
      }
      this.loading = null
      this.world = world
      world.setPaused(false)
      world.render(0)
      this.clock.resume()
      this.setPhase('playing')
      this.queueFrame()
      return true
    } catch (error) {
      if (generation !== this.generation || controller.signal.aborted) return false
      this.loading = null
      this.fail(error)
      return false
    }
  }

  private queueFrame() {
    if (this.phase !== 'playing' || this.requestId !== null) return
    const generation = this.generation
    const frameGeneration = this.frameGeneration
    this.requestId = this.scheduler.request(time => {
      if (generation !== this.generation || frameGeneration !== this.frameGeneration || this.phase !== 'playing') return
      this.requestId = null
      const world = this.world
      if (!world) return
      try {
        const result = this.clock.advance(time, frame => {
          const outcome = world.tick(frame, this.input.sample())
          if (outcome !== 'continue') {
            this.stopFrames()
            world.setPaused(true)
            this.setPhase(outcome)
          }
        })
        if (result.suspended) this.pause()
        world.render(result.alpha)
        this.queueFrame()
      } catch (error) { this.fail(error) }
    })
  }

  pause() {
    if (this.phase !== 'playing') return
    this.stopFrames()
    try {
      this.world?.setPaused(true)
      this.setPhase('paused')
    } catch (error) { this.fail(error) }
  }

  resume() {
    if (this.phase !== 'paused') return
    this.input.clear()
    try {
      this.world?.setPaused(false)
      this.clock.resume()
      this.setPhase('playing')
      this.queueFrame()
    } catch (error) { this.fail(error) }
  }

  snapshot(): Snapshot {
    if (!this.world || !['playing', 'paused', 'game-over', 'ending'].includes(this.phase)) {
      throw new Error('No active world to save')
    }
    return this.world.snapshot()
  }

  /** Called by the host's return-to-menu action. */
  reset() {
    if (this.phase === 'disposed') return
    this.generation++
    this.loading?.abort()
    this.loading = null
    this.stopFrames()
    this.clock.reset()
    try {
      this.releaseWorld()
      this.errorValue = null
      this.setPhase('idle')
    } catch (error) { this.fail(error) }
  }

  dispose() {
    if (this.phase === 'disposed') return
    this.reset()
    this.setPhase('disposed')
  }
}
