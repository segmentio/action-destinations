// Generated file. DO NOT MODIFY IT BY HAND.

export interface Payload {
  /**
   * If present, used instead of field in settings to find existing person in Pipedrive.
   */
  match_field?: string
  /**
   * Value to find existing person by
   */
  match_value: string
  /**
   * Name of the person
   */
  name?: string
  /**
   * First name of the person. When First Name and Last Name are both set, they are used instead of Person Name. When only one is set, Person Name is used if it has a value.
   */
  first_name?: string
  /**
   * Last name of the person. When First Name and Last Name are both set, they are used instead of Person Name. When only one is set, Person Name is used if it has a value.
   */
  last_name?: string
  /**
   * Email addresses for this person.
   */
  email?: string[]
  /**
   * Phone numbers for the person.
   */
  phone?: string[]
  /**
   * Visibility of the Person. If omitted, visibility will be set to the default visibility setting of this item type for the authorized user. 'Owner's visibility group and sub-groups' and 'Entire company' options only available with Professional or Enterprise plans
   */
  visible_to?: string
  /**
   * If the person is created, use this timestamp as the creation timestamp. Format: YYY-MM-DD HH:MM:SS
   */
  add_time?: string | number
  /**
   * The job title of the person. Only available when contact sync is enabled in Pipedrive.
   */
  job_title?: string
  /**
   * The birthday of the person. Only available when contact sync is enabled in Pipedrive.
   */
  birthday?: string
  /**
   * Notes about the person, up to 10000 characters. Only available when contact sync is enabled in Pipedrive.
   */
  notes?: string
  /**
   * The postal address of the person. Only available when contact sync is enabled in Pipedrive.
   */
  postal_address?: {
    value?: string
    country?: string
    admin_area_level_1?: string
    admin_area_level_2?: string
    locality?: string
    sublocality?: string
    route?: string
    street_number?: string
    subpremise?: string
    postal_code?: string
  }
  /**
   * Instant messenger accounts of the person. Only available when contact sync is enabled in Pipedrive.
   */
  im?: {
    value?: string
    /**
     * Whether this is the main account. Only one account can be primary: the first one marked, or the first account if none is marked.
     */
    primary?: boolean
    label?: string
  }[]
  /**
   * The marketing status of the person. Only available when the Pipedrive account uses Campaigns. The status can only be changed once, from an old status to a new one.
   */
  marketing_status?: string
  /**
   * The email open tracking consent of the person. Only available when Email tracking consent is enabled in Pipedrive.
   */
  track_open?: string
  /**
   * The email link click tracking consent of the person. Only available when Email tracking consent is enabled in Pipedrive.
   */
  track_click?: string
  /**
   * New values for custom fields.
   */
  custom_fields?: {
    [k: string]: unknown
  }
}
