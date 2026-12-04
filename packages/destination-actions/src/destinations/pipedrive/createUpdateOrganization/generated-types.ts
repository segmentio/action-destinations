// Generated file. DO NOT MODIFY IT BY HAND.

export interface Payload {
  /**
   * If present, used instead of field in settings to find existing organization in Pipedrive.
   */
  match_field?: string
  /**
   * Value to find existing organization by
   */
  match_value: string
  /**
   * Name of the organization
   */
  name?: string
  /**
   * Visibility of the Organization. If omitted, visibility will be set to the default visibility setting of this item type for the authorized user. 'Owner's visibility group and sub-groups' and 'Entire company' options only available with Professional or Enterprise plans
   */
  visible_to?: string
  /**
   * If the organization is created, use this timestamp as the creation timestamp. Ignored when the organization is updated. Format: YYY-MM-DD HH:MM:SS
   */
  add_time?: string | number
  /**
   * Address of the organization.
   */
  address?: {
    /**
     * Full organization address.
     */
    value: string
  }
  /**
   * Annual revenue option. Pick an option, or enter an option ID or an option name (exact match).
   */
  annual_revenue?: string
  /**
   * Number of employees.
   */
  employee_count?: number
  /**
   * Industry option. Pick an option, or enter an option ID or an option name (exact match).
   */
  industry?: string
  /**
   * Labels to set. Enter label IDs or exact label names.
   */
  label_ids?: string[]
  /**
   * LinkedIn URL of the organization.
   */
  linkedin?: string
  /**
   * ID of the Pipedrive user who owns the record.
   */
  owner_id?: number
  /**
   * Website of the organization.
   */
  website?: string
  /**
   * New values for custom fields, keyed by the Pipedrive field key. Only custom fields belong here. Pipedrive standard fields such as job_title, label or org_id must be set with the dedicated fields above.
   */
  custom_fields?: {
    [k: string]: unknown
  }
}
