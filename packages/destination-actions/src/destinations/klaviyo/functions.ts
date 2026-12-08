import {
  APIError,
  RequestClient,
  DynamicFieldResponse,
  IntegrationError,
  RetryableError,
  PayloadValidationError,
  JSONLikeObject,
  HTTPError,
  MultiStatusResponse,
  ErrorCodes,
  StatsContext,
  Features
} from '@segment/actions-core'
import {
  API_URL,
  REVISION_DATE,
  CANARY_REVISION_DATE,
  KLAVIYO_CANARY_API_VERSION_FLAG,
  KLAVIYO_API_REVISION_METRIC,
  MAX_EXTERNAL_ID_LENGTH,
  GET_PROFILES_MAX_FILTER_VALUES,
  GET_PROFILES_PAGE_SIZE,
  GET_PROFILES_MAX_PAGES_PER_CHUNK,
  GET_PROFILES_CONCURRENCY,
  REMOVE_PROFILES_MAX_PER_REQUEST,
  KLAVIYO_PAGINATE_GET_PROFILES_FLAG
} from './config'
import { Settings } from './generated-types'
import {
  KlaviyoAPIError,
  ListIdResponse,
  ProfileData,
  listData,
  ImportJobPayload,
  Profile,
  GetProfileResponse,
  SubscribeProfile,
  SubscribeEventData,
  UnsubscribeProfile,
  UnsubscribeEventData,
  AdditionalAttributes,
  KlaviyoProfile,
  KlaviyoAPIErrorResponse,
  validateProfilePayloadResult
} from './types'
import { Payload } from './upsertProfile/generated-types'
import { Payload as RemoveProfilePayload } from './removeProfile/generated-types'
import { PhoneNumberUtil, PhoneNumberFormat } from 'google-libphonenumber'
import { Payload as TrackEventPayload } from './trackEvent/generated-types'
import dayjs from '../../lib/dayjs'
import { Payload as AddProfileToListPayload } from './addProfileToList/generated-types'
import { eventBulkCreateRegex } from './properties'
import { ActionDestinationErrorResponseType } from '@segment/actions-core/destination-kittypes'

const phoneUtil = PhoneNumberUtil.getInstance()

const EXTERNAL_ID_LENGTH_ERROR: ActionDestinationErrorResponseType = {
  status: 400,
  errortype: 'PAYLOAD_VALIDATION_FAILED',
  errormessage: `Length of external_id must be no more than ${MAX_EXTERNAL_ID_LENGTH} characters.`
}

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/

const INVALID_EMAIL_ERROR: ActionDestinationErrorResponseType = {
  status: 400,
  errortype: 'PAYLOAD_VALIDATION_FAILED',
  errormessage: 'Email must be a valid email address.'
}

export function validateEmail(email: string | undefined): boolean {
  if (!email) return true
  return EMAIL_REGEX.test(email)
}

export function validateExternalId(externalId: string | undefined): void {
  if (externalId && externalId.length > MAX_EXTERNAL_ID_LENGTH) {
    throw new PayloadValidationError(EXTERNAL_ID_LENGTH_ERROR.errormessage)
  }
}

export async function getListIdDynamicData(request: RequestClient): Promise<DynamicFieldResponse> {
  try {
    const result: ListIdResponse = await request(`${API_URL}/lists/`, {
      method: 'get'
    })
    const choices = JSON.parse(result.content).data.map((list: { id: string; attributes: { name: string } }) => {
      return { value: list.id, label: list.attributes.name }
    })
    return {
      choices
    }
  } catch (err) {
    return {
      choices: [],
      nextPage: '',
      error: {
        message: (err as APIError).message ?? 'Unknown error',
        code: (err as APIError).status + '' ?? 'Unknown error'
      }
    }
  }
}

export async function addProfileToList(request: RequestClient, id: string, list_id: string | undefined) {
  const listData: listData = {
    data: [
      {
        type: 'profile',
        id: id
      }
    ]
  }
  const list = await request(`${API_URL}/lists/${list_id}/relationships/profiles/`, {
    method: 'POST',
    json: listData
  })
  return list
}

export async function removeProfileFromList(request: RequestClient, ids: string[], list_id: string) {
  const listData: listData = {
    data: ids.map((id) => ({ type: 'profile', id }))
  }

  const response = await request(`${API_URL}/lists/${list_id}/relationships/profiles/`, {
    method: 'DELETE',
    json: listData
  })

  return response
}

export async function createProfile(
  request: RequestClient,
  email: string | undefined,
  external_id: string | undefined,
  phone_number: string | undefined,
  additionalAttributes: AdditionalAttributes
) {
  validateExternalId(external_id)
  try {
    const profileData: ProfileData = {
      data: {
        type: 'profile',
        attributes: {
          email,
          external_id,
          phone_number,
          ...additionalAttributes
        }
      }
    }

    const profile = await request(`${API_URL}/profiles/`, {
      method: 'POST',
      json: profileData
    })
    const rs = await profile.json()
    return rs.data.id
  } catch (error) {
    const { response } = error as KlaviyoAPIError
    if (response?.status == 409) {
      const rs = await response.json()
      return rs.errors[0].meta.duplicate_profile_id
    }
  }
}

export function getRevisionDate(features?: Features): string {
  return features?.[KLAVIYO_CANARY_API_VERSION_FLAG] ? CANARY_REVISION_DATE : REVISION_DATE
}

export function trackRevisionUsage(revision: string, statsContext?: StatsContext): void {
  statsContext?.statsClient?.incr(KLAVIYO_API_REVISION_METRIC, 1, [...(statsContext.tags ?? []), `version:${revision}`])
}

export function buildHeaders(authKey: string, features?: Features) {
  return {
    Authorization: `Klaviyo-API-Key ${authKey}`,
    Accept: 'application/json',
    revision: getRevisionDate(features),
    'Content-Type': 'application/json'
  }
}

export const createImportJobPayload = (profiles: Payload[], listId?: string): { data: ImportJobPayload } => ({
  data: {
    type: 'profile-bulk-import-job',
    attributes: {
      profiles: {
        data: profiles.map(
          ({ list_id, enable_batching, batch_size, override_list_id, country_code, batch_keys, ...attributes }) => ({
            type: 'profile',
            attributes
          })
        )
      }
    },
    ...(listId
      ? {
          relationships: {
            lists: {
              data: [{ type: 'list', id: listId }]
            }
          }
        }
      : {})
  }
})

export const constructBulkProfileImportPayload = (
  profiles: KlaviyoProfile[],
  listId?: string
): { data: ImportJobPayload } => ({
  data: {
    type: 'profile-bulk-import-job',
    attributes: {
      profiles: {
        data: profiles
      }
    },
    ...(listId ? { relationships: { lists: { data: [{ type: 'list', id: listId }] } } } : {})
  }
})
export const sendImportJobRequest = async (request: RequestClient, importJobPayload: { data: ImportJobPayload }) => {
  return await request(`${API_URL}/profile-bulk-import-jobs/`, {
    method: 'POST',
    json: importJobPayload
  })
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size))
  }
  return chunks
}

type ProfileIdentifierField = 'external_id' | 'email' | 'phone_number'

/**
 * Fetches the profile IDs matching one chunk of identifier values (at most GET_PROFILES_MAX_FILTER_VALUES),
 * following `links.next` in case a value matches more than one profile. Throws a RetryableError when the
 * page cap is reached, so a partial set of profile IDs is never used for removal.
 */
async function getProfileIdsForChunk(
  request: RequestClient,
  field: ProfileIdentifierField,
  values: string[],
  statsContext?: StatsContext
): Promise<string[]> {
  const profileIds: string[] = []
  const filter = `${field},["${values.join('","')}"]`
  let url: string | undefined = `${API_URL}/profiles/?filter=any(${filter})&page[size]=${GET_PROFILES_PAGE_SIZE}`

  for (let page = 0; url; page++) {
    if (page >= GET_PROFILES_MAX_PAGES_PER_CHUNK) {
      statsContext?.statsClient?.incr('actions-klaviyo.get_profiles.page_cap_hit', 1, statsContext.tags)
      // Returning the partial list would mark every event as delivered while some profiles stay on the list.
      // Nothing has been removed yet, so fail the batch and let it be retried (in smaller batches).
      throw new RetryableError(
        `Klaviyo returned more than ${GET_PROFILES_MAX_PAGES_PER_CHUNK * GET_PROFILES_PAGE_SIZE} profiles for ` +
          `${values.length} ${field} values; not removing a partial set of profiles`
      )
    }

    const response = await request(url, { method: 'GET' })
    const res: GetProfileResponse = await response.json()

    const pageProfileIds = res.data.map((profile: Profile) => profile.id)
    profileIds.push(...pageProfileIds)

    url = res.links?.next || undefined
  }

  return profileIds
}

export async function getProfiles(
  request: RequestClient,
  emails: string[] | undefined,
  external_ids: string[] | undefined,
  phoneNumbers: string[] | undefined,
  options?: { paginate?: boolean; statsContext?: StatsContext }
): Promise<string[]> {
  if (options?.paginate) {
    // Klaviyo returns 20 profiles per page by default and rejects any() filters with more than 100 values,
    // so look up each identifier type in chunks of 100 values, 100 profiles per page.
    const profileIdentifiers = [
      { field: 'external_id', values: external_ids },
      { field: 'email', values: emails },
      { field: 'phone_number', values: phoneNumbers }
    ] as const

    const lookups: { field: ProfileIdentifierField; chunk: string[] }[] = []

    for (const { field, values } of profileIdentifiers) {
      const uniqueValues = Array.from(new Set(values ?? []))
      const chunks = chunkArray(uniqueValues, GET_PROFILES_MAX_FILTER_VALUES)

      for (const chunk of chunks) {
        lookups.push({ field, chunk })
      }
    }

    // Run the chunk lookups a few at a time to stay inside the delivery deadline without flooding Klaviyo.
    // Pages within one chunk are still followed one after another.
    const allProfileIds: string[] = []
    const lookupWaves = chunkArray(lookups, GET_PROFILES_CONCURRENCY)

    for (const lookupWave of lookupWaves) {
      const results = await Promise.all(
        lookupWave.map(({ field, chunk }) => getProfileIdsForChunk(request, field, chunk, options.statsContext))
      )
      for (const chunkProfileIds of results) {
        allProfileIds.push(...chunkProfileIds)
      }
    }

    return Array.from(new Set(allProfileIds))
  }

  const profileIds: string[] = []

  if (external_ids?.length) {
    const filterId = `external_id,["${external_ids.join('","')}"]`
    const response = await request(`${API_URL}/profiles/?filter=any(${filterId})`, {
      method: 'GET'
    })
    const res: GetProfileResponse = await response.json()
    profileIds.push(...res.data.map((profile: Profile) => profile.id))
  }

  if (emails?.length) {
    const filterEmail = `email,["${emails.join('","')}"]`
    const response = await request(`${API_URL}/profiles/?filter=any(${filterEmail})`, {
      method: 'GET'
    })
    const res: GetProfileResponse = await response.json()
    profileIds.push(...res.data.map((profile: Profile) => profile.id))
  }

  if (phoneNumbers?.length) {
    const filterPhone = `phone_number,["${phoneNumbers.join('","')}"]`
    const response = await request(`${API_URL}/profiles/?filter=any(${filterPhone})`, {
      method: 'GET'
    })
    const res: GetProfileResponse = await response.json()
    profileIds.push(...res.data.map((profile: Profile) => profile.id))
  }

  return Array.from(new Set(profileIds))
}

export function formatSubscribeProfile(
  email: string | undefined,
  phone_number: string | undefined,
  consented_at: string | number | undefined,
  historical_import: boolean | undefined = false
) {
  const profileToSubscribe: SubscribeProfile = {
    type: 'profile',
    attributes: {
      subscriptions: {}
    }
  }

  if (email) {
    profileToSubscribe.attributes.email = email
    profileToSubscribe.attributes.subscriptions.email = {
      marketing: {
        consent: 'SUBSCRIBED'
      }
    }
    if (historical_import && consented_at) {
      profileToSubscribe.attributes.subscriptions.email.marketing.consented_at = consented_at
    }
  }
  if (phone_number) {
    profileToSubscribe.attributes.phone_number = phone_number
    profileToSubscribe.attributes.subscriptions.sms = {
      marketing: {
        consent: 'SUBSCRIBED'
      }
    }
    if (historical_import && consented_at) {
      profileToSubscribe.attributes.subscriptions.sms.marketing.consented_at = consented_at
    }
  }

  return profileToSubscribe
}

export function formatSubscribeRequestBody(
  profiles: SubscribeProfile | SubscribeProfile[],
  list_id: string | undefined,
  custom_source: string | undefined,
  historical_import: boolean | undefined = false
) {
  if (!Array.isArray(profiles)) {
    profiles = [profiles]
  }

  // format request body per klaviyo api spec
  const subData: SubscribeEventData = {
    data: {
      type: 'profile-subscription-bulk-create-job',
      attributes: {
        historical_import: historical_import ?? false,
        profiles: {
          data: profiles
        }
      }
    }
  }

  subData.data.attributes.custom_source = custom_source || '-59'

  if (list_id) {
    subData.data.relationships = {
      list: {
        data: {
          type: 'list',
          id: list_id
        }
      }
    }
  }

  return subData
}

export function formatUnsubscribeRequestBody(
  profiles: UnsubscribeProfile | UnsubscribeProfile[],
  list_id: string | undefined
) {
  if (!Array.isArray(profiles)) {
    profiles = [profiles]
  }

  // format request body per klaviyo api spec
  const unsubData: UnsubscribeEventData = {
    data: {
      type: 'profile-subscription-bulk-delete-job',
      attributes: {
        profiles: {
          data: profiles
        }
      }
    }
  }

  if (list_id) {
    unsubData.data.relationships = {
      list: {
        data: {
          type: 'list',
          id: list_id
        }
      }
    }
  }

  return unsubData
}

export function formatUnsubscribeProfile(email: string | undefined, phone_number: string | undefined) {
  const profileToUnSubscribe: UnsubscribeProfile = {
    type: 'profile',
    attributes: {
      subscriptions: {}
    }
  }

  if (email) {
    profileToUnSubscribe.attributes.email = email
    profileToUnSubscribe.attributes.subscriptions.email = {
      marketing: {
        consent: 'UNSUBSCRIBED'
      }
    }
  }

  if (phone_number) {
    profileToUnSubscribe.attributes.phone_number = phone_number
    profileToUnSubscribe.attributes.subscriptions.sms = {
      marketing: {
        consent: 'UNSUBSCRIBED'
      },
      transactional: {
        consent: 'UNSUBSCRIBED'
      }
    }
  }
  return profileToUnSubscribe
}

export async function getList(request: RequestClient, settings: Settings, listId: string, features?: Features) {
  const apiKey = settings.api_key
  const response = await request(`${API_URL}/lists/${listId}`, {
    method: 'GET',
    headers: buildHeaders(apiKey, features),
    throwHttpErrors: false
  })

  if (!response.ok) {
    const errorResponse = await response.json()
    const klaviyoErrorDetail = errorResponse.errors[0].detail
    throw new APIError(klaviyoErrorDetail, response.status)
  }

  const r = await response.json()
  const externalId = r.data.id

  if (externalId !== listId) {
    throw new IntegrationError(
      "Unable to verify ownership over audience. Segment Audience ID doesn't match The Klaviyo List Id.",
      'INVALID_REQUEST_DATA',
      400
    )
  }

  return {
    successMessage: `Using existing list '${r.data.attributes.name}' (id: ${listId})`,
    savedData: {
      id: listId,
      name: r.data.attributes.name
    }
  }
}

export async function createList(request: RequestClient, settings: Settings, listName: string, features?: Features) {
  const apiKey = settings.api_key
  if (!listName) {
    throw new PayloadValidationError('Missing audience name value')
  }

  if (!apiKey) {
    throw new PayloadValidationError('Missing Api Key value')
  }

  const response = await request(`${API_URL}/lists`, {
    method: 'POST',
    headers: buildHeaders(apiKey, features),
    json: {
      data: { type: 'list', attributes: { name: listName } }
    },
    throwHttpErrors: false
  })

  if (!response.ok) {
    const errorResponse = await response.json()
    const klaviyoErrorDetail = errorResponse.errors[0].detail
    throw new APIError(klaviyoErrorDetail, response.status)
  }

  const r = await response.json()

  return {
    successMessage: `List '${r.data.attributes.name}' (id: ${r.data.id}) created successfully!`,
    savedData: {
      id: r.data.id,
      name: r.data.attributes.name
    }
  }
}

export function validateAndConvertPhoneNumber(phone?: string, countryCode?: string): string | undefined | null {
  if (!phone) return

  const e164Regex = /^\+[1-9]\d{1,14}$/

  // Check if the phone number is already in E.164 format
  if (e164Regex.test(phone)) {
    return phone
  }

  // If phone number is not in E.164 format, attempt to convert it using the country code
  if (countryCode) {
    try {
      const parsedPhone = phoneUtil.parse(phone, countryCode)
      const isValid = phoneUtil.isValidNumberForRegion(parsedPhone, countryCode)

      if (!isValid) {
        return null
      }

      return phoneUtil.format(parsedPhone, PhoneNumberFormat.E164)
    } catch (error) {
      return null
    }
  }

  return null
}

export function processPhoneNumber(initialPhoneNumber?: string, country_code?: string): string | undefined {
  if (!initialPhoneNumber) {
    return
  }

  const phone_number = validateAndConvertPhoneNumber(initialPhoneNumber, country_code)
  if (!phone_number) {
    throw new PayloadValidationError(
      `${initialPhoneNumber} is not a valid phone number and cannot be converted to E.164 format.`
    )
  }

  return phone_number
}
/**
 * Updates the multi-status response with error information from Klaviyo for a batch of payloads.
 *
 * This function is designed to handle errors returned by a bulk operation in Klaviyo.
 * It marks the entire batch as failed since granular retries are not supported in bulk operations.
 *
 * @param {JSONLikeObject[]} payloads - An array of payloads that were sent in the bulk operation.
 * @param {any} err - The error object received from the Klaviyo API response.
 * @param {MultiStatusResponse} multiStatusResponse - The object responsible for storing the status of each payload.
 * @param {number[]} validPayloadIndicesBitmap - An array of indices indicating which payloads were valid.
 *
 */
export async function updateMultiStatusWithKlaviyoErrors(
  payloads: JSONLikeObject[],
  err: any,
  multiStatusResponse: MultiStatusResponse,
  validPayloadIndicesBitmap: number[]
) {
  const errorResponse = await err?.response?.json()
  payloads.forEach((payload, index) => {
    multiStatusResponse.setErrorResponseAtIndex(validPayloadIndicesBitmap[index], {
      status: err?.response?.status || 400,
      // errortype will be inferred from status
      errormessage: err?.response?.statusText,
      sent: payload,
      body: JSON.stringify(errorResponse)
    })
  })
}

export async function removeBulkProfilesFromList(
  request: RequestClient,
  payloads: RemoveProfilePayload[],
  features?: Features,
  statsContext?: StatsContext
) {
  const paginate = Boolean(features?.[KLAVIYO_PAGINATE_GET_PROFILES_FLAG])
  const multiStatusResponse = new MultiStatusResponse()

  const { filteredPayloads, validPayloadIndicesBitmap } = validateAndPrepareRemoveBulkProfilePayloads(
    payloads,
    multiStatusResponse
  )
  // if there are no payloads with valid phone number/email/external_id, return multiStatusResponse
  if (!filteredPayloads.length) {
    return multiStatusResponse
  }

  const emails = extractField(filteredPayloads, 'email')
  const externalIds = extractField(filteredPayloads, 'external_id')
  const phoneNumbers = extractField(filteredPayloads, 'phone_number')

  if (statsContext) {
    const { tags, statsClient } = statsContext
    const set = new Set()
    filteredPayloads.forEach((x) => set.add(x.list_id))
    statsClient?.histogram('actions-klaviyo.remove_profile_from_list.unique_list_id', set.size, tags)
  }

  const listId = filteredPayloads[0]?.list_id as string

  try {
    const profileIds = await getProfiles(request, emails, externalIds, phoneNumbers, {
      paginate,
      statsContext
    })
    let response = null
    if (profileIds.length) {
      if (paginate) {
        // Klaviyo accepts at most 1000 profiles per remove request
        const idChunks = chunkArray(profileIds, REMOVE_PROFILES_MAX_PER_REQUEST)
        for (const idChunk of idChunks) {
          response = await removeProfileFromList(request, idChunk, listId)
        }
      } else {
        response = await removeProfileFromList(request, profileIds, listId)
      }
    }
    updateMultiStatusWithSuccessData(filteredPayloads, validPayloadIndicesBitmap, multiStatusResponse, response)
  } catch (error) {
    if (error instanceof HTTPError) {
      await updateMultiStatusWithKlaviyoErrors(
        payloads as object as JSONLikeObject[],
        error,
        multiStatusResponse,
        validPayloadIndicesBitmap
      )
    } else {
      throw error // Bubble up the error
    }
  }
  return multiStatusResponse
}

function extractField(payloads: JSONLikeObject[], field: string): string[] {
  return payloads.map((profile) => profile[field]).filter(Boolean) as string[]
}

function validateAndPrepareRemoveBulkProfilePayloads(
  payloads: RemoveProfilePayload[],
  multiStatusResponse: MultiStatusResponse
) {
  const filteredPayloads: JSONLikeObject[] = []
  const validPayloadIndicesBitmap: number[] = []

  payloads.forEach((payload, originalBatchIndex) => {
    const { validPayload, error } = validateAndConstructRemoveProfilePayloads(payload)
    if (error) {
      multiStatusResponse.setErrorResponseAtIndex(originalBatchIndex, error)
    } else {
      filteredPayloads.push(validPayload as JSONLikeObject)
      validPayloadIndicesBitmap.push(originalBatchIndex)
    }
  })
  return { filteredPayloads, validPayloadIndicesBitmap }
}
function validateAndConstructRemoveProfilePayloads(payload: RemoveProfilePayload): {
  validPayload?: JSONLikeObject
  error?: ActionDestinationErrorResponseType
} {
  const { phone_number, email, external_id } = payload
  const response: { validPayload?: JSONLikeObject; error?: ActionDestinationErrorResponseType } = {}
  if (!email && !phone_number && !external_id) {
    response.error = {
      status: 400,
      errortype: 'PAYLOAD_VALIDATION_FAILED',
      errormessage: 'One of External ID, Phone Number or Email is required.'
    }
    return response
  }

  if (external_id && external_id.length > MAX_EXTERNAL_ID_LENGTH) {
    response.error = EXTERNAL_ID_LENGTH_ERROR
    return response
  }

  if (phone_number) {
    const validPhoneNumber = validateAndConvertPhoneNumber(phone_number, payload.country_code as string)
    if (!validPhoneNumber) {
      response.error = {
        status: 400,
        errortype: 'PAYLOAD_VALIDATION_FAILED',
        errormessage: 'Phone number could not be converted to E.164 format.'
      }
      return response
    }
    payload.phone_number = validPhoneNumber
  }
  return { validPayload: payload as object as JSONLikeObject }
}

function validateAndConstructProfilePayload(payload: AddProfileToListPayload): {
  validPayload?: JSONLikeObject
  error?: ActionDestinationErrorResponseType
} {
  const { phone_number, email, external_id } = payload
  const response: { validPayload?: JSONLikeObject; error?: ActionDestinationErrorResponseType } = {}
  if (!email && !phone_number && !external_id) {
    response.error = {
      status: 400,
      errortype: 'PAYLOAD_VALIDATION_FAILED',
      errormessage: 'One of External ID, Phone Number or Email is required.'
    }
    return response
  }

  if (!validateEmail(email)) {
    response.error = INVALID_EMAIL_ERROR
    return response
  }

  if (external_id && external_id.length > MAX_EXTERNAL_ID_LENGTH) {
    response.error = EXTERNAL_ID_LENGTH_ERROR
    return response
  }

  if (phone_number) {
    const validPhoneNumber = validateAndConvertPhoneNumber(phone_number, payload.country_code as string)
    if (!validPhoneNumber) {
      response.error = {
        status: 400,
        errortype: 'PAYLOAD_VALIDATION_FAILED',
        errormessage: 'Phone number could not be converted to E.164 format.'
      }
      return response
    }
    payload.phone_number = validPhoneNumber
    delete payload.country_code
  }

  const { list_id, enable_batching, batch_size, country_code, batch_keys, ...attributes } = payload

  response.validPayload = { type: 'profile', attributes: attributes as JSONLikeObject }
  return response
}

function validateAndPrepareBatchedProfileImportPayloads(
  payloads: AddProfileToListPayload[],
  multiStatusResponse: MultiStatusResponse
) {
  const filteredPayloads: JSONLikeObject[] = []
  const validPayloadIndicesBitmap: number[] = []

  payloads.forEach((payload, originalBatchIndex) => {
    const { validPayload, error } = validateAndConstructProfilePayload(payload)
    if (error) {
      multiStatusResponse.setErrorResponseAtIndex(originalBatchIndex, error)
    } else {
      filteredPayloads.push(validPayload as JSONLikeObject)
      validPayloadIndicesBitmap.push(originalBatchIndex)
    }
  })

  return { filteredPayloads, validPayloadIndicesBitmap }
}

export async function sendBatchedProfileImportJobRequest(
  request: RequestClient,
  payloads: AddProfileToListPayload[],
  statsContext?: StatsContext
) {
  const multiStatusResponse = new MultiStatusResponse()
  const { filteredPayloads, validPayloadIndicesBitmap } = validateAndPrepareBatchedProfileImportPayloads(
    payloads,
    multiStatusResponse
  )

  if (!filteredPayloads.length) {
    return multiStatusResponse
  }

  if (statsContext) {
    const { tags, statsClient } = statsContext
    const set = new Set()
    filteredPayloads.forEach((x) => set.add(x.list_id))
    statsClient?.histogram('actions-klaviyo.add_profile_to_list.unique_list_id', set.size, tags)
  }
  const importJobPayload = constructBulkProfileImportPayload(
    filteredPayloads as unknown as KlaviyoProfile[],
    payloads[0]?.list_id
  )
  try {
    const response = await sendImportJobRequest(request, importJobPayload)
    updateMultiStatusWithSuccessData(filteredPayloads, validPayloadIndicesBitmap, multiStatusResponse, response)
  } catch (error) {
    if (error instanceof HTTPError) {
      await updateMultiStatusWithKlaviyoErrors(
        payloads as object as JSONLikeObject[],
        error,
        multiStatusResponse,
        validPayloadIndicesBitmap
      )
    } else {
      throw error // Bubble up the error
    }
  }
  return multiStatusResponse
}

export async function sendBatchedTrackEvent(request: RequestClient, payloads: TrackEventPayload[]) {
  const multiStatusResponse = new MultiStatusResponse()
  const { filteredPayloads, validPayloadIndicesBitmap } = validateAndPreparePayloads(payloads, multiStatusResponse)
  // if there are no payloads with valid phone number/email/external_id, return multiStatusResponse
  if (!filteredPayloads.length) {
    return multiStatusResponse
  }
  const payloadToSend = {
    data: {
      type: 'event-bulk-create-job',
      attributes: {
        'events-bulk-create': {
          data: filteredPayloads
        }
      }
    }
  }

  try {
    const response = await request(`${API_URL}/event-bulk-create-jobs/`, {
      method: 'POST',
      json: payloadToSend
    })
    updateMultiStatusWithSuccessData(filteredPayloads, validPayloadIndicesBitmap, multiStatusResponse, response)
  } catch (err) {
    if (err instanceof HTTPError) {
      const errorResponse = await err?.response?.json()
      handleKlaviyoAPIErrorResponse(
        payloads as object as JSONLikeObject[],
        errorResponse,
        multiStatusResponse,
        validPayloadIndicesBitmap,
        eventBulkCreateRegex
      )
    } else {
      // Bubble up the error and let Actions Framework handle it
      throw err
    }
  }
  return multiStatusResponse
}

function validateAndPreparePayloads(payloads: TrackEventPayload[], multiStatusResponse: MultiStatusResponse) {
  const filteredPayloads: JSONLikeObject[] = []
  const validPayloadIndicesBitmap: number[] = []

  payloads.forEach((payload, originalBatchIndex) => {
    const { email, phone_number, external_id, anonymous_id, country_code } = payload.profile
    if (!email && !phone_number && !external_id && !anonymous_id) {
      multiStatusResponse.setErrorResponseAtIndex(originalBatchIndex, {
        status: 400,
        errortype: 'PAYLOAD_VALIDATION_FAILED',
        errormessage: 'One of External ID, Anonymous ID, Phone Number or Email is required.'
      })
      return
    }

    if (external_id && external_id.length > MAX_EXTERNAL_ID_LENGTH) {
      multiStatusResponse.setErrorResponseAtIndex(originalBatchIndex, EXTERNAL_ID_LENGTH_ERROR)
      return
    }

    if (phone_number) {
      const validPhoneNumber = validateAndConvertPhoneNumber(phone_number, country_code as string)
      if (!validPhoneNumber) {
        multiStatusResponse.setErrorResponseAtIndex(originalBatchIndex, {
          status: 400,
          errortype: 'PAYLOAD_VALIDATION_FAILED',
          errormessage: 'Phone number could not be converted to E.164 format.'
        })
        return
      }

      payload.profile.phone_number = validPhoneNumber
      delete payload?.profile?.country_code
    }

    const profileToAdd = constructBulkCreateEventPayload(payload)
    filteredPayloads.push(profileToAdd as JSONLikeObject)
    validPayloadIndicesBitmap.push(originalBatchIndex)
  })

  return { filteredPayloads, validPayloadIndicesBitmap }
}

function constructBulkCreateEventPayload(payload: TrackEventPayload) {
  return {
    type: 'event-bulk-create',
    attributes: {
      profile: {
        data: {
          type: 'profile',
          attributes: payload.profile
        }
      },
      events: {
        data: [
          {
            type: 'event',
            attributes: {
              metric: {
                data: {
                  type: 'metric',
                  attributes: {
                    name: payload.metric_name
                  }
                }
              },
              properties: { ...payload.properties },
              time: payload?.time ? dayjs(payload.time).toISOString() : undefined,
              value: payload.value,
              unique_id: payload.unique_id
            }
          }
        ]
      }
    }
  }
}

/**
 * Handles the error response from the Klaviyo API and updates the status of each payload accordingly.
 * This function processes the `errors` array from the Klaviyo API response, identifies which payloads
 * failed based on their error pointers, and sets an appropriate error response for each payload. If some
 * events in a batch are invalid, it marks the rest as "retryable" if they are part of the same batch.
 *
 * @param {JSONLikeObject[]} payloads - An array of payloads that were sent to the Klaviyo API.
 * @param {KlaviyoAPIErrorResponse} response - The error response from the Klaviyo API.
 * @param {MultiStatusResponse} multiStatusResponse - An object used to store and track the status of each payload.
 * @param {number[]} validPayloadIndicesBitmap - A bitmap of indices representing valid payloads in the `payloads` array.
 * @param {RegExp} regex - A regular expression used to parse the error pointers to find the index of the corresponding payload.
 */

function handleKlaviyoAPIErrorResponse(
  payloads: JSONLikeObject[],
  response: KlaviyoAPIErrorResponse,
  multiStatusResponse: MultiStatusResponse,
  validPayloadIndicesBitmap: number[],
  regex: RegExp
) {
  if (response?.errors && Array.isArray(response.errors)) {
    const invalidIndexSet = new Set<number>()
    response.errors.forEach((error: KlaviyoAPIError) => {
      const indexInOriginalPayload = getIndexFromErrorPointer(error.source.pointer, validPayloadIndicesBitmap, regex)
      if (indexInOriginalPayload !== -1 && !multiStatusResponse.isErrorResponseAtIndex(indexInOriginalPayload)) {
        multiStatusResponse.setErrorResponseAtIndex(indexInOriginalPayload, {
          status: error.status,
          // errortype will be inferred from the error.response.status
          errormessage: error.detail,
          sent: payloads[indexInOriginalPayload],
          body: JSON.stringify(error)
        } as ActionDestinationErrorResponseType)
        invalidIndexSet.add(indexInOriginalPayload)
      }
    })

    for (const index of validPayloadIndicesBitmap) {
      if (!invalidIndexSet.has(index)) {
        multiStatusResponse.setErrorResponseAtIndex(index, {
          errormessage:
            "This event wasn't delivered because of few bad events in the same batch to Klaviyo. This will be retried",
          errortype: 'RETRYABLE_BATCH_FAILURE' as keyof typeof ErrorCodes,
          status: 429,
          sent: payloads[index],
          body: 'Retry'
        })
      }
    }
  }
}

function getIndexFromErrorPointer(pointer: string, validPayloadIndicesBitmap: number[], regex: RegExp) {
  const match = regex.exec(pointer)
  if (match && match[1]) {
    const index = parseInt(match[1], 10)
    return validPayloadIndicesBitmap[index] !== undefined ? validPayloadIndicesBitmap[index] : -1
  }
  return -1
}
/**
 * Updates the multi-status response with success data for each payload.
 * @param {JSONLikeObject[]} filteredPayloads The list of filtered payloads to process.
 * @param {number[]} validPayloadIndicesBitmap A bitmap of valid payload indices.
 * @param {MultiStatusResponse} multiStatusResponse The multi-status response object to update.
 * @param {any} response The response from the import job request containing the data.
 */
export function updateMultiStatusWithSuccessData(
  filteredPayloads: JSONLikeObject[],
  validPayloadIndicesBitmap: number[],
  multiStatusResponse: MultiStatusResponse,
  response: any
) {
  filteredPayloads.forEach((payload, index) => {
    multiStatusResponse.setSuccessResponseAtIndex(validPayloadIndicesBitmap[index], {
      status: 200,
      sent: payload,
      body: JSON.stringify(response?.data) || 'success'
    })
  })
}

/**
 * Validates the given profile payload for required fields and formats.
 *
 * Ensures that at least one of `email`, `phone_number`, or `external_id` is present.
 * If `phone_number` is provided, it validates and converts it to E.164 format using the `country_code`.
 * Returns an object containing the validated payload or an error response if validation fails.
 *
 * @param payload - The profile payload to validate.
 * @returns An object containing the validated payload or an error response if validation fails.
 */
export function validateProfilePayload(payload: Payload): validateProfilePayloadResult {
  const response: validateProfilePayloadResult = {}

  if (!payload.email && !payload.phone_number && !payload.external_id) {
    response.error = {
      status: 400,
      errortype: 'PAYLOAD_VALIDATION_FAILED',
      errormessage: 'One of External ID, Phone Number or Email is required.'
    }
    return response
  }

  if (payload.external_id && payload.external_id.length > MAX_EXTERNAL_ID_LENGTH) {
    response.error = EXTERNAL_ID_LENGTH_ERROR
    return response
  }

  if (payload.phone_number) {
    const validPhoneNumber = validateAndConvertPhoneNumber(payload.phone_number, payload.country_code as string)
    if (!validPhoneNumber) {
      response.error = {
        status: 400,
        errortype: 'PAYLOAD_VALIDATION_FAILED',
        errormessage: 'Phone number could not be converted to E.164 format.'
      }
      return response
    }
    payload.phone_number = validPhoneNumber
    delete payload.country_code
  }

  response.payload = payload
  return response
}
