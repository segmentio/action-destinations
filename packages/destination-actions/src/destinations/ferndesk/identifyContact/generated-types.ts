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
   * The email address of the user. Ferndesk matches conversations to the user by email.
   */
  email?: string
  /**
   * Traits of the user, such as plan, role or signup date.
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
