import type { RequestClient } from '@segment/actions-core'
import { FERNDESK_URL } from './constants'
import type { FerndeskCall } from './types'

export function send(request: RequestClient, calls: FerndeskCall[]) {
  return request(FERNDESK_URL, { method: 'post', json: calls.length === 1 ? calls[0] : calls })
}

export function isoTime(value: string | number): string {
  const at = new Date(value)
  return Number.isNaN(at.getTime()) ? String(value) : at.toISOString()
}
