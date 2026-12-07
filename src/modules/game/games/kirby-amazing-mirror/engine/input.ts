/** Browser inputs only. Gamepad integration is explicitly deferred. */
export const actions = ['up', 'down', 'left', 'right', 'a', 'b', 'l', 'r', 'start', 'select'] as const
export type Action = typeof actions[number]
export type Bindings = Readonly<Record<string, Action>>

export const defaultBindings: Bindings = Object.freeze({
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  KeyZ: 'a', KeyX: 'b', KeyQ: 'l', KeyE: 'r', Enter: 'start', ShiftRight: 'select',
})

export interface InputFrame {
  held: ReadonlySet<Action>
  pressed: ReadonlySet<Action>
  released: ReadonlySet<Action>
}

/** Each key/pointer owns its hold, so releasing one cannot cancel another. */
export class InputState {
  private sources = new Map<string, Action>()
  private pressed = new Set<Action>()
  private released = new Set<Action>()

  press(source: string, action: Action) {
    if (this.sources.get(source) === action) return
    this.release(source)
    if (![...this.sources.values()].includes(action)) this.pressed.add(action)
    this.sources.set(source, action)
  }

  release(source: string) {
    const action = this.sources.get(source)
    if (!action) return
    this.sources.delete(source)
    if (![...this.sources.values()].includes(action)) this.released.add(action)
  }

  sample(): InputFrame {
    const frame = {
      held: new Set(this.sources.values()),
      pressed: new Set(this.pressed),
      released: new Set(this.released),
    }
    this.pressed.clear()
    this.released.clear()
    return frame
  }

  /** Pause/blur must discard pending edges as well as held inputs. */
  clear() {
    this.sources.clear()
    this.pressed.clear()
    this.released.clear()
  }
}

function isEditor(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest('input, textarea, select, [contenteditable="true"]')
}

export function bindKeyboard(
  root: HTMLElement,
  input: InputState,
  bindings: Bindings = defaultBindings,
  onFocusLost: () => void = () => {},
): () => void {
  const doc = root.ownerDocument
  const win = doc.defaultView
  const keys = new Set<string>()
  const clear = () => {
    input.clear()
    keys.clear()
    onFocusLost()
  }
  const down = (event: KeyboardEvent) => {
    const action = bindings[event.code]
    if (!action || isEditor(event.target) || event.ctrlKey || event.metaKey || event.altKey) return
    event.preventDefault()
    keys.add(event.code)
    input.press(`key:${event.code}`, action)
  }
  const up = (event: KeyboardEvent) => {
    if (!keys.delete(event.code)) return
    input.release(`key:${event.code}`)
  }
  const focusout = (event: FocusEvent) => {
    if (!(event.relatedTarget instanceof Node) || !root.contains(event.relatedTarget)) clear()
  }
  const visibility = () => { if (doc.hidden) clear() }
  root.addEventListener('keydown', down)
  root.addEventListener('focusout', focusout)
  win?.addEventListener('keyup', up)
  win?.addEventListener('blur', clear)
  doc.addEventListener('visibilitychange', visibility)
  return () => {
    root.removeEventListener('keydown', down)
    root.removeEventListener('focusout', focusout)
    win?.removeEventListener('keyup', up)
    win?.removeEventListener('blur', clear)
    doc.removeEventListener('visibilitychange', visibility)
    input.clear()
    keys.clear()
  }
}

export function bindTouchButton(button: HTMLButtonElement, action: Action, input: InputState): () => void {
  const pointers = new Set<number>()
  const release = (event: PointerEvent) => {
    if (!pointers.delete(event.pointerId)) return
    input.release(`pointer:${event.pointerId}`)
  }
  const down = (event: PointerEvent) => {
    if (event.button !== 0 || button.disabled) return
    event.preventDefault()
    try { button.setPointerCapture(event.pointerId) } catch { return }
    pointers.add(event.pointerId)
    input.press(`pointer:${event.pointerId}`, action)
  }
  button.addEventListener('pointerdown', down)
  button.addEventListener('pointerup', release)
  button.addEventListener('pointercancel', release)
  button.addEventListener('lostpointercapture', release)
  return () => {
    button.removeEventListener('pointerdown', down)
    button.removeEventListener('pointerup', release)
    button.removeEventListener('pointercancel', release)
    button.removeEventListener('lostpointercapture', release)
    for (const id of pointers) {
      input.release(`pointer:${id}`)
      if (button.hasPointerCapture(id)) button.releasePointerCapture(id)
    }
    pointers.clear()
  }
}
