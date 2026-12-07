// Generated file. DO NOT MODIFY IT BY HAND.

export interface Payload {
  /**
   * The field string ID used to identify the contact, such as primaryEmail.
   */
  key_field: string
  /**
   * The value of the identifier field, such as the contact email address.
   */
  key_value: string
  /**
   * Contact JSON using Enterprise field names, such as primaryEmail, firstName, gender.code and extensionFields. Supply the fields required by your account for a PUT upsert; omitted-field behavior must be verified before migrating existing mappings.
   */
  contact_data: {
    [k: string]: unknown
  }
  /**
   * Optional list of Business Area IDs assigned to this contact. Omit when Business Areas are disabled. Use IDs, not display names or UUIDs. Must match businessAreaIds if already supplied in Contact Data.
   */
  businessAreaIds?: string[]
}
