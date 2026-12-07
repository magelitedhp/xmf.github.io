export class PlayerBridge {
  private requests = new Map<string, { resolve: (value: any) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>()
  readonly token = crypto.randomUUID()
  constructor(private frame: () => HTMLIFrameElement | null, private event: (data: any) => void) { window.addEventListener('message', this.receive) }
  private receive = (event: MessageEvent) => {
    const data = event.data
    if (event.origin !== location.origin || event.source !== this.frame()?.contentWindow || data?.channel !== 'yumo-retro' || data.token !== this.token) return
    if (data.id) {
      const request = this.requests.get(data.id)
      if (!request) return
      clearTimeout(request.timer); this.requests.delete(data.id)
      data.error ? request.reject(new Error(data.error)) : request.resolve(data.result)
    } else this.event(data)
  }
  send(command: string, payload?: unknown, id?: string) { this.frame()?.contentWindow?.postMessage({ channel: 'yumo-retro', token: this.token, command, payload, id }, location.origin) }
  request<T = void>(command: string, payload?: unknown, timeout = 15000): Promise<T> {
    const id = crypto.randomUUID()
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.requests.delete(id); reject(new Error('操作超时，请导出已保存的进度后重试。')) }, timeout)
      this.requests.set(id, { resolve, reject, timer })
      this.send(command, payload, id)
    })
  }
  close() {
    window.removeEventListener('message', this.receive)
    for (const request of this.requests.values()) { clearTimeout(request.timer); request.reject(new Error('游戏已关闭。')) }
    this.requests.clear()
  }
}
