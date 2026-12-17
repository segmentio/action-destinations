import { MultiStatusResponse, PayloadValidationError } from '@segment/actions-core'
import type { RequestClient } from '@segment/actions-core'
import { UniversalAdsClient } from './api'
import { MAX_USERS_PER_REQUEST } from './constants'
import type { Settings } from './generated-types'
import type { Payload } from './syncAudience/generated-types'

// Universal Ads validate_email, without the server's control-character strip. A 64-hex hash fails this and is not sent.
const EMAIL_PATTERN = /^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$/

export function normalizeEmail(raw: string | undefined): string | undefined {
  if (typeof raw !== 'string') return undefined
  const email = raw.trim().toLowerCase()
  return EMAIL_PATTERN.test(email) ? email : undefined
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

type Membership = { index: number; email: string; add: boolean }

/**
 * Syncs one Engage audience to Universal Ads. Segment batches by audience id, so every payload
 * belongs to the same audience. Invalid rows are a 207 entry in batch mode and a thrown
 * PayloadValidationError for a single event. API errors are not caught: adds and removes are
 * idempotent, and a retry finds the audience by its description tag.
 */
export async function syncAudience(
  request: RequestClient,
  settings: Settings,
  payloads: Payload[],
  isBatch: boolean
): Promise<MultiStatusResponse | undefined> {
  const multiStatus = new MultiStatusResponse()
  const engageAudienceId = payloads[0].segment_audience_id
  const audienceKey = payloads[0].segment_audience_key

  // Insertion order stays first-seen. The stored membership is the last event for that email.
  const latest = new Map<string, Membership>()
  const rows: Membership[] = []

  payloads.forEach((payload, index) => {
    const email = normalizeEmail(payload.email)
    if (!email) {
      const message = 'The profile has no valid email address.'
      if (!isBatch) throw new PayloadValidationError(message)
      multiStatus.setErrorResponseAtIndex(index, {
        status: 400,
        errortype: 'PAYLOAD_VALIDATION_FAILED',
        errormessage: message
      })
      return
    }

    const membership = payload.traits_or_props?.[payload.segment_audience_key]
    if (typeof membership !== 'boolean') {
      const message = `The event has no true/false value for audience key "${payload.segment_audience_key}".`
      if (!isBatch) throw new PayloadValidationError(message)
      multiStatus.setErrorResponseAtIndex(index, {
        status: 400,
        errortype: 'PAYLOAD_VALIDATION_FAILED',
        errormessage: message
      })
      return
    }

    const row = { index, email, add: membership }
    rows.push(row)
    latest.set(email, row)
  })

  const adds: string[] = []
  const removes: string[] = []
  for (const row of latest.values()) {
    if (row.add) adds.push(row.email)
    else removes.push(row.email)
  }

  if (adds.length > 0 || removes.length > 0) {
    const client = new UniversalAdsClient(request)
    let audience = await client.findAudience(settings.adAccountId, engageAudienceId)
    let pendingAdds = adds

    // Create requires at least one user. An empty audience is never created.
    // Removals before the audience exists are already done: there is nobody to remove.
    if (!audience && adds.length > 0) {
      audience = await client.createAudience(
        settings.adAccountId,
        engageAudienceId,
        audienceKey,
        adds.slice(0, MAX_USERS_PER_REQUEST)
      )
      pendingAdds = adds.slice(MAX_USERS_PER_REQUEST)
    }

    if (audience) {
      for (const users of chunk(pendingAdds, MAX_USERS_PER_REQUEST)) {
        await client.updateUsers(audience.id, users, false)
      }
      for (const users of chunk(removes, MAX_USERS_PER_REQUEST)) {
        await client.updateUsers(audience.id, users, true)
      }
    }
  }

  for (const row of rows) {
    multiStatus.setSuccessResponseAtIndex(row.index, {
      status: 200,
      sent: { audience: audienceKey, action: row.add ? 'add' : 'remove' },
      body: 'synced'
    })
  }

  return isBatch ? multiStatus : undefined
}
