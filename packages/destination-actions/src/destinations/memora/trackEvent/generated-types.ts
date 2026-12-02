// Generated file. DO NOT MODIFY IT BY HAND.

export interface Payload {
  /**
   * A unique ID for the event, stable across retries so Twilio can deduplicate. IDs longer than 50 characters are hashed.
   */
  eventId: string
  /**
   * When the event happened. Sent as an ISO 8601 UTC timestamp.
   */
  occurredAt: string | number
  /**
   * Anonymous identifier for the user or device (1 to 50 characters). Required by Twilio.
   */
  anonymousId: string
  /**
   * Identifies the client session the event belongs to (1 to 50 characters). Required by Twilio. Defaults to context.sessionId, or the Anonymous ID when there is none.
   */
  sessionId: string
  /**
   * Identifiers that resolve the event to a Twilio profile. Keys must be identifiers declared by the connected event schema; at least one is required.
   */
  identifiers: {
    [k: string]: unknown
  }
  /**
   * The event properties to send, renamed to the keys declared by the connected event schema. Keys the schema does not declare are dropped.
   */
  properties?: {
    [k: string]: unknown
  }
  /**
   * Send events in batches of up to 8.
   */
  enable_batching?: boolean
  /**
   * Maximum number of events per batch. Twilio accepts at most 8 events per request.
   */
  batch_size?: number
}
// Generated file. DO NOT MODIFY IT BY HAND.

export interface OnMappingSaveInputs {
  /**
   * Create a new schema, select an existing one, or add properties to an existing one (creates a new version, attaches it, then detaches the old version).
   */
  operation: string
  /**
   * The existing event schema to use.
   */
  schemaId?: string
  /**
   * The schema name. Events are sent with this name, and it must be unique in your Twilio account (case-insensitive). Usually the Segment event name, e.g. "Product Viewed".
   */
  eventName?: string
  /**
   * What this event represents.
   */
  description?: string
  /**
   * The identifiers events carry (1 to 5), e.g. email, phone or userId. Keys must match the identity resolution settings of the profile stores that subscribe to your producer.
   */
  schemaIdentifiers?: {
    /**
     * The identifier key.
     */
    key?: string
    /**
     * The identifier value type.
     */
    dataType?: string
  }[]
  /**
   * The event properties (up to 50). When adding properties to an existing schema, list only the new ones; they must be optional so in-flight events keep validating.
   */
  schemaProperties?: {
    /**
     * The property key.
     */
    key?: string
    /**
     * The property value type.
     */
    dataType?: string
    /**
     * Whether every event must carry this property.
     */
    isRequired?: boolean
    /**
     * What this property represents.
     */
    description?: string
  }[]
}
// Generated file. DO NOT MODIFY IT BY HAND.

export interface OnMappingSaveOutputs {
  /**
   * The event schema ID.
   */
  schemaId: string
  /**
   * The event schema name.
   */
  schemaName: string
  /**
   * The schema version attached to the producer.
   */
  schemaVersion: number
  /**
   * JSON-encoded list of the schema version property keys.
   */
  propertyKeys: string
  /**
   * JSON-encoded list of the schema version identifier keys.
   */
  identifierKeys: string
  /**
   * JSON-encoded map of the schema version properties to their data type and required flag.
   */
  propertySpecs: string
}
