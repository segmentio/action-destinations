// Generated file. DO NOT MODIFY IT BY HAND.

export interface Payload {
  /**
   * The id of the integration
   */
  integrationId: string
  /**
   * The id of the event configuration
   */
  eventConfigurationId: string
  /**
   * Optional Business Area ID for Enterprise event schemas that use event.business_area_id. Use the ID of the campaign or resource associated with this event. Leave empty for other schemas.
   */
  business_area_id?: string
  /**
   * A JSON object that will be passed to the Engagement Cloud
   */
  event_payload?: {
    [k: string]: unknown
  } | null
}
