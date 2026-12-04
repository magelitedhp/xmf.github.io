export type WeaponActionKind = 'reload' | 'switch' | 'melee' | 'inspect'
export const RELOAD_INSERT = .72
export class WeaponAction {
  current: { kind: WeaponActionKind; elapsed: number; duration: number; empty: boolean; heavy: boolean; fired: Set<string> } | null = null
  get busy() { return !!this.current }
  get progress() { return this.current ? this.current.elapsed / this.current.duration : 0 }
  start(kind: WeaponActionKind, duration: number, empty = false, heavy = false) {
    this.current = { kind, elapsed: 0, duration, empty, heavy, fired: new Set() }
  }
  cancel() { this.current = null }
  tick(dt: number) {
    const a = this.current, events: string[] = []
    if (!a) return events
    a.elapsed = Math.min(a.duration, a.elapsed + dt)
    const marks: [number, string][] = a.kind === 'reload'
      ? [[.18, 'mag-out'], [RELOAD_INSERT, 'mag-in'], [.9, a.empty ? 'bolt' : 'ready']]
      : a.kind === 'melee' ? [[a.heavy ? .48 : .36, 'melee-hit']]
      : a.kind === 'switch' ? [[.45, 'equip']] : []
    for (const [at, event] of marks) if (this.progress >= at && !a.fired.has(event)) { a.fired.add(event); events.push(event) }
    if (a.elapsed >= a.duration) { events.push('complete'); this.current = null }
    return events
  }
}
