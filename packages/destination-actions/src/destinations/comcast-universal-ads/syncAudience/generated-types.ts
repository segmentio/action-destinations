// Generated file. DO NOT MODIFY IT BY HAND.

export interface Payload {
  /**
   * The profile's email address. Universal Ads matches audience members by email.
   */
  email: string
  /**
   * The Engage audience key. Engage sets it automatically; it also becomes the audience name in Universal Ads.
   */
  segment_audience_key: string
  /**
   * The Engage audience ID. Engage sets it automatically; it links the Engage audience to its Universal Ads audience.
   */
  segment_audience_id: string
  /**
   * The event's traits or properties, which carry the true/false audience membership value. This field should not need to be edited.
   */
  traits_or_props: {
    [k: string]: unknown
  }
  /**
   * When enabled, Segment sends events to Universal Ads in batches.
   */
  enable_batching: boolean
  /**
   * Maximum number of events to include in each batch. Actual batch sizes may be lower.
   */
  batch_size?: number
  /**
   * The keys used to group events into batches. Every batch holds one Engage audience.
   */
  batch_keys?: string[]
}
