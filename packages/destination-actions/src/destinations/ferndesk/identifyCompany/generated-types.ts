// Generated file. DO NOT MODIFY IT BY HAND.

export interface Payload {
  /**
   * The unique identifier of the user in your product.
   */
  userId: string
  /**
   * The unique ID of the Segment event. Ferndesk uses it to ignore repeats.
   */
  messageId: string
  /**
   * When the event happened.
   */
  timestamp: string | number
  /**
   * The unique identifier of the company in your product.
   */
  groupId: string
  /**
   * The name of the company.
   */
  name?: string
  /**
   * Traits of the company, such as plan or number of employees.
   */
  traits?: {
    [k: string]: unknown
  }
  /**
   * When enabled, Segment sends calls to Ferndesk in batches.
   */
  enable_batching?: boolean
  /**
   * The largest number of calls in one batch.
   */
  batch_size?: number
}
