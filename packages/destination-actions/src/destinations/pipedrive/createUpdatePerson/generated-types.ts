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
   * If the person is created, use this timestamp as the creation timestamp. Ignored when the person is updated. Format: YYY-MM-DD HH:MM:SS
   */
  add_time?: string | number
  /**
   * Email addresses, each with an optional label and primary flag. If set, this is used instead of Email Address.
   */
  emails?: {
    /**
     * The email.
     */
    value: string
    /**
     * Whether this is the primary one. Only one can be primary.
     */
    primary?: boolean
    /**
     * Label, for example work, home or other.
     */
    label?: string
  }[]
  /**
   * Phone numbers, each with an optional label and primary flag. If set, this is used instead of Phone Number.
   */
  phones?: {
    /**
     * The phone.
     */
    value: string
    /**
     * Whether this is the primary one. Only one can be primary.
     */
    primary?: boolean
    /**
     * Label, for example work, home or other.
     */
    label?: string
  }[]
  /**
   * First name. If set, Person Name is not sent.
   */
  first_name?: string
  /**
   * Last name. If set, Person Name is not sent.
   */
  last_name?: string
  /**
   * Labels to set. Enter label IDs or exact label names.
   */
  label_ids?: string[]
  /**
   * ID of the organization the person belongs to.
   */
  org_id?: number
  /**
   * ID of the Pipedrive user who owns the record.
   */
  owner_id?: number
  /**
   * Job title. On API v2 Pipedrive only accepts this when contact sync is enabled in the account. It cannot be changed on an existing person.
   */
  job_title?: string
  /**
   * Notes about the person. On API v2 Pipedrive only accepts this when contact sync is enabled.
   */
  notes?: string
  /**
   * Birthday. Format: YYYY-MM-DD. On API v2 Pipedrive only accepts this when contact sync is enabled.
   */
  birthday?: string
  /**
   * Postal address of the person. On API v2 Pipedrive only accepts this when contact sync is enabled in the account.
   */
  postal_address?: {
    /**
     * Full postal address.
     */
    value: string
  }
  /**
   * Marketing status. Only accepted when the Pipedrive marketing feature is enabled in the account.
   */
  marketing_status?: string
  /**
   * New values for custom fields, keyed by the Pipedrive field key. Only custom fields belong here. Pipedrive standard fields such as job_title, label or org_id must be set with the dedicated fields above.
   */
  custom_fields?: {
    [k: string]: unknown
  }
}
