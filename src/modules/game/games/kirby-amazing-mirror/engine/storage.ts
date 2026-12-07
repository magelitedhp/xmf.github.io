const prefix = 'yumo:kirby-amazing-mirror:v1:'
const maxFileLength = 2 * 1024 * 1024

export interface StoragePort {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export interface SaveCodec<T> {
  /** Must validate all room, event and ability IDs against the frozen content. */
  parse(value: unknown): T
}

export interface SaveRecord<T> {
  schemaVersion: 1
  gameId: 'kirby-amazing-mirror'
  baselineId: string
  revision: number
  savedAt: string
  payload: T
}

export type ExclusiveLock = <T>(name: string, work: () => T | Promise<T>) => Promise<T>

export class SaveError extends Error {
  constructor(readonly code: 'invalid' | 'conflict' | 'unavailable', message: string) {
    super(message)
    this.name = 'SaveError'
  }
}

function invalid(): never { throw new SaveError('invalid', '存档格式、版本或校验不匹配，原存档未更改。') }

/** Detects accidental damage only; this is not a security signature. */
function checksum(text: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193)
  return (hash >>> 0).toString(16).padStart(8, '0')
}

/** One primary key is the commit point; imports preserve the previous primary. */
export class SaveStore<T> {
  constructor(
    private storage: StoragePort,
    private lock: ExclusiveLock,
    private codec: SaveCodec<T>,
    readonly baselineId: string,
    private now: () => Date = () => new Date(),
  ) {
    if (!baselineId || baselineId.length > 160) throw new Error('Reference baseline is required')
  }

  private key(slot: string) {
    if (!/^[a-zA-Z0-9_-]{1,40}$/.test(slot)) throw new SaveError('invalid', '存档槽标识无效。')
    return `${prefix}slot:${slot}`
  }

  private readRaw(key: string): string | null {
    try { return this.storage.getItem(key) } catch {
      throw new SaveError('unavailable', '无法读取浏览器存档；请检查存储权限。')
    }
  }

  private writeRaw(key: string, value: string) {
    try { this.storage.setItem(key, value) } catch {
      throw new SaveError('unavailable', '保存失败，可能是存储空间或权限不足。')
    }
  }

  private pack(record: SaveRecord<T>): string {
    const body = JSON.stringify(record)
    const encoded = JSON.stringify({ body, checksum: checksum(body) })
    if (encoded.length > maxFileLength) invalid()
    return encoded
  }

  decode(text: string): SaveRecord<T> {
    if (text.length > maxFileLength) invalid()
    try {
      const envelope = JSON.parse(text)
      if (!envelope || typeof envelope.body !== 'string' || checksum(envelope.body) !== envelope.checksum) invalid()
      const record = JSON.parse(envelope.body)
      if (!record || record.schemaVersion !== 1 || record.gameId !== 'kirby-amazing-mirror'
        || record.baselineId !== this.baselineId || !Number.isSafeInteger(record.revision)
        || record.revision < 1 || typeof record.savedAt !== 'string'
        || !Number.isFinite(Date.parse(record.savedAt))) invalid()
      return {
        schemaVersion: 1, gameId: 'kirby-amazing-mirror', baselineId: this.baselineId,
        revision: record.revision, savedAt: record.savedAt, payload: this.codec.parse(record.payload),
      }
    } catch (error) {
      if (error instanceof SaveError) throw error
      return invalid()
    }
  }

  load(slot: string): SaveRecord<T> | null {
    const raw = this.readRaw(this.key(slot))
    return raw === null ? null : this.decode(raw)
  }

  loadBackup(slot: string): SaveRecord<T> | null {
    const raw = this.readRaw(`${this.key(slot)}:backup`)
    return raw === null ? null : this.decode(raw)
  }

  export(slot: string): string {
    const raw = this.readRaw(this.key(slot))
    if (raw === null) throw new SaveError('invalid', '此存档槽为空。')
    this.decode(raw)
    return raw
  }

  save(slot: string, payload: T, expectedRevision: number): Promise<SaveRecord<T>> {
    // Snapshot and validate now so the caller cannot mutate data while awaiting a lock.
    const validated = this.codec.parse(JSON.parse(JSON.stringify(payload)))
    const payloadText = JSON.stringify(validated)
    if (payloadText.length > maxFileLength) invalid()
    return this.commit(slot, payloadText, expectedRevision)
  }

  import(slot: string, text: string, expectedRevision: number): Promise<SaveRecord<T>> {
    const imported = this.decode(text)
    // Destination revision belongs to this slot, not to the exporting browser.
    return this.commit(slot, JSON.stringify(imported.payload), expectedRevision)
  }

  private commit(slot: string, payloadText: string, expectedRevision: number): Promise<SaveRecord<T>> {
    const key = this.key(slot)
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0
      || expectedRevision >= Number.MAX_SAFE_INTEGER) invalid()
    return this.lock(key, () => {
      const oldRaw = this.readRaw(key)
      const old = oldRaw === null ? null : this.decode(oldRaw)
      if ((old?.revision ?? 0) !== expectedRevision) {
        throw new SaveError('conflict', '存档已被另一页面更新；请重新读取，避免覆盖新进度。')
      }
      const record: SaveRecord<T> = {
        schemaVersion: 1, gameId: 'kirby-amazing-mirror', baselineId: this.baselineId,
        revision: expectedRevision + 1, savedAt: this.now().toISOString(),
        payload: this.codec.parse(JSON.parse(payloadText)),
      }
      const packed = this.pack(record)
      if (oldRaw !== null) this.writeRaw(`${key}:backup`, oldRaw)
      this.writeRaw(key, packed)
      return record
    })
  }
}

/** Refuse unsafe persistent writes if cross-tab locking is unavailable. */
export const browserSaveLock: ExclusiveLock = async (name, work) => {
  if (typeof navigator === 'undefined' || !navigator.locks) {
    throw new SaveError('unavailable', '当前环境不支持安全存档锁，请使用 HTTPS 或本机预览。')
  }
  return navigator.locks.request(name, { mode: 'exclusive' }, work)
}
