// Generated file. DO NOT MODIFY IT BY HAND.

export interface Payload {
  /**
   * The name of the event to track.
   */
  event: string
  /**
   * The properties of the event
   */
  properties: {
    [k: string]: unknown
  }
  /**
   * The session ID, set by the Altertable Session Plugin
   */
  session_id?: string
  /**
   * The ID of the user
   */
  userId: string
  /**
   * The anonymous ID of the user
   */
  anonymousId?: string
  /**
   * The Segment message ID, sent to Altertable as insert_id so retried or duplicated deliveries of the same message are deduplicated.
   */
  messageId?: string
  /**
   * The context properties to send with the event
   */
  context?: {
    /**
     * The IP address of the user
     */
    ip?: string
    /**
     * The URL of the page
     */
    url?: string
    /**
     * The referrer URL
     */
    referrer?: string
    /**
     * The name of the operating system
     */
    os?: string
    /**
     * The user agent string
     */
    user_agent?: string
    /**
     * The UTM campaign name
     */
    utm_campaign?: string
    /**
     * The UTM source
     */
    utm_source?: string
    /**
     * The UTM medium
     */
    utm_medium?: string
    /**
     * The UTM term
     */
    utm_term?: string
    /**
     * The UTM content
     */
    utm_content?: string
    /**
     * The width of the screen
     */
    screen_width?: number
    /**
     * The height of the screen
     */
    screen_height?: number
    /**
     * The name of the library sending the event
     */
    library_name?: string
    /**
     * The version of the library sending the event
     */
    library_version?: string
    /**
     * The device ID of the user
     */
    device_id?: string
  }
  /**
   * Segment channel (e.g. client, server). When set to "server" and no IP is present, $ip is set to 0 so the backend does not use the request IP.
   */
  channel?: string
  /**
   * The timestamp of the event
   */
  timestamp: string | number
  /**
   * When enabled, events are sent in batches to Altertable.
   */
  enable_batching: boolean
  /**
   * Maximum number of events per batch request.
   */
  batch_size?: number
  /**
   * Maximum batch payload size in bytes.
   */
  batch_bytes?: number
}
