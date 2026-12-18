import type { SessionStorage } from './types'
import { sessionExpirationTimeMs, sessionIdPrefix, storageLastEventAtKey, storageSessionIdKey } from '../constants'

function readStorage(storage: SessionStorage, key: string): string | null {
  try {
    const value = storage.get(key)
    return typeof value === 'string' && value ? value : null
  } catch {
    return null
  }
}

function writeStorage(storage: SessionStorage, key: string, value: string): void {
  try {
    storage.set(key, value)
  } catch {
    return
  }
}

function generateSessionId(): string {
  try {
    return `${sessionIdPrefix}-${crypto.randomUUID()}`
  } catch {
    return `${sessionIdPrefix}-${Math.random().toString(36).substring(2)}`
  }
}

function shouldRenewSession(lastEventAt: string | null, now: Date): boolean {
  if (!lastEventAt) {
    return true
  }
  const lastEventTime = new Date(lastEventAt).getTime()
  return Number.isNaN(lastEventTime) || now.getTime() - lastEventTime > sessionExpirationTimeMs
}

export function resolveSessionId(storage: SessionStorage, now: Date): string {
  const storedId = readStorage(storage, storageSessionIdKey)
  const lastEventAt = readStorage(storage, storageLastEventAtKey)

  let sessionId = storedId
  if (!sessionId || shouldRenewSession(lastEventAt, now)) {
    sessionId = generateSessionId()
    writeStorage(storage, storageSessionIdKey, sessionId)
  }
  writeStorage(storage, storageLastEventAtKey, now.toISOString())

  return sessionId
}
