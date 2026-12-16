// Generated file. DO NOT MODIFY IT BY HAND.

export interface Payload {
  /**
   * The type of events you are uploading through TikTok Events API. For non mobile related events use one of the following Integrations: [TikTok Conversions](https://segment.com/docs/connections/destinations/catalog/tiktok-conversions/), [TikTok Offline Conversions](https://segment.com/docs/connections/destinations/catalog/actions-tiktok-offline-conversions) or [TikTok Pixel](https://segment.com/docs/connections/destinations/catalog/actions-tiktok-pixel).
   */
  event_source: string
  /**
   * The name of the event. Select a TikTok App Standard Event from the list, or enter a custom event name. Standard event names are case-sensitive. Custom app events can be used for reporting and audiences, but not for campaign optimization. See TikTok’s [Supported events documentation](https://business-api.tiktok.com/portal/docs?id=1771101186666498) for details.
   */
  event: string
  /**
   * A unique ID for this event, such as an order ID. Defaults to the Segment message ID. Use a different value for every event. Hashed or unhashed values are accepted.
   */
  event_id?: string
  /**
   * Timestamp that the event took place, in ISO 8601 format.
   */
  timestamp?: string
  /**
   * A single phone number or array of phone numbers, including the country code (e.g. +14155550123). Segment normalizes each number to E.164 format (removes spaces and symbols, removes a leading 00 international prefix, keeps up to 15 digits, and adds a leading +), then hashes it before sending to TikTok. Numbers without a country code will not match.
   */
  phone_number?: string[]
  /**
   * A single email address or an array of email addresses. Segment will hash this value before sending to TikTok.
   */
  email?: string[]
  /**
   * Identifier for Advertisers (IDFA for iOS devices and AAID for Android devices). Used for mobile app events tracking.
   */
  advertising_id?: string
  /**
   * Information about the mobile app where the event took place.
   */
  app: {
    /**
     * The numeric App Store ID of your iOS app, from its App Store URL (e.g. 343200656 from https://apps.apple.com/us/app/angry-birds/id343200656). Required for iOS events.
     */
    ios_app_store_id?: string
    /**
     * The package name of your Android app, from its Google Play URL (e.g. com.example.app). Required for Android events.
     */
    android_package_name?: string
    /**
     * The name of the mobile app.
     */
    app_name?: string
    /**
     * The version of the mobile app.
     */
    app_version?: string
  }
  /**
   * Information about the ad that led to the app event.
   */
  ad?: {
    /**
     * Callback information to help attribute events.
     */
    callback?: string
    /**
     * The TikTok campaign ID, typically parsed from the landing URL or deeplink.
     */
    campaign_id?: string
    /**
     * The TikTok ad group ID, typically parsed from the landing URL or deeplink.
     */
    ad_id?: string
    /**
     * The TikTok ad ID, typically parsed from the landing URL or deeplink.
     */
    creative_id?: string
    /**
     * Whether the user is a retargeting user.
     */
    is_retargeting?: boolean
    /**
     * Whether the event is attributed.
     */
    attributed?: boolean
    /**
     * Attribution type.
     */
    attribution_type?: string
    /**
     * Attribution provider.
     */
    attribution_provider?: string
  }
  /**
   * Mobile device details.
   */
  device_details?: {
    /**
     * The platform of the device: 'ios' or 'android'. Segment uses this value to select the Mobile App ID (iOS App Store ID or Android Package Name), to send the Mobile Advertising ID as IDFA or GAID, to send the Device ID as IDFV, and to set the ATT status when you select AUTO. Segment mobile libraries set this value automatically. For events from server-side sources, map this field to 'ios' or 'android'.
     */
    device_type?: string
    /**
     * The iOS IDFV. Android Device ID is not supported at this time.
     */
    device_id?: string
    /**
     * The operating system version of the device.
     */
    device_version?: string
    /**
     * Indicates whether the user permits ad tracking on their device. Used when ATT status is AUTO.
     */
    ad_tracking_enabled?: boolean
  }
  /**
   * The BCP 47 language identifier. For reference, refer to the [IETF BCP 47 standardized code](https://www.rfc-editor.org/rfc/bcp/bcp47.txt).
   */
  locale?: string
  /**
   * The App Tracking Transparency (ATT) status of the user on iOS devices. TikTok requires this field for events from iOS 14.5+ devices. If you select AUTO, Segment sets the value as follows. Events where Device Type is not 'ios', and events from iOS versions below 14, get NOT_APPLICABLE. For other iOS events, AUTO uses the Ad Tracking Enabled field: true sends AUTHORIZED, false sends DENIED, and a missing value sends NOT_DETERMINED. AUTO cannot detect RESTRICTED, and it sends DENIED for users who were never asked. For more accurate results, map this field to the exact ATT status from your app. Use one of these values: AUTHORIZED, DENIED, NOT_DETERMINED, RESTRICTED or NOT_APPLICABLE.
   */
  att_status: string
  /**
   * IP address of the device.
   */
  ip?: string
  /**
   * User agent from the user’s device.
   */
  user_agent?: string
  /**
   * Products related to the event. Recommended for AddToCart, AddToWishlist, Checkout, Purchase and ViewContent.
   */
  contents?: {
    /**
     * Price of the item.
     */
    price?: number
    /**
     * Number of items. Recommended for Checkout.
     */
    quantity?: number
    /**
     * Category of the product item.
     */
    content_category?: string
    /**
     * ID of the product item.
     */
    content_id?: string
    /**
     * Name of the product item.
     */
    content_name?: string
    /**
     * Brand name of the product item.
     */
    brand?: string
  }[]
  /**
   * Product IDs associated with the event, such as SKUs. Do not populate this field if the 'Contents' field is populated. This field accepts a single string value or an array of string values.
   */
  content_ids?: string[]
  /**
   * The number of items. Used with the Checkout event.
   */
  num_items?: number
  /**
   * Type of the product item. When the `content_id` in the `Contents` field is specified as a `sku_id`, set this field to `product`. When the `content_id` in the `Contents` field is specified as an `item_group_id`, set this field to `product_group`. Recommended for AddToCart, AddToWishlist, Checkout, Purchase and ViewContent.
   */
  content_type?: string
  /**
   * ISO 4217 currency code. Recommended for AddToCart, AddToWishlist, Checkout, Purchase and ViewContent. Needed for TikTok ROAS reporting and value-based optimization.
   */
  currency?: string
  /**
   * Total value of the order or items. Recommended for AddToCart, AddToWishlist, Checkout, Purchase and ViewContent. Needed for TikTok ROAS reporting and value-based optimization.
   */
  value?: number
  /**
   * A string description of the item or page.
   */
  description?: string
  /**
   * Use this field to flag an event for limited data processing. TikTok will recognize this parameter as a request for limited data processing, and will limit its processing activities accordingly if the event shared occurred in an eligible location. To learn more about the Limited Data Use feature, refer to [Events API 2.0 - Limited Data Use](https://ads.tiktok.com/marketing_api/docs?id=1771101204435970).
   */
  limited_data_use?: boolean
  /**
   * Use this field to specify that events should be test events rather than actual traffic. You can find your Test Event Code in your TikTok Events Manager under the "Test Event" tab. You'll want to remove your Test Event Code when sending real traffic through this integration.
   */
  test_event_code?: string
  /**
   * The text string entered by the user for the search. Optionally used with the Search event.
   */
  search_string?: string
  /**
   * Order ID of the transaction.
   */
  order_id?: string
  /**
   * Shop ID of the transaction.
   */
  shop_id?: string
  /**
   * Indicates if the customer is new or returning. Accepted values are 'new' and 'returning'. Other values are not sent.
   */
  customer_type?: string
}
