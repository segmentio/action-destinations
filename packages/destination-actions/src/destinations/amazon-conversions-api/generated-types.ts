// Generated file. DO NOT MODIFY IT BY HAND.

export interface Settings {
  /**
   * Region for API Endpoint, either NA, EU, FE.
   */
  region: string
  /**
   * Your Amazon DSP Advertiser ID or global advertiser account ID (amzn1.ads-account.g.*). Provide this OR Manager Account ID, not both.
   */
  advertiserId?: string
  /**
   * Your Amazon Ads Manager Account ID (amzn1.ads1.ma1.*). Provide this OR Amazon Advertiser ID, not both.
   */
  managerAccountId?: string
  /**
   * Amazon Ads organizes uploaded data into datasets, which are logical groupings used to separate and categorize events from your sources. The default dataset name (if not provided) is Default_Events. All events within a dataset will appear in Amazon Ads Data Manager under the name you provide here. New destination? We recommend providing a dataset name during initial setup. Existing destination? We strongly recommend reading the [FAQ](https://www.twilio.com/docs/segment/connections/destinations/catalog/actions-amazon-conversions-api#what-is-a-dataset-and-how-does-amazon-use-the-dataset-name) before updating your dataset name, as changes may impact your existing events.
   */
  dataSetName?: string
}
