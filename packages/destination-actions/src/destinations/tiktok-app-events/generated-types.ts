// Generated file. DO NOT MODIFY IT BY HAND.

export interface Settings {
  /**
   * Your TikTok Access Token. Please see TikTok’s [Events API documentation](https://ads.tiktok.com/marketing_api/docs?id=1701890979375106) for information on how to generate an access token via the TikTok Ads Manager or API.
   */
  accessToken: string
  /**
   * Your TikTok App ID. Please see TikTok’s [Events API documentation](https://ads.tiktok.com/marketing_api/docs?id=1701890979375106) for information on how to find this value.
   */
  appID: string
  /**
   * The numeric App Store ID of your iOS app, from its App Store URL (e.g. 343200656 from https://apps.apple.com/us/app/angry-birds/id343200656). Segment sends this value as the Mobile App ID for events where Device Type is ios.
   */
  iosAppStoreId?: string
}
