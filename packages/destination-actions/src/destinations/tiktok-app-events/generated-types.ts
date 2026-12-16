// Generated file. DO NOT MODIFY IT BY HAND.

export interface Settings {
  /**
   * Your TikTok Access Token. Please see TikTok’s [Events API documentation](https://business-api.tiktok.com/portal/docs?id=1771101111730178) for information on how to generate an access token via the TikTok Ads Manager or API.
   */
  accessToken: string
  /**
   * Your TikTok App ID. Please see TikTok’s [Events API documentation](https://business-api.tiktok.com/portal/docs?id=1771101111730178) for information on how to find this value. TikTok App Events is allowlist-only. Contact your TikTok representative to enable it for your ad account.
   */
  appID: string
  /**
   * The numeric App Store ID of your iOS app, from its App Store URL (e.g. 343200656 from https://apps.apple.com/us/app/angry-birds/id343200656). Required to send iOS events. Segment sends this value as the Mobile App ID for events where Device Type is ios.
   */
  iosAppStoreId?: string
}
