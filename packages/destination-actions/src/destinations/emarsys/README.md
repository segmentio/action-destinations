# Emarsys / SAP Engagement Cloud authentication and migration

The destination supports OAuth client credentials (OpenID Connect) for Emarsys V3 and preserves WSSE/V2 for existing configurations. Select the authentication method explicitly when migrating.

## Customer setup

1. Ask the Emarsys account owner to create **V3 OpenID Connect API credentials** under **Management > Security Settings**. Save the client secret securely: it is displayed only once. Existing WSSE credentials cannot be reused as OAuth credentials.
2. Grant permission to the endpoints used by your actions: account settings for the authentication check, contact fields for key-field dropdowns, contacts for upserts, contact lists for dropdowns and membership changes, and external events for dropdowns and triggers. Engagement events also require integration/event-configuration permissions and a JSON schema configured in Engagement Cloud.
3. Set **Authentication Method** (`auth_type`) to **New (Recommended)** (`new`), enter **API Client ID** (`apiClientId`) and **API Client Secret** (`apiClientSecret`), and use the standard endpoints below unless your Emarsys account requires different ones.
4. Run the destination authentication check and refresh dropdowns. Send representative contact, list and event operations; verify contact values, list membership and the resulting automation in Emarsys. Test engagement events against a non-production integration and event configuration.
5. Pilot a small group before migrating remaining configurations. Retain usable WSSE credentials during the transition, then revoke them only when no other integration needs them and the rollback plan is agreed.

| Setting                        | Default / behavior                                      |
| ------------------------------ | ------------------------------------------------------- |
| `auth_type: new`               | OAuth/V3; requires a complete client ID and secret pair |
| `auth_type: legacy` or missing | WSSE/V2; requires `api_user` and `api_password`         |
| `apiAuthEndpoint`              | `https://auth.emarsys.net/oauth2/token`                 |
| `apiBaseUrl`                   | `https://api.emarsys.net/api/v3/`                       |

The selector determines authentication; adding OAuth credentials alone does not migrate a legacy configuration. New installations default to `new`. **Trigger Engagement Event** requires new authentication. Existing contact, list and external-event mappings remain applicable.

Custom authentication/API endpoints are configurable. The token request sends `grant_type=client_credentials`, with the client ID and secret in Basic authentication. Business Area IDs belong to resource payloads; the reviewed Enterprise collection does not document them as token parameters or global headers. SAP Cloud Identity and custom identity-provider/audience compatibility require separate live validation. Additional audience or scope parameters are not implemented.

## SAP Engagement Cloud Enterprise and Business Areas

SAP Engagement Cloud is the renamed product. The [Enterprise Edition Postman collection](https://github.com/emartech/SAP-Engagement-Cloud-postman-collection/tree/28deda7c2f33048a3e9c16d522603f9213e43ec4) is separate from the standard [Emarsys collection](https://github.com/emartech/Emarsys-postman-collection). Its README instructs customers to obtain the regional endpoint from API user management. Use your tenant's actual HTTPS host: for example, if the supplied host is `https://api.sap.emarsys.net`, set `apiBaseUrl` to `https://api.sap.emarsys.net/api/v3/`. Enterprise Contacts use /api/contact/v1/ on that host. The destination routes Engagement Events to `/api/engagementevent/v1/` on that same host, independently of the Suite base path. Set `apiAuthEndpoint` separately to the token URL supplied with the credentials. Changing a host does not change an API's payload contract.

Business Area fields differ by operation:

| Operation               | Documented Business Area placement                                         | Destination support                                                                                                               |
| ----------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Enterprise contacts     | `businessAreaIds: string[]` in contact JSON at `/api/contact/v1/contacts…` | **Upsert Enterprise Contact** sends optional IDs. Existing **Upsert Contact** retains the Suite numeric-field contract.           |
| Create a contact list   | `business_area_id` in the creation payload                                 | No list-creation action.                                                                                                          |
| Add/remove list members | No Business Area request parameter                                         | Existing actions use the list's Business Area. Contacts must belong to the same area when adding; inactive areas prevent removal. |
| Engagement events       | JSON matching the configured event schema                                  | Optional `business_area_id` maps to `event.business_area_id` for schemas using that path.                                         |

For **Trigger Engagement Event**, map the optional **Business Area ID** to the campaign/resource's Business Area when your event configuration expects `event.business_area_id`. This placement is used in the internal [Enterprise API migration guide](https://wiki.one.int.sap/wiki/spaces/ProfessionalServices/pages/6461905757) and [engagement-event payload guide](https://wiki.one.int.sap/wiki/spaces/ProfessionalServices/pages/6461904283). The public collection accepts schema-defined JSON and does not establish this path as universal for every event configuration. If your schema uses a different path, map it directly in **Event payload** and leave the optional field unset.

Example mapping:

```json
{
  "integrationId": "integration-id",
  "eventConfigurationId": "event-configuration-id",
  "business_area_id": "DE",
  "event_payload": {
    "event": { "name": "registered" },
    "contact": { "email": "jane@example.com" }
  }
}
```

The API receives `event.business_area_id: "DE"` alongside the existing event/contact fields. Omitting the optional field preserves the event payload exactly. Whitespace-only IDs, a non-object `event` block, or an ID conflicting with one already in the payload fail before a token/API request. Empty optional mapping values are treated as omitted by Segment. Business Area IDs are strings; do not substitute display names or assume the Business Area lookup's `uuid` is its `id`. Confirm the configured schema and resource's area with the account owner.

### Enterprise contact mapping

Use **Upsert Enterprise Contact** only for accounts exposing the Enterprise Contact Data API. It uses the [documented PUT upsert](https://github.com/emartech/SAP-Engagement-Cloud-postman-collection/blob/28deda7c2f33048a3e9c16d522603f9213e43ec4/sap_engagement_cloud_postman_collection.json#L4849), `PUT /api/contact/v1/contacts({key_field}={key_value})`, on the configured tenant host. It requires OAuth and accepts HTTP 201 (created) or 204 (updated), including empty responses. It has no batch handler because the reviewed collection documents only single-contact upsert.

```json
{
  "key_field": "primaryEmail",
  "key_value": "jane@example.com",
  "businessAreaIds": ["DE", "US"],
  "contact_data": {
    "primaryEmail": "jane@example.com",
    "firstName": "Jane",
    "extensionFields": { "loyaltyTier": "gold", "points": 42 }
  }
}
```

The optional IDs are sent as `businessAreaIds` alongside the named contact fields. Omit them for tenants without Business Areas; the destination supplies no default area. You can also map them directly in **Contact Data**. If both inputs are set, their arrays must match, including order. Supplied arrays must contain at least one non-empty string; whitespace-only IDs, invalid arrays and conflicts fail before any token/API request. JSON types in named/custom fields are preserved.

Existing numeric keys such as `3` for email are not Enterprise field names: migrate them to `primaryEmail` and other documented named fields explicitly. This action sends the supplied PUT payload directly; it does not emulate a PATCH or guarantee preservation of omitted server fields. Verify create/update behavior, required identifier fields, omitted/null field handling and Business Area assignment in a non-production tenant before migrating a live mapping. Authentication checks still require access to Suite `/api/v3/settings`.

To obtain known IDs, use the account UI or the documented `GET /api/businessarea/v1/businessAreas` endpoint with `$top`/`$skip` pagination and appropriate permission. The destination does not fetch areas on every delivery or infer their availability from the account edition.

## Token reuse and rate limits

OAuth tokens are reused in a bounded per-process cache. Concurrent token acquisitions share one request. Expiry refreshes early, and credential rotation selects a new cache entry. An API 401 invalidates the token for the next request; the destination does not immediately replay writes, which could duplicate event triggers. Token exchanges use a separate request client to exclude credentials and token response bodies from delivery tracing, and token errors are sanitized.

The cache does **not** coordinate across workers or pods. Restarts, autoscaling and eviction can increase token-fetch counts. The Emarsys [authentication guide](https://dev.emarsys.com/docs/emarsys-core-api-guides/b3c3a1eba8515-authentication-in-v3-api) lists token-fetch limits of **50/minute and 200/hour per client ID, and 10,000/day per customer**. Reconfirm these limits and validate Segment's worker lifecycle against them before broad rollout.

## Deadline and rollback

Earlier source checks on December 7, 2026 found a discrepancy: the [WSSE lifecycle notice](https://dev.emarsys.com/docs/emarsys-core-api-guides/0947127867701-good-to-know) specifies **February 1, 2027** EOL, while the [V3 authentication guide](https://dev.emarsys.com/docs/emarsys-core-api-guides/b3c3a1eba8515-authentication-in-v3-api) says **end of 2026**. Plan year-end migration and confirm the schedule with Emarsys. These notices do not establish a guaranteed January 1 shutdown. The lifecycle notice says existing WSSE credentials may remain functional after EOL without support or a functional guarantee, and may later be throttled or decommissioned.

During the supported transition, roll back an individual destination by selecting `auth_type: legacy` and restoring complete, valid WSSE credentials. Reverting code alone cannot restore OAuth-only installations. Rehearse this configuration switch in staging before release; WSSE retirement or restrictions can make it unavailable.

If legacy access is restricted, contact updates, list changes and event-triggered automation may fail or become stale. Deploying this code does not migrate customer credentials. Segment must agree retention and replay handling for failed deliveries; avoid replaying event triggers until their downstream state is checked.

## Validation

Local validation on December 7, 2026 with Node 22.13.1: **15 suites, 216 tests and 44 snapshots pass** with `TZ=UTC` and CI snapshot checking. Focused TypeScript checking reports no diagnostics, ESLint reports no errors (existing test warnings remain), and destination definition validation passes. Settings/action metadata was regenerated; generated types already match the definitions.

Mocked tests cover legacy/default-legacy/OAuth authentication, cache reuse and concurrency, expiry, credential rotation and isolation, sanitized token failures, API 401 invalidation without replay, single/batch action payloads and failures, dropdowns, and engagement-event validation/routing, optional Business Area placement/conflicts, and Enterprise contact PUT routing, named JSON, identifier encoding and empty 201/204 responses. They do not establish live endpoint payload compatibility, credential permissions or distributed rate-limit behavior. Live Emarsys validation, staging bake time and an Action Tester recording remain release evidence to collect. The [Emarsys Postman collection](https://github.com/emartech/Emarsys-postman-collection) confirms endpoint paths; empty operation bodies do not prove payload compatibility.
