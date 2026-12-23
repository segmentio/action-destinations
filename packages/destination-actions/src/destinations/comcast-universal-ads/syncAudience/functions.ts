import { IntegrationError, MultiStatusResponse, PayloadValidationError } from '@segment/actions-core'
import type { JSONLikeObject, RequestClient } from '@segment/actions-core'
import { AD_ACCOUNT_PAGE_SIZE } from '../constants'
import { endpoint, engageAudienceTag } from '../functions'
import type { Page } from '../types'
import { EMAIL_PATTERN, MAX_AUDIENCE_NAME_LENGTH, SEGMENT_TYPE_EMAIL } from './constants'
import type { Settings } from '../generated-types'
import type { Payload } from './generated-types'
import type {
  Audience,
  CreateAudienceRequest,
  ListAudiencesQuery,
  Membership,
  UpdateAudienceUsersRequest
} from './types'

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
  memberships: Array<boolean | undefined>,
  isBatch: boolean
): Promise<MultiStatusResponse | undefined> {
  const multiStatus = new MultiStatusResponse()
  const { adAccountId } = settings
  const { segment_audience_id: engageAudienceId, segment_audience_key: audienceKey } = payloads[0]

  // Insertion order stays first-seen. The stored membership is the last event for that email.
  const latest = new Map<string, boolean>()
  const rows: Membership[] = []

  payloads.forEach(({ email: rawEmail }, index) => {
    const result = validate(rawEmail)
    if ('error' in result) {
      if (!isBatch) throw new PayloadValidationError(result.error)
      multiStatus.setErrorResponseAtIndex(index, {
        status: 400,
        errortype: 'PAYLOAD_VALIDATION_FAILED',
        errormessage: result.error
      })
      return
    }
    const { email } = result

    const membership = memberships[index] === true
    rows.push({ index, email, add: membership })
    latest.set(email, membership)
  })

  const emailsToAdd = [...latest].filter(([, add]) => add).map(([email]) => email)
  const emailsToRemove = [...latest].filter(([, add]) => !add).map(([email]) => email)

  if (emailsToAdd.length > 0 || emailsToRemove.length > 0) {
    const audience = await findAudience(request, adAccountId, engageAudienceId)

    // Create requires at least one user. An empty audience is never created.
    // Removals before the audience exists are already done: there is nobody to remove.
    if (audience) {
      const { id } = audience
      if (emailsToAdd.length > 0) await updateAudienceMembership(request, id, emailsToAdd, true)
      if (emailsToRemove.length > 0) await updateAudienceMembership(request, id, emailsToRemove, false)
    } else if (emailsToAdd.length > 0) {
      await createAndPopulateAudience(request, adAccountId, engageAudienceId, audienceKey, emailsToAdd)
    }
  }

  for (const { index, email, add } of rows) {
    const sent: UpdateAudienceUsersRequest = { users: [email], remove: !add }
    multiStatus.setSuccessResponseAtIndex(index, {
      status: 200,
      sent: sent as unknown as JSONLikeObject,
      body: { success: true }
    })
  }

  return isBatch ? multiStatus : undefined
}

export function normalizeEmail(raw: string | undefined): string | undefined {
  if (typeof raw !== 'string') return undefined
  const email = raw.trim().toLowerCase()
  return EMAIL_PATTERN.test(email) ? email : undefined
}

export function validate(rawEmail: string): { email: string } | { error: string } {
  const email = normalizeEmail(rawEmail)
  return email
    ? { email }
    : {
        error:
          'Email is missing or not a valid email address. Universal Ads needs a plain-text email to match the user.'
      }
}

/**
 * Finds the audience created for an Engage audience. The list filter is a substring match,
 * so only an exact description and a non-DELETED status are accepted. Pages until that row,
 * a short page, or offset >= count.
 */
export async function findAudience(
  request: RequestClient,
  adAccountId: string,
  engageAudienceId: string
): Promise<Audience | undefined> {
  const tag = engageAudienceTag(engageAudienceId)
  let offset = 0
  let hasMore = true
  while (hasMore) {
    const query: ListAudiencesQuery = {
      adaccount_id: adAccountId,
      description: tag,
      segment_type: SEGMENT_TYPE_EMAIL,
      limit: AD_ACCOUNT_PAGE_SIZE,
      offset
    }
    const response = await request<Page<Audience>>(endpoint('audience'), {
      method: 'GET',
      searchParams: query
    })
    const { data: page } = response
    const rows = page?.data ?? []
    const match = rows.find(({ description, status }) => description === tag && status !== 'DELETED')
    if (match) return match

    offset += rows.length
    const count = page?.count
    hasMore = rows.length >= AD_ACCOUNT_PAGE_SIZE && typeof count === 'number' && offset < count
  }
  return undefined
}

/** Creates an email audience. Universal Ads requires 1 to 1000 users on create. */
export async function createAndPopulateAudience(
  request: RequestClient,
  adAccountId: string,
  engageAudienceId: string,
  audienceName: string,
  emailsToAdd: string[]
): Promise<Audience> {
  const name = audienceName.trim().slice(0, MAX_AUDIENCE_NAME_LENGTH)
  if (!name) {
    throw new PayloadValidationError(
      'The Engage audience key is empty after trimming, so Universal Ads cannot name the audience.'
    )
  }

  const body: CreateAudienceRequest = {
    adaccount_id: adAccountId,
    name,
    segment_type: SEGMENT_TYPE_EMAIL,
    description: engageAudienceTag(engageAudienceId),
    users: emailsToAdd
  }

  const response = await request<Audience>(endpoint('audience'), {
    method: 'POST',
    json: body
  })
  const { data: created } = response
  if (!created?.id) {
    throw new IntegrationError('Universal Ads did not return an ID for the new audience.', 'MISSING_AUDIENCE_ID', 502)
  }
  return created
}

/** Adds or removes users. The route returns 204 with an empty body. */
export async function updateAudienceMembership(
  request: RequestClient,
  audienceId: string,
  users: string[],
  membership: boolean
): Promise<void> {
  const body: UpdateAudienceUsersRequest = { users, remove: !membership }
  await request<void>(endpoint(`audience/${encodeURIComponent(audienceId)}/users`), {
    method: 'PUT',
    json: body
  })
}
