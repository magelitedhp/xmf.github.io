export interface ClockResult {
  steps: number
  frame: number
  alpha: number
  suspended: boolean
}

/** Timing is supplied by the chosen reference, never by monitor refresh rate. */
export class FixedClock {
  readonly stepMs: number
  private lastTime: number | null = null
  private remainder = 0
  private frameNumber = 0
  private paused = true

  constructor(readonly ticksPerSecond: number, readonly maxCatchUpSteps = 8) {
    if (!Number.isFinite(ticksPerSecond) || ticksPerSecond <= 0 || ticksPerSecond > 1000) {
      throw new Error('Invalid reference tick rate')
    }
    if (!Number.isInteger(maxCatchUpSteps) || maxCatchUpSteps < 1 || maxCatchUpSteps > 120) {
      throw new Error('Invalid catch-up limit')
    }
    this.stepMs = 1000 / ticksPerSecond
  }

  get frame() { return this.frameNumber }
  get isPaused() { return this.paused }

  resume() {
    this.paused = false
    this.lastTime = null
    this.remainder = 0
  }

  pause() {
    this.paused = true
    this.lastTime = null
    this.remainder = 0
  }

  reset() {
    this.pause()
    this.frameNumber = 0
  }

  advance(timeMs: number, tick: (frame: number) => void): ClockResult {
    if (!Number.isFinite(timeMs)) throw new Error('Invalid clock timestamp')
    const result = (steps = 0, suspended = false): ClockResult => ({
      steps, frame: this.frameNumber, alpha: this.remainder / this.stepMs, suspended,
    })
    if (this.paused) return result()
    if (this.lastTime === null) {
      this.lastTime = timeMs
      return result()
    }
    const delta = timeMs - this.lastTime
    // Ignore a stale callback without moving the clock backwards.
    if (delta < 0) return result()
    this.lastTime = timeMs
    const accumulated = this.remainder + delta
    const steps = Math.floor((accumulated + 1e-7) / this.stepMs)
    if (steps > this.maxCatchUpSteps) {
      this.pause()
      return result(0, true)
    }
    this.remainder = Math.max(0, accumulated - steps * this.stepMs)
    let executed = 0
    try {
      while (executed < steps && !this.paused) {
        tick(this.frameNumber)
        this.frameNumber++
        executed++
      }
    } catch (error) {
      this.pause()
      throw error
    }
    return result(executed)
  }
}
