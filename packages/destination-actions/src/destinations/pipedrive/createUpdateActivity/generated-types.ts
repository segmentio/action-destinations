// Generated file. DO NOT MODIFY IT BY HAND.

export interface Payload {
  /**
   * ID of Activity in Pipedrive to Update. If left empty, a new one will be created
   */
  activity_id?: number
  /**
   * If present, used instead of field in settings to find existing person in Pipedrive.
   */
  person_match_field?: string
  /**
   * Value to find existing person by
   */
  person_match_value?: string
  /**
   * If present, used instead of field in settings to find existing organization in Pipedrive.
   */
  organization_match_field?: string
  /**
   * Value to find existing organization by
   */
  organization_match_value?: string
  /**
   * If present, used instead of field in settings to find existing deal in Pipedrive.
   */
  deal_match_field?: string
  /**
   * Value to find existing deal by
   */
  deal_match_value?: string
  /**
   * Subject of the Activity. When value for subject is not set, it will be given a default value `Call`.
   */
  subject?: string
  /**
   * Type of the Activity. This is in correlation with the key_string parameter of ActivityTypes. When value for type is not set, it will be given a default value `Call`
   */
  type?: string
  /**
   * Additional details about the Activity that is synced to your external calendar. Unlike the note added to the Activity, the description is publicly visible to any guests added to the Activity.
   */
  description?: string
  /**
   * Note of the Activity (Accepts plain text and HTML)
   */
  note?: string
  /**
   * Due date of the Activity. Format: YYYY-MM-DD
   */
  due_date?: string
  /**
   * Due time of the Activity. Format: HH:MM
   */
  due_time?: string
  /**
   * Duration of the Activity. Format: HH:MM
   */
  duration?: string
  /**
   * Whether the Activity is done or not.
   */
  done?: boolean
  /**
   * If the activity is created, use this timestamp as the creation timestamp. Ignored on updates.
   */
  add_time?: string | number
  /**
   * Whether the activity marks the assignee as busy in the calendar.
   */
  busy?: boolean
  /**
   * ID of the lead to link the activity to. Only used when the activity is created.
   */
  lead_id?: string
  /**
   * When the activity was marked as done.
   */
  marked_as_done_time?: string | number
  /**
   * ID of the Pipedrive user who owns the activity. Sent as user_id on API v1.
   */
  owner_id?: number
  /**
   * Priority option. Pick an option, or enter an option ID or an option name (exact match).
   */
  priority?: string
}
