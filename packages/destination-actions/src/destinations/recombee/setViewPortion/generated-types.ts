// Generated file. DO NOT MODIFY IT BY HAND.

export interface Payload {
  /**
   * The ID of the user who viewed a portion of the item.
   */
  userId: string
  /**
   * The ID of the item that was viewed.
   */
  itemId: string
  /**
   * The UTC timestamp of when the view portion occurred, in Unix seconds, Unix milliseconds, or ISO-8601 format. When recording interactions you plan to later delete by exact timestamp — whether via this destination or the Recombee API directly — avoid mapping the root `timestamp` here, as it may be corrected for clock skew. Use `properties.timestamp` instead.
   */
  timestamp?: string | number
  /**
   * The viewed portion of the item as a number in the interval [0.0,1.0], where 0.0 means the user viewed nothing and 1.0 means the full item was viewed. It should be the actual viewed part of the item, no matter the seeking. For example, if the user seeked immediately to half of the item and then viewed 10% of the item, the `portion` should still be `0.1`.
   */
  portion: number
  /**
   * The ID of the session in which the user viewed the item.
   */
  sessionId?: string
  /**
   * The ID of the clicked recommendation (if the view portion is based on a recommendation request).
   */
  recommId?: string
  /**
   * Internal additional data to be stored with the view portion.
   */
  internalAdditionalData?: {
    [k: string]: unknown
  }
  /**
   * Additional data to be stored with the view portion. *Keep this field empty unless instructed by the Recombee Support team.*
   */
  additionalData?: {
    [k: string]: unknown
  }
  /**
   * If enabled, the user and item of the view portion are created in Recombee if they do not exist yet. If disabled, the view portion is rejected when the user or item does not exist.
   */
  cascadeCreate?: boolean
}
