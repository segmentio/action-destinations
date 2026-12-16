import {
  RequestClient,
  IntegrationError,
  InvalidAuthenticationError,
  PayloadValidationError,
  RetryableError
} from '@segment/actions-core'
import { Payload } from './generated-types'
import { Settings } from '../generated-types'
import { formatEmails, formatPhones, formatAdvertisingId } from './formatter'
import { TTJSON, TTBaseProps, TTUser, TTApp, TTAd, AppStatus, TTResponse } from './types'
import {
  APP_STATUS,
  TT_SUCCESS_CODES,
  TT_AUTH_ERROR_CODES,
  TT_RATE_LIMIT_ERROR_CODES,
  TT_RETRYABLE_ERROR_CODES,
  TT_ALLOWLIST_ERROR_CODE
} from './constants'

export async function send(request: RequestClient, payload: Payload, settings: Settings) {
  const {
    event_source,
    event,
    event_id,
    test_event_code,
    limited_data_use,
    timestamp
  } = payload

  const { appID } = settings

  const user = getUser(payload)
  const properties = getProps(payload)
  const app = getApp(payload, settings)
  const ad = getAd(payload)
 
  const requestJson: TTJSON = {
    event_source,
    event_source_id: appID,
    partner_name: 'Segment',
    ...(test_event_code ? { test_event_code } : {}),
    data: [
      {
        event,
        event_time: timestamp
          ? Math.floor(new Date(timestamp).getTime() / 1000)
          : Math.floor(new Date().getTime() / 1000),
        event_id: event_id || undefined,
        user,
        properties,
        app,
        ad,
        limited_data_use: typeof limited_data_use === 'boolean' ? limited_data_use : false
      }
    ]
  }

  const response = await request<TTResponse>('https://business-api.tiktok.com/open_api/v1.3/event/track/', {
    method: 'post',
    json: requestJson
  })

  const { code, message } = response.data ?? {}
  if (typeof code === 'number' && !TT_SUCCESS_CODES.includes(code)) {
    throw getTikTokError(code, message)
  }

  return response
}

function getTikTokError(code: number, message = 'Unknown error'): Error {
  const errorMessage = `TikTok error ${code}: ${message}`
  if (TT_AUTH_ERROR_CODES.includes(code)) {
    return new InvalidAuthenticationError(errorMessage)
  }
  if (TT_RATE_LIMIT_ERROR_CODES.includes(code)) {
    return new RetryableError(errorMessage, 429)
  }
  if (TT_RETRYABLE_ERROR_CODES.includes(code)) {
    return new RetryableError(errorMessage, 500)
  }
  if (code === TT_ALLOWLIST_ERROR_CODE) {
    return new IntegrationError(
      'TikTok App Events is allowlist-only. Contact your TikTok representative to enable it.',
      `TIKTOK_${code}`,
      400
    )
  }
  return new IntegrationError(errorMessage, `TIKTOK_${code}`, 400)
}

function getUser(payload: Payload): TTUser {
  const { 
    phone_number, 
    email,
    ip,
    user_agent, 
    locale,
    advertising_id,
    device_details: {
      device_type,
      device_id
    } = {}
  } = payload

  const phone_numbers = formatPhones(phone_number)
  const emails = formatEmails(email)
  const attStatus = getATTStatus(payload)
  const advertisingId = formatAdvertisingId(advertising_id)

  const requestUser: TTUser = {
    ...(phone_numbers && phone_numbers.length > 0 ? { phone: phone_numbers } : {}),
    ...(emails && emails.length > 0 ? { email: emails } : {}),
    ...(advertisingId && device_type?.toLocaleLowerCase() === 'ios' ? { idfa: advertisingId } : {}),
    ...(advertisingId && device_type?.toLocaleLowerCase() === 'android' ? { gaid: advertisingId } : {}),
    ...(device_id && device_type?.toLocaleLowerCase() === 'ios' ? { idfv: device_id } : {}),
    ...(attStatus ? { att_status: attStatus } : {}),
    ...(ip ? { ip } : {}),
    ...(user_agent ? { user_agent } : {}),
    ...(locale ? { locale } : {})
  }

  return requestUser
}

function getATTStatus(payload: Payload): AppStatus {
  const { 
    att_status, 
    device_details: {
      device_type,
      device_version,
      ad_tracking_enabled
    } = {}
  } = payload

  if(att_status === 'AUTO') {
    if(device_type?.toLocaleLowerCase() !== 'ios') {
      return APP_STATUS.NOT_APPLICABLE
    } 
    else {
      if(device_version && isVersionLower(device_version, '14.0.0')) {
        return APP_STATUS.NOT_APPLICABLE      
      }
    }
    if(typeof ad_tracking_enabled === 'boolean') {
      return ad_tracking_enabled ? APP_STATUS.AUTHORIZED : APP_STATUS.DENIED
    }
    return APP_STATUS.NOT_DETERMINED
  }
  else {
    return att_status as AppStatus
  }
}

function getProps(payload: Payload): TTBaseProps {
  const {
    content_type,
    currency,
    value,
    description,
    content_ids,
    num_items,
    search_string,
    contents,
    order_id,
    shop_id,
    customer_type
  } = payload

  const customerType = customer_type?.trim().toLowerCase()
  const currencyCode = currency?.trim().toUpperCase()

  const requestProperties: TTBaseProps = {
    ...(contents?.length
      ? {
          contents: contents.map(({ price, quantity, content_category, content_id, content_name, brand }) => ({
            ...(typeof price === 'number' ? { price } : {}),
            ...(typeof quantity === 'number' ? { quantity } : {}),
            ...(content_category ? { content_category } : {}),
            ...(content_id ? { content_id } : {}),
            ...(content_name ? { content_name } : {}),
            ...(brand ? { brand } : {})
          }))
        }
      : {}),
    ...(content_type !== undefined && { content_type }),
    ...(currencyCode ? { currency: currencyCode } : {}),
    ...(value !== undefined && { value }),
    ...(description !== undefined && { description }),
    ...(content_ids !== undefined && { content_ids }),
    ...(num_items !== undefined && { num_items }),
    ...(search_string !== undefined && { search_string }),
    ...(order_id ? { order_id } : {}),
    ...(shop_id ? { shop_id } : {}),
    ...(customerType === 'new' || customerType === 'returning' ? { customer_type: customerType } : {})
  }

  return requestProperties
}

function getApp(payload: Payload, settings: Settings): TTApp {

  const { 
    android_package_name,
    app_name, 
    app_version 
  } = payload.app || {}

  const app: TTApp = {
    app_id: getAppId(settings.iosAppStoreId?.trim(), android_package_name?.trim(), payload.device_details?.device_type?.toLowerCase()),
    ...(app_name ? { app_name } : {}),
    ...(app_version ? { app_version } : {})
  }

  return app
}

function getAppId(iosAppStoreId?: string, androidPackageName?: string, deviceType?: string): string {
  if (deviceType === 'ios') {
    if (!iosAppStoreId) {
      throw new PayloadValidationError('Set the iOS App Store ID setting to send iOS events.')
    }
    return iosAppStoreId
  }

  if (deviceType === 'android') {
    if (!androidPackageName) {
      throw new PayloadValidationError('Android Package Name is required for Android events.')
    }
    return androidPackageName
  }

  if (iosAppStoreId && androidPackageName) {
    throw new PayloadValidationError('Device Type is required when both the iOS App Store ID setting and Android Package Name are provided.')
  }

  const appId = iosAppStoreId || androidPackageName
  if (!appId) {
    throw new PayloadValidationError('Either the iOS App Store ID setting or Android Package Name is required.')
  }
  return appId
}

function getAd(payload: Payload): TTAd {
  const {
    callback,
    campaign_id,
    ad_id,
    creative_id,
    is_retargeting,
    attributed,
    attribution_type,
    attribution_provider
  } = payload.ad || {}

  const ad: TTAd = {
    ...(callback ? { callback } : {}),
    ...(campaign_id ? { campaign_id } : {}),
    ...(ad_id ? { ad_id } : {}),
    ...(creative_id ? { creative_id } : {}),
    ...(typeof is_retargeting === 'boolean' ? { is_retargeting } : {}),
    ...(typeof attributed === 'boolean' ? { attributed } : {}),
    ...(attribution_type ? { attribution_type } : {}),
    ...(attribution_provider ? { attribution_provider } : {})
  }

  return ad
}

function isVersionLower(version: string, target = "14.0.0") {
  const [a1=0, a2=0, a3=0] = version.split('.').map(Number)
  const [b1=0, b2=0, b3=0] = target.split('.').map(Number)
  return a1 < b1 || (a1 === b1 && a2 < b2) || (a1 === b1 && a2 === b2 && a3 < b3)
}