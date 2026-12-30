import {
  RequestClient,
  MultiStatusResponse,
  JSONLikeObject,
  ModifiedResponse,
  IntegrationError,
  PayloadValidationError,
  ActionHookResponse,
  DynamicFieldResponse,
  DynamicFieldError,
  DynamicFieldItem,
  StatsContext,
  Features
} from '@segment/actions-core'
import { Payload as payload_dataExtension } from './dataExtension/generated-types'
import { Payload as payload_contactDataExtension } from './contactDataExtension/generated-types'
import { ErrorResponse, ErrorData } from './types'
import { OnMappingSaveInputs } from './dataExtensionV2/generated-types'
import { Settings } from './generated-types'
import { xml2js } from 'xml-js'
import {
  SALESFORCE_MARKETING_CLOUD_HUB_API_VERSION,
  SALESFORCE_MARKETING_CLOUD_AUTH_API_VERSION,
  SALESFORCE_MARKETING_CLOUD_DATA_API_VERSION,
  SFMC_SOAP_CATEGORY_BATCH_SIZE_FLAGON,
  SFMC_CATEGORY_SEARCH_FLAGON
} from './versioning-info'

// A Salesforce Marketing Cloud subdomain is a single DNS label (a tenant-specific
// string such as "mc563885gzs27c5t9-63k636ttgm"). It is interpolated directly into
// the host portion of every request URL, so we restrict it to the characters valid
// in a DNS label - letters, digits and hyphens. Allowing other characters (e.g. "/",
// "@", ":", ".") would let a malicious subdomain rewrite the request host and
// exfiltrate the OAuth client secret / access token to an attacker-controlled server.
//
// This is enforced only at settings-save time (testAuthentication), so an invalid
// value can never be stored - we deliberately do NOT re-validate on every event, to
// avoid breaking delivery for any pre-existing config. The pattern intentionally does
// not enforce full DNS-label structure (length, no leading/trailing hyphen); the goal
// is to block host/path injection, not to reject unusual-but-working subdomains.
// See SECOPS-25213.
const SUBDOMAIN_PATTERN = /^[a-zA-Z0-9-]+$/

export function validateSubdomain(subdomain: unknown): string {
  if (typeof subdomain !== 'string' || !SUBDOMAIN_PATTERN.test(subdomain)) {
    throw new PayloadValidationError(
      'Invalid Salesforce Marketing Cloud subdomain. The subdomain may only contain letters, numbers and hyphens, and must not include the ".rest.marketingcloudapis.com" part of your subdomain URL.'
    )
  }
  return subdomain
}

function generateRows(payloads: payload_dataExtension[] | payload_contactDataExtension[]): Record<string, any>[] {
  const rows: Record<string, any>[] = []
  payloads.forEach((payload: payload_dataExtension | payload_contactDataExtension) => {
    rows.push({
      keys: payload.keys,
      values: payload.values
    })
  })
  return rows
}

function generateFlattenedRows(
  payloads: payload_dataExtension[] | payload_contactDataExtension[]
): Record<string, any>[] {
  const rows: Record<string, any>[] = []
  payloads.forEach((payload: payload_dataExtension | payload_contactDataExtension) => {
    // Create a flattened object that combines keys and values
    const flattenedRow = {
      ...payload.keys,
      ...payload.values
    }
    rows.push(flattenedRow)
  })
  return rows
}

function isRetryableError(errData: ErrorData, status: number): boolean {
  return (
    status === 400 &&
    errData?.errorcode === 10006 &&
    errData?.message.includes('Unable to save rows for data extension ID') &&
    !errData?.additionalErrors
  )
}

type AsyncUpsertRowsV2ResultMessage = {
  resultType: string
  resultClass: string
  resultCode: string
  message: string
}

// requestId is not guaranteed here: SFMC can reply with a resultMessages-shaped body
// (no `message`) on a non-2xx status while still omitting requestId, e.g. AsyncRequestStatusNotFound.
export type AsyncUpsertRowsV2SuccessResponse = {
  requestId?: string
  resultMessages: AsyncUpsertRowsV2ResultMessage[]
}

// Batch-level failures (401, 403, 500, etc) return this shape instead - a top-level
// `message` and no (or empty) resultMessages.
export type AsyncUpsertRowsV2ErrorResponse = {
  requestId?: string
  message: string
  resultMessages?: AsyncUpsertRowsV2ResultMessage[]
}

export type AsyncUpsertRowsV2Response = AsyncUpsertRowsV2SuccessResponse | AsyncUpsertRowsV2ErrorResponse

export function isAsyncUpsertRowsV2ErrorResponse(
  data: AsyncUpsertRowsV2Response
): data is AsyncUpsertRowsV2ErrorResponse {
  return typeof (data as AsyncUpsertRowsV2ErrorResponse)?.message === 'string'
}

export async function asyncUpsertRowsV2(
  request: RequestClient,
  subdomain: string,
  payloads: payload_dataExtension[] | payload_contactDataExtension[],
  dataExtensionId?: string,
  throwHttpErrors = true
) {
  if (!dataExtensionId) {
    throw new IntegrationError(
      `In order to send an event to a data extension Data Extension ID must be defined.`,
      'Misconfigured required field',
      400
    )
  }
  // Use flattened rows for async API
  const rows = generateFlattenedRows(payloads)
  const response = await request<AsyncUpsertRowsV2Response>(
    `https://${subdomain}.rest.marketingcloudapis.com/data/v1/async/dataextensions/${dataExtensionId}/rows`,
    {
      method: 'PUT',
      json: { items: rows },
      throwHttpErrors,
      // The submission ack is small today (requestId + a short resultMessages array), but skip
      // response cloning here too as insurance against the same clone-tee deadlock handled for
      // /status and /results in index.async.ts, in case SFMC ever returns per-row detail here.
      skipResponseCloning: true
    }
  )

  return response
}

export function upsertRows(
  request: RequestClient,
  subdomain: String,
  payloads: payload_dataExtension[] | payload_contactDataExtension[]
) {
  const { key, id } = payloads[0]
  if (!key && !id) {
    throw new IntegrationError(
      `In order to send an event to a data extension either Data Extension ID or Data Extension Key must be defined.`,
      'Misconfigured required field',
      400
    )
  }
  const rows = generateRows(payloads)
  if (key) {
    return request(
      `https://${subdomain}.rest.marketingcloudapis.com/hub/${SALESFORCE_MARKETING_CLOUD_HUB_API_VERSION}/dataevents/key:${key}/rowset`,
      {
        method: 'POST',
        json: rows
      }
    )
  } else {
    return request(
      `https://${subdomain}.rest.marketingcloudapis.com/hub/${SALESFORCE_MARKETING_CLOUD_HUB_API_VERSION}/dataevents/${id}/rowset`,
      {
        method: 'POST',
        json: rows
      }
    )
  }
}

export function upsertRowsV2(
  request: RequestClient,
  subdomain: String,
  payloads: payload_dataExtension[] | payload_contactDataExtension[],
  dataExtensionId: string
) {
  if (!dataExtensionId) {
    throw new IntegrationError(
      `In order to send an event to a data extension Data Extension ID must be defined.`,
      'Misconfigured required field',
      400
    )
  }

  const rows = generateRows(payloads)
  return request(
    `https://${subdomain}.rest.marketingcloudapis.com/hub/${SALESFORCE_MARKETING_CLOUD_HUB_API_VERSION}/dataevents/${dataExtensionId}/rowset`,
    {
      method: 'POST',
      json: rows
    }
  )
}

export async function executeUpsertWithMultiStatus(
  request: RequestClient,
  subdomain: String,
  payloads: payload_dataExtension[] | payload_contactDataExtension[],
  dataExtensionId?: string,
  statsContext?: StatsContext
): Promise<MultiStatusResponse> {
  const multiStatusResponse = new MultiStatusResponse()
  let response: ModifiedResponse | undefined
  const rows = generateRows(payloads)
  try {
    if (dataExtensionId) {
      response = await upsertRowsV2(request, subdomain, payloads, dataExtensionId)
    } else {
      response = await upsertRows(request, subdomain, payloads)
    }

    if (response) {
      const responseData = response.data as JSONLikeObject[]
      payloads.forEach((_, index) => {
        multiStatusResponse.setSuccessResponseAtIndex(index, {
          status: 200,
          sent: rows[index] as Object as JSONLikeObject,
          body: responseData[index] ? (responseData[index] as Object as JSONLikeObject) : {}
        })
      })
    }
  } catch (error) {
    if (error instanceof IntegrationError && error.code === 'Misconfigured required field') {
      payloads.forEach((_, index) => {
        multiStatusResponse.setErrorResponseAtIndex(index, {
          status: 400,
          errortype: 'PAYLOAD_VALIDATION_FAILED',
          errormessage: `In order to send an event to a data extension either Data Extension ID or Data Extension Key must be defined.`
        })
      })
      return multiStatusResponse
    }

    // If the errors is not a http resposne error, we treat it as a generic error
    if (!(error as ErrorResponse).response?.data) {
      if (statsContext) {
        const { tags, statsClient } = statsContext
        statsClient?.incr('sfmc_upsert_rows_error', 1, [...tags])
      }
      payloads.forEach((_, index) => {
        multiStatusResponse.setErrorResponseAtIndex(index, {
          status: 500,
          errormessage: error.message
        })
      })
      return multiStatusResponse
    }

    const err = error as ErrorResponse
    if (err?.response?.status === 401) {
      throw error
    }

    const errData = err?.response?.data
    const additionalError =
      err?.response?.data?.additionalErrors &&
      err.response.data.additionalErrors.length > 0 &&
      err.response.data.additionalErrors

    let status = 500 // default status is 500
    const isRetryable = isRetryableError(errData, err?.response?.status)
    statsContext?.statsClient?.incr('sfmc_upsert_rows_error', 1, [...statsContext.tags, `retryable:${isRetryable}`])
    if (!isRetryable && err?.response?.status) {
      status = err.response.status
    }
    payloads.forEach((_, index) => {
      multiStatusResponse.setErrorResponseAtIndex(index, {
        status: status,
        errormessage: additionalError ? additionalError[0].message : errData?.message || '',
        sent: rows[index] as Object as JSONLikeObject,
        /*
        Setting the error response body to the additionalError array as there is no way to determine which error corresponds to which event.
        We receive an array of errors, but some errors may not be repeated even if they occur in multiple events, while others may be.

        Additionally, there is no consistent order to the errors in the array. For example, errors like
        'At least one existing field is required in the values property' consistently appear at the top of the array.

        Furthermore, every event that is processed correctly before the first erroneous event is accepted.
        However, any events that occur after the first error, regardless of whether they are correct or not, are rejected.
        This means that all valid events following the first error will not be processed.

        For more information, please refer to:
        https://salesforce.stackexchange.com/questions/292770/import-contacts-sfmc-via-api-vs-ftp/292774#292774
        */
        body: additionalError ? (additionalError as Object as JSONLikeObject) : (errData as Object as JSONLikeObject)
      })
    })
  }
  return multiStatusResponse
}

interface DataExtensionCreationResponse {
  data: {
    id?: string
    name?: string
    key?: string
    message?: string
    errorcode?: number
  }
}

interface DataExtensionSelectionResponse {
  data: {
    id?: string
    name?: string
    key?: string
  }
}

interface DataExtensionSearchResponse {
  count: number
  items: {
    id: string
    name: string
    key: string
  }[]
}

interface DataExtensionFieldsResponse {
  id: string
  fields: {
    name: string
    type: string
    isPrimaryKey: boolean
  }[]
}

interface RefreshTokenResponse {
  access_token: string
  soap_instance_url: string
}

interface SoapResponseResult {
  ID: {
    _text: string
  }
  Name: {
    _text: string
  }
  ContentType: {
    _text: string
  }
}

const getAccessToken = async (
  request: RequestClient,
  settings: Settings
): Promise<{ accessToken: string; soapInstanceUrl: string }> => {
  const baseUrl = `https://${settings.subdomain}.auth.marketingcloudapis.com/${SALESFORCE_MARKETING_CLOUD_AUTH_API_VERSION}/token`
  const res = await request<RefreshTokenResponse>(`${baseUrl}`, {
    method: 'POST',
    body: new URLSearchParams({
      account_id: settings.account_id,
      client_id: settings.client_id,
      client_secret: settings.client_secret,
      grant_type: 'client_credentials'
    })
  })

  return { accessToken: res.data.access_token, soapInstanceUrl: res.data.soap_instance_url }
}

const dataExtensionRequest = async (
  request: RequestClient,
  hookInputs: OnMappingSaveInputs,
  auth: { subdomain: string; accessToken: string }
): Promise<{ id?: string; key?: string; error?: string }> => {
  if (!hookInputs) {
    return { id: '', key: '', error: 'No inputs provided' }
  }

  if (!hookInputs.columns) {
    return { id: '', key: '', error: 'No columns provided' }
  }

  const fields = hookInputs.columns.map((column, i) => {
    return {
      name: column.name,
      type: column.type,
      isNullable: column.isNullable,
      isPrimaryKey: column.isPrimaryKey,
      length: column.length,
      scale: column.scale,
      description: column.description || '',
      // these are required but we don't give the user an option
      ordinal: i,
      isTemplateField: false,
      isHidden: false,
      isReadOnly: false,
      isInheritable: false,
      isOverridable: false,
      mustOverride: false
    }
  })

  try {
    const response = await request<DataExtensionCreationResponse>(
      `https://${auth.subdomain}.rest.marketingcloudapis.com/data/${SALESFORCE_MARKETING_CLOUD_DATA_API_VERSION}/customobjects`,
      {
        method: 'POST',
        json: {
          name: hookInputs.name,
          description: hookInputs.description,
          categoryId: hookInputs.categoryId,
          isSendable: hookInputs.isSendable,
          sendableCustomObjectField: hookInputs.sendableCustomObjectField,
          sendableSubscriberField: hookInputs.sendableSubscriberField,
          fields
        },
        headers: {
          authorization: `Bearer ${auth.accessToken}`
        }
      }
    )

    if (response.status !== 201) {
      return { id: '', key: '', error: `Failed to create Data Extension` }
    }

    return {
      id: (response as DataExtensionCreationResponse).data.id,
      key: (response as DataExtensionCreationResponse).data.key
    }
  } catch (error) {
    return { id: '', key: '', error: getSfmcErrorDetails(error).message }
  }
}

// Errors without an HTTP response (timeouts, network failures) have no `response.data`.
function getSfmcErrorDetails(err: any): { code?: string; message: string } {
  const data = err?.response?.data
  const code = typeof data?.errorcode === 'number' ? data.errorcode.toString() : data?.errorcode
  const message = data?.message ?? err?.message ?? 'Request timed out or failed'
  return { code, message }
}

async function createDataExtension(
  request: RequestClient,
  subdomain: string,
  hookInputs: OnMappingSaveInputs,
  settings: Settings
): Promise<ActionHookResponse<{ id: string; name: string }>> {
  if (!hookInputs) {
    return {
      error: { message: 'No inputs provided', code: 'ERROR' }
    }
  }

  const { accessToken } = await getAccessToken(request, settings)

  const { id, key, error } = await dataExtensionRequest(request, hookInputs, { subdomain, accessToken })

  if (error || !id || !key) {
    return {
      error: { message: error || 'Unknown Error', code: 'ERROR' }
    }
  }

  return {
    successMessage: `Data Extension ${hookInputs.name} created successfully with External Key ${key}`,
    savedData: {
      id,
      name: hookInputs.name!
    }
  }
}

const selectDataExtensionRequest = async (
  request: RequestClient,
  hookInputs: OnMappingSaveInputs,
  auth: { subdomain: string; accessToken: string }
): Promise<{ id?: string; name?: string; error?: string }> => {
  if (!hookInputs) {
    return { id: '', name: '', error: 'No inputs provided' }
  }

  if (!hookInputs.dataExtensionId) {
    return { id: '', name: '', error: 'No Data Extension Id provided' }
  }

  try {
    const response = await request<DataExtensionSelectionResponse>(
      `https://${auth.subdomain}.rest.marketingcloudapis.com/data/${SALESFORCE_MARKETING_CLOUD_DATA_API_VERSION}/customobjects/${hookInputs.dataExtensionId}`,
      {
        method: 'GET',
        headers: {
          authorization: `Bearer ${auth.accessToken}`
        }
      }
    )

    if (response.status !== 200) {
      return { id: '', name: '', error: `Failed to select Data Extension` }
    }

    return {
      id: (response as DataExtensionSelectionResponse).data.id,
      name: (response as DataExtensionSelectionResponse).data.name
    }
  } catch (err) {
    const { code: errorCode, message: errorMessage } = getSfmcErrorDetails(err)

    if (errorCode === '20002') {
      return {
        id: hookInputs.dataExtensionId,
        name: 'Unknown (Insufficient Authentication Error)',
        error: `${errorMessage} To resolve this authentication issue refer to the required permissions under 'Getting Started' in the documentation at https://segment.com/docs/connections/destinations/catalog/actions-salesforce-marketing-cloud/`
      }
    }

    return { id: '', name: '', error: errorMessage }
  }
}

async function selectDataExtension(
  request: RequestClient,
  subdomain: string,
  hookInputs: OnMappingSaveInputs,
  settings: Settings
): Promise<ActionHookResponse<{ id: string; name: string }>> {
  if (!hookInputs) {
    return {
      error: { message: 'No inputs provided', code: 'ERROR' }
    }
  }

  const { accessToken } = await getAccessToken(request, settings)

  const { id, name, error } = await selectDataExtensionRequest(request, hookInputs, { subdomain, accessToken })
  if (error && id) {
    return {
      error: { message: error, code: 'Authentication Error' },
      savedData: { id, name: name! }
    }
  }

  if (error || !id) {
    return {
      error: { message: error || 'Unknown Error', code: 'ERROR' }
    }
  }

  return {
    successMessage: `Data Extension ${name} selected successfully with External ID ${id}`,
    savedData: {
      id,
      name: name!
    }
  }
}

export const selectOrCreateDataExtension = async (
  request: RequestClient,
  subdomain: string,
  hookInputs: OnMappingSaveInputs,
  settings: Settings
): Promise<ActionHookResponse<{ id: string; name: string }>> => {
  if (hookInputs.operation === 'create') {
    return await createDataExtension(request, subdomain, hookInputs, settings)
  } else if (hookInputs.operation === 'select') {
    return await selectDataExtension(request, subdomain, hookInputs, settings)
  }

  return {
    error: { message: 'Invalid operation', code: 'ERROR' }
  }
}

const getDataExtensionsRequest = async (
  request: RequestClient,
  searchQuery: string,
  auth: { subdomain: string; accessToken: string }
): Promise<{ results?: DynamicFieldItem[]; error?: DynamicFieldError }> => {
  try {
    const response = await request<DataExtensionSearchResponse>(
      `https://${auth.subdomain}.rest.marketingcloudapis.com/data/${SALESFORCE_MARKETING_CLOUD_DATA_API_VERSION}/customobjects`,
      {
        method: 'get',
        searchParams: {
          $search: searchQuery
        },
        headers: {
          authorization: `Bearer ${auth.accessToken}`
        }
      }
    )

    if (response.status !== 200) {
      return { error: { message: 'Failed to fetch Data Extensions', code: 'BAD_REQUEST' } }
    }

    const choices = response.data.items

    return {
      results: choices.map((choice) => {
        return {
          value: choice.id,
          label: choice.name
        }
      })
    }
  } catch (err) {
    const { code: errorCode, message: errorMessage } = getSfmcErrorDetails(err)

    if (errorCode === '20002') {
      return {
        error: {
          message: `${errorMessage}. Please input a data extension ID manually to configure your mapping. To resolve this authentication issue refer to the required permissions under 'Getting Started' in the documentation at https://segment.com/docs/connections/destinations/catalog/actions-salesforce-marketing-cloud/`,
          code: errorCode
        }
      }
    }

    return { error: { message: errorMessage, code: errorCode || 'BAD_REQUEST' } }
  }
}

export const getDataExtensions = async (
  request: RequestClient,
  subdomain: string,
  settings: Settings,
  query?: string
): Promise<DynamicFieldResponse> => {
  // SFMC requires $search, and the old default of "_" (which only matches system Data Extensions) is slow
  // enough to time out for some accounts, so don't query until the user types a search term.
  const searchQuery = query?.trim()
  if (!searchQuery) {
    return {
      choices: [],
      error: { message: 'Enter a search term to find Data Extensions.', code: 'SEARCH_TERM_REQUIRED' }
    }
  }

  const { accessToken } = await getAccessToken(request, settings)

  const { results, error } = await getDataExtensionsRequest(request, searchQuery, { subdomain, accessToken })

  if (error) {
    return {
      choices: [],
      error: error
    }
  }

  if (!results || (Array.isArray(results) && results.length === 0)) {
    return {
      choices: [],
      error: { message: 'No Data Extensions found', code: 'NOT_FOUND' }
    }
  }

  return {
    choices: results
  }
}

const getDataExtensionFieldsRequest = async (
  request: RequestClient,
  dataExtensionId: string,
  auth: { subdomain: string; accessToken: string },
  primaryKey: boolean
): Promise<{ results?: DynamicFieldItem[]; error?: DynamicFieldError }> => {
  try {
    const response = await request<DataExtensionFieldsResponse>(
      `https://${auth.subdomain}.rest.marketingcloudapis.com/data/${SALESFORCE_MARKETING_CLOUD_DATA_API_VERSION}/customobjects/${dataExtensionId}/fields`,
      {
        method: 'GET',
        headers: {
          authorization: `Bearer ${auth.accessToken}`
        }
      }
    )

    if (response.status !== 200) {
      return { error: { message: 'Failed to fetch Data Extension fields', code: 'BAD_REQUEST' } }
    }

    const filteredItems = response.data.fields.filter((field) => field.isPrimaryKey === primaryKey)

    const choices = filteredItems.map((field) => {
      return { value: field.name, label: field.name }
    })

    return { results: choices }
  } catch (err) {
    return { error: { message: getSfmcErrorDetails(err).message, code: 'BAD_REQUEST' } }
  }
}

export const getDataExtensionFields = async (
  request: RequestClient,
  subdomain: string,
  settings: Settings,
  dataExtensionID: string,
  primaryKey: boolean
): Promise<DynamicFieldResponse> => {
  if (!dataExtensionID) {
    return { choices: [], error: { message: 'No Data Extension ID provided', code: 'BAD_REQUEST' } }
  }
  const { accessToken } = await getAccessToken(request, settings)

  const { results, error } = await getDataExtensionFieldsRequest(
    request,
    dataExtensionID,
    { subdomain, accessToken },
    primaryKey
  )

  if (error) {
    return {
      choices: [],
      error: error
    }
  }

  if (!results || (Array.isArray(results) && results.length === 0)) {
    return {
      choices: [],
      error: { message: 'No Data Extension fields found', code: 'NOT_FOUND' }
    }
  }

  return {
    choices: results
  }
}

const escapeXml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')

const CONTENT_TYPE_FILTER_PART = `<Property>ContentType</Property>
                    <SimpleOperator>equals</SimpleOperator>
                    <Value>dataextension</Value>`

const getCategoriesRequest = async (
  request: RequestClient,
  auth: { soapInstanceUrl: string; accessToken: string },
  features?: Features,
  query?: string
): Promise<{ results?: DynamicFieldItem[]; error?: DynamicFieldError }> => {
  const useSearch = features?.[SFMC_CATEGORY_SEARCH_FLAGON] === true
  const searchText = useSearch ? query?.trim() : undefined
  // Search always caps results, so a short search on a large account cannot time out either.
  // No ContinueRequest is sent: the user narrows the list by typing more.
  const useBatchSize = useSearch || features?.[SFMC_SOAP_CATEGORY_BATCH_SIZE_FLAGON] === true
  const batchSizeElement = useBatchSize ? `<Options><BatchSize>200</BatchSize></Options>` : ''
  // SFMC's `like` on DataFolder.Name is a case-insensitive substring match.
  const filterElement = searchText
    ? `<Filter xsi:type="ComplexFilterPart">
                  <LeftOperand xsi:type="SimpleFilterPart">
                    ${CONTENT_TYPE_FILTER_PART}
                  </LeftOperand>
                  <LogicalOperator>AND</LogicalOperator>
                  <RightOperand xsi:type="SimpleFilterPart">
                    <Property>Name</Property>
                    <SimpleOperator>like</SimpleOperator>
                    <Value>%${escapeXml(searchText)}%</Value>
                  </RightOperand>
                  </Filter>`
    : `<Filter xsi:type="SimpleFilterPart">
                    ${CONTENT_TYPE_FILTER_PART}
                  </Filter>`

  try {
    const response = await request(`${auth.soapInstanceUrl}/Service.asmx`, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/xml',
        SOAPAction: 'Retrieve'
      },
      body: `<?xml version="1.0" encoding="UTF-8"?>
        <SOAP-ENV:Envelope
          xmlns:SOAP-ENV="http://schemas.xmlsoap.org/soap/envelope/"
          xmlns:xsd="http://www.w3.org/2001/XMLSchema"
          xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
          <SOAP-ENV:Header>
            <fueloauth xmlns="http://exacttarget.com">${auth.accessToken}</fueloauth>
          </SOAP-ENV:Header>
          <SOAP-ENV:Body>
            <RetrieveRequestMsg
              xmlns="http://exacttarget.com/wsdl/partnerAPI">
                <RetrieveRequest>
                  <ObjectType>DataFolder</ObjectType>
                  <Properties>ID</Properties>
                  <Properties>Name</Properties>
                  <Properties>ContentType</Properties>
                  ${batchSizeElement}
                  ${filterElement}
                </RetrieveRequest>
            </RetrieveRequestMsg>
          </SOAP-ENV:Body>
        </SOAP-ENV:Envelope>
        `
    })

    const convert: any = xml2js(response.content, { compact: true })
    // xml-js returns no Results for zero folders and a single object (not an array) for one folder.
    const retrieveResponse = convert['soap:Envelope']['soap:Body']['RetrieveResponseMsg']
    const rawResults = retrieveResponse['Results'] as SoapResponseResult[] | SoapResponseResult | undefined
    // SFMC reports a rejected query as HTTP 200 with `OverallStatus: Error: ...` and no Results.
    // Without this check that would look like an empty folder list.
    const overallStatus: string | undefined = retrieveResponse['OverallStatus']?._text
    if (rawResults === undefined && overallStatus && overallStatus !== 'OK' && overallStatus !== 'MoreDataAvailable') {
      return { error: { message: overallStatus, code: 'BAD_REQUEST' } }
    }
    const resultList = rawResults === undefined ? [] : Array.isArray(rawResults) ? rawResults : [rawResults]
    const items = resultList.map((item) => {
      const type = item.ContentType._text

      return {
        label: item.Name._text,
        value: item.ID._text,
        description: `ContentType: ${type}`
      }
    })

    return {
      results: items
    }
  } catch (err) {
    const message = err?.response?.data?.message ?? err?.message ?? 'Request timed out or failed'
    return { error: { message, code: 'BAD_REQUEST' } }
  }
}

export const getCategories = async (
  request: RequestClient,
  settings: Settings,
  features?: Features,
  query?: string
): Promise<DynamicFieldResponse> => {
  const { accessToken, soapInstanceUrl } = await getAccessToken(request, settings)

  const { results, error } = await getCategoriesRequest(request, { soapInstanceUrl, accessToken }, features, query)

  if (error) {
    return {
      choices: [],
      error: error
    }
  }

  return {
    choices: results || []
  }
}
