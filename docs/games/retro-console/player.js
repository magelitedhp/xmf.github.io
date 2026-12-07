/* EmulatorJS 4.2.3 adapter. Parent owns input, progress and UI. See README.md. */
(() => {
  const token = location.hash.slice(1)
  const origin = location.origin
  let emulator, romUrl, loaded = false, initializing = false
  const post = data => parent.postMessage({ channel: 'yumo-retro', token, ...data }, origin)
  const fail = error => post({ event: 'error', error: error?.message || String(error) })
  const inputIndexes = [0, 2, 3, 4, 5, 6, 7, 8, 10, 11]
  function release() { if (loaded) inputIndexes.forEach(i => emulator.gameManager.simulateInput(0, i, 0)) }

  // Disable upstream duplicate keyboard/gamepad input and development update checks.
  window.GamepadHandler.prototype.loop = function () {}
  window.EmulatorJS.prototype.keyChange = function () {}
  window.EmulatorJS.prototype.checkForUpdates = function () {}
  // Exactly one persistence owner: parent IndexedDB. No hidden per-core save database.
  window.EJS_GameManager.prototype.mountFileSystems = async function () {
    this.mkdir('/data'); this.mkdir('/data/saves')
    this.FS.mount(this.FS.filesystems.MEMFS, {}, '/data/saves')
  }
  const originalConfig = window.EJS_GameManager.prototype.getRetroArchCfg
  window.EJS_GameManager.prototype.getRetroArchCfg = function () {
    return originalConfig.call(this).replace('video_top_portrait_viewport = true', 'video_top_portrait_viewport = false')
  }
  const originalError = window.EmulatorJS.prototype.startGameError
  window.EmulatorJS.prototype.startGameError = function (message) {
    originalError.call(this, message)
    fail(new Error(message))
  }
  function capture() {
    if (!loaded) throw new Error('游戏尚未准备好。')
    const wasPaused = emulator.paused
    emulator.pause()
    try {
      const gm = emulator.gameManager
      const sram = gm.getSaveFile()
      return { state: gm.getState(), sram: sram ? new Uint8Array(sram) : null }
    } finally { if (!wasPaused) emulator.play() }
  }
  async function restore(snapshot) {
    const gm = emulator.gameManager
    if (!(snapshot?.state instanceof Uint8Array) || !snapshot.state.length || snapshot.state.length > 8 * 1024 * 1024) throw new Error('无效的即时进度。')
    const signature = [82, 65, 83, 84, 65, 84, 69, 1]
    if (!signature.every((b, i) => snapshot.state[i] === b)) throw new Error('进度状态格式不兼容。')
    // The mGBA serialized size changes after cartridge save-memory detection.
    // Validate the container rather than comparing with the boot-time size.
    const view = new DataView(snapshot.state.buffer, snapshot.state.byteOffset, snapshot.state.byteLength)
    let offset = 8, memory = false, end = false
    while (offset + 8 <= snapshot.state.length) {
      const name = new TextDecoder().decode(snapshot.state.subarray(offset, offset + 4))
      const size = view.getUint32(offset + 4, true)
      offset += 8
      if (name === 'END ') { end = size === 0 && offset === snapshot.state.length; break }
      if (name === 'MEM ') memory = size > 0
      offset += Math.ceil(size / 8) * 8
    }
    if (!memory || !end) throw new Error('进度状态内容不完整。')
    release(); emulator.pause()
    if (snapshot.sram) {
      gm.FS.writeFile(gm.getSaveFilePath(), snapshot.sram)
      gm.loadSaveFiles()
    }
    gm.clearEJSResetTimer()
    const filename = '/yumo-' + crypto.randomUUID() + '.state'
    gm.FS.writeFile(filename, snapshot.state)
    try {
      // 4.2.3 load_state returns its second argument, not success. RetroArch queues
      // the file read; keep it alive until its stream closes and the callback runs.
      await new Promise((resolve, reject) => {
        const originalClose = gm.FS.close
        const timeout = setTimeout(() => { gm.FS.close = originalClose; emulator.pause(); reject(new Error('进度恢复超时。')) }, 5000)
        gm.FS.close = function (stream) {
          const path = stream.path
          const result = originalClose.call(this, stream)
          if (path === filename) queueMicrotask(() => {
            gm.FS.close = originalClose; clearTimeout(timeout); emulator.pause(); release(); resolve()
          })
          return result
        }
        gm.functions.loadState(filename, 0)
        emulator.play()
      })
    } finally { gm.FS.unlink(filename) }
  }
  async function load(data) {
    if (initializing) throw new Error('请等待游戏完成加载。')
    initializing = true
    if (!['gba', 'nes'].includes(data.system) || !(data.rom instanceof Uint8Array) || data.rom.length > 32 * 1024 * 1024 || !/^[a-f0-9]{64}$/.test(data.hash)) throw new Error('无效的游戏数据。')
    romUrl = URL.createObjectURL(new Blob([data.rom]))
    const lang = await (await fetch('vendor/emulatorjs-4.2.3/data/localization/zh-CN.json')).json()
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('模拟器加载超时，请重试并检查本地核心文件。')), 60000)
      emulator = window.EJS_emulator = new window.EmulatorJS('#game', {
        system: data.system === 'gba' ? 'mgba' : 'fceumm',
        gameUrl: romUrl, gameName: data.hash, dataPath: 'vendor/emulatorjs-4.2.3/data/',
        language: 'zh-CN', langJson: lang, startOnLoad: true, threads: false,
        disableDatabases: true, disableLocalStorage: true, noAutoFocus: true,
        defaultControllers: { 0: {}, 1: {}, 2: {}, 3: {} },
        defaultOptions: { 'virtual-gamepad': 'disabled', 'shader': 'disabled', 'ejs_threads': 'disabled' },
        buttonOpts: { fullscreen: false, gamepad: false, settings: false, saveState: false, loadState: false, netplay: false, cheat: false, contextMenu: false },
        volume: data.muted ? 0 : 0.6, shaders: {}, backgroundColor: '#111827',
      })
      emulator.on('start', () => {
        setTimeout(async () => {
          try {
            loaded = true
            if (!emulator.gameManager.supportsStates()) throw new Error('此核心不支持即时进度。')
            if (data.sram) {
              const gm = emulator.gameManager
              gm.FS.writeFile(gm.getSaveFilePath(), data.sram)
              gm.loadSaveFiles(); gm.restart()
            }
            if (data.snapshot) await restore(data.snapshot)
            emulator.pause()
            clearTimeout(timeout)
            URL.revokeObjectURL(romUrl)
            resolve({ ready: true })
          } catch (error) { clearTimeout(timeout); emulator.pause(); reject(error) }
        }, 20)
      })
    })
  }
  addEventListener('message', async event => {
    const data = event.data
    if (event.origin !== origin || event.source !== parent || data?.channel !== 'yumo-retro' || data.token !== token) return
    try {
      let result
      if (data.command === 'load') result = await load(data.payload)
      else {
        if (!loaded) throw new Error('游戏尚未准备好。')
        switch (data.command) {
          case 'capture': result = capture(); break
          case 'restore': {
            const backup = capture()
            const wasPaused = emulator.paused
            emulator.pause()
            try { await restore(data.payload) } catch (error) { await restore(backup); throw error }
            finally { if (!wasPaused) emulator.play() }
            break
          }
          case 'pause': release(); emulator.pause(); break
          case 'resume': emulator.play(); break
          case 'mute': emulator.setVolume(data.payload ? 0 : 0.6); break
          case 'release': release(); break
          case 'input':
            if (!emulator.paused && inputIndexes.includes(data.payload.index)) emulator.gameManager.simulateInput(0, data.payload.index, data.payload.down ? 1 : 0)
            break
          default: throw new Error('未知操作。')
        }
      }
      if (data.id) post({ id: data.id, result })
    } catch (error) {
      if (data.id) post({ id: data.id, error: error?.message || String(error) })
      else fail(error)
    }
  })
  for (const type of ['keydown', 'keyup']) addEventListener(type, event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (event.code !== 'Escape' && event.code !== 'Tab' && event.code !== 'F5' && event.code !== 'F12') event.preventDefault()
    event.stopImmediatePropagation()
    post({ event: 'key', code: event.code, down: type === 'keydown', repeat: event.repeat })
  }, true)
  // Do not accept upstream raw-state drag/drop (it bypasses ROM/version validation).
  addEventListener('drop', event => { event.preventDefault(); event.stopImmediatePropagation() }, true)
  addEventListener('blur', () => { release(); post({ event: 'release' }) })
  addEventListener('error', event => fail(event.error || event.message))
  addEventListener('unhandledrejection', event => fail(event.reason))
  post({ event: 'ready' })
})()
