// Generated file. DO NOT MODIFY IT BY HAND.

export interface Payload {
  /**
   * The ID of the user who purchased the item(s).
   */
  userId: string
  /**
   * The items that were purchased.
   */
  items: {
    /**
     * ID of the item.
     */
    itemId: string
    /**
     * The amount (number) of the item purchased.
     */
    amount?: number
    /**
     * The price of the purchased item. If `amount` is greater than 1, the price of one item should be given.
     */
    price?: number
    /**
     * The profit of the purchased item. If `amount` is greater than 1, the profit per one item should be given.
     */
    profit?: number
  }[]
  /**
   * The UTC timestamp of when the purchase occurred, in Unix seconds, Unix milliseconds, or ISO-8601 format. When recording interactions you plan to later delete by exact timestamp — whether via this destination or the Recombee API directly — avoid mapping the root `timestamp` here, as it may be corrected for clock skew. Use `properties.timestamp` instead.
   */
  timestamp?: string | number
  /**
   * The ID of the clicked recommendation (if the purchase is based on a recommendation request).
   */
  recommId?: string
  /**
   * Internal additional data to be stored with the purchase.
   */
  internalAdditionalData?: {
    [k: string]: unknown
  }
  /**
   * Additional data to be stored with the purchase. *Keep this field empty unless instructed by the Recombee Support team.*
   */
  additionalData?: {
    [k: string]: unknown
  }
  /**
   * If enabled, the user and item of the purchase are created in Recombee if they do not exist yet. If disabled, the purchase is rejected when the user or item does not exist.
   */
  cascadeCreate?: boolean
}
