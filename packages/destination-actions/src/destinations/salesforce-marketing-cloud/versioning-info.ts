/** SALESFORCE_MARKETING_CLOUD_AUTH_API_VERSION
 * Salesforce Marketing Cloud auth token API version.
 * API reference: https://developer.salesforce.com/docs/marketing/marketing-cloud/references/mc_rest_auth?meta=Summary
 */
export const SALESFORCE_MARKETING_CLOUD_AUTH_API_VERSION = 'v2'

/** SALESFORCE_MARKETING_CLOUD_DATA_API_VERSION
 * Salesforce Marketing Cloud data API version.
 * API reference: https://developer.salesforce.com/docs/marketing/marketing-cloud/references/mc-custom_objects?meta=Summary
 */
export const SALESFORCE_MARKETING_CLOUD_DATA_API_VERSION = 'v1'

/** SALESFORCE_MARKETING_CLOUD_HUB_API_VERSION
 * Salesforce Marketing Cloud hub API version.
 * API reference: https://developer.salesforce.com/docs/marketing/marketing-cloud/references/mc-data_extension_rows_sync?meta=Summary
 */
export const SALESFORCE_MARKETING_CLOUD_HUB_API_VERSION = 'v1'

/** Feature flag that enables BatchSize on the SOAP DataFolder retrieve call to prevent timeouts
 * on accounts with large numbers of data-extension folders.
 */
export const SFMC_SOAP_CATEGORY_BATCH_SIZE_FLAGON = 'sfmc-soap-category-batch-size'

/** Feature flag that sends the Category ID dropdown's search text to SFMC as a folder-name filter,
 * so folders beyond the first BatchSize results can be found by typing. Also caps results at BatchSize.
 */
export const SFMC_CATEGORY_SEARCH_FLAGON = 'sfmc-category-search'
