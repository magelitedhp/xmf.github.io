/** Mouse buttons are independent; pointerdown only reports the first held button. */
export class CombatInput {
  buttons = 0
  get fire() { return (this.buttons & 1) !== 0 }
  get aim() { return (this.buttons & 2) !== 0 }
  update(buttons: number) {
    const before = this.buttons
    this.buttons = buttons & 3
    return { firePressed: !(before & 1) && this.fire, aimPressed: !(before & 2) && this.aim }
  }
  clear() { this.buttons = 0 }
}
