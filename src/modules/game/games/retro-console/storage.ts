import { ENGINE, cores, type Rom, type Snapshot, type Save, type SaveRow } from './model'

let opening: Promise<IDBDatabase> | undefined
function open(): Promise<IDBDatabase> {
  if (opening) return opening
  opening = new Promise((resolve, reject) => {
    const request = indexedDB.open('yumo.retro-console', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('roms', { keyPath: 'id' })
      request.result.createObjectStore('saves', { keyPath: 'id' })
    }
    request.onsuccess = () => { request.result.onversionchange = () => { request.result.close(); opening = undefined }; resolve(request.result) }
    request.onerror = () => { opening = undefined; reject(request.error) }
    request.onblocked = () => { opening = undefined; reject(new Error('请关闭其他游戏厅标签页后重试。')) }
  })
  return opening
}
async function read<T>(store: string, key?: string): Promise<T> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store)
    const request = key ? tx.objectStore(store).get(key) : tx.objectStore(store).getAll()
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
export const listRoms = () => read<Rom[]>('roms')
export const getRom = (id: string) => read<Rom | undefined>('roms', id)
export const getSave = (id: string) => read<SaveRow | undefined>('saves', id)
export async function putRom(rom: Rom) {
  const db = await open()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('roms', 'readwrite')
    tx.objectStore('roms').put(rom)
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error || new Error('游戏保存失败，浏览器存储可能已满。'))
  })
}
export async function deleteRom(id: string) {
  const db = await open()
  return new Promise<void>((resolve, reject) => {
    // Removing a local cartridge deliberately preserves its progress.
    const tx = db.transaction('roms', 'readwrite')
    tx.objectStore('roms').delete(id)
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
  })
}
export async function writeSave(rom: Rom, snapshot: Snapshot, revision: number, backup = false): Promise<Save> {
  const db = await open()
  const next: Save = { ...snapshot, id: rom.id, engine: ENGINE, core: cores[rom.system], revision: revision + 1, updatedAt: Date.now() }
  return new Promise((resolve, reject) => {
    const tx = db.transaction('saves', 'readwrite')
    const store = tx.objectStore('saves')
    let conflict = false
    const request = store.get(rom.id)
    request.onsuccess = () => {
      const row = request.result as SaveRow | undefined
      if ((row?.current.revision || 0) !== revision) { conflict = true; tx.abort(); return }
      store.put({ id: rom.id, current: next, previous: backup ? row?.current : row?.previous } satisfies SaveRow)
    }
    tx.oncomplete = () => resolve(next)
    tx.onabort = () => reject(new Error(conflict ? '另一个标签页已保存更新的进度。请先导出当前进度，再重新打开游戏；未覆盖其他标签页的数据。' : '进度写入失败，请立即导出备份，并检查浏览器存储空间。'))
  })
}
