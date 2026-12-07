# Emarsys authentication and V3 migration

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

Custom authentication/API endpoints are configurable, but SAP Cloud Identity and custom identity-provider/audience compatibility require separate validation. The token request sends only `grant_type=client_credentials`, with the client ID and secret in Basic authentication. It does not send additional Business Area, audience or scope parameters. Accounts requiring those parameters need additional implementation and validation; changing the token URL alone does not supply them. The Postman collection documents changing the token URL for SAP Cloud Identity but contains no explicit Business Area configuration.

## Token reuse and rate limits

OAuth tokens are reused in a bounded per-process cache. Concurrent token acquisitions share one request. Expiry refreshes early, and credential rotation selects a new cache entry. An API 401 invalidates the token for the next request; the destination does not immediately replay writes, which could duplicate event triggers. Token exchanges use a separate request client to exclude credentials and token response bodies from delivery tracing, and token errors are sanitized.

The cache does **not** coordinate across workers or pods. Restarts, autoscaling and eviction can increase token-fetch counts. The Emarsys [authentication guide](https://dev.emarsys.com/docs/emarsys-core-api-guides/b3c3a1eba8515-authentication-in-v3-api) lists token-fetch limits of **50/minute and 200/hour per client ID, and 10,000/day per customer**. Reconfirm these limits and validate Segment's worker lifecycle against them before broad rollout.

## Deadline and rollback

Earlier source checks on December 7, 2026 found a discrepancy: the [WSSE lifecycle notice](https://dev.emarsys.com/docs/emarsys-core-api-guides/0947127867701-good-to-know) specifies **February 1, 2027** EOL, while the [V3 authentication guide](https://dev.emarsys.com/docs/emarsys-core-api-guides/b3c3a1eba8515-authentication-in-v3-api) says **end of 2026**. Plan year-end migration and confirm the schedule with Emarsys. These notices do not establish a guaranteed January 1 shutdown. The lifecycle notice says existing WSSE credentials may remain functional after EOL without support or a functional guarantee, and may later be throttled or decommissioned.

During the supported transition, roll back an individual destination by selecting `auth_type: legacy` and restoring complete, valid WSSE credentials. Reverting code alone cannot restore OAuth-only installations. Rehearse this configuration switch in staging before release; WSSE retirement or restrictions can make it unavailable.

If legacy access is restricted, contact updates, list changes and event-triggered automation may fail or become stale. Deploying this code does not migrate customer credentials. Segment must agree retention and replay handling for failed deliveries; avoid replaying event triggers until their downstream state is checked.

## Validation

Local validation on December 7, 2026 with Node 22.13.1: **14 suites, 170 tests and 40 snapshots pass** with `TZ=UTC` and CI snapshot checking. Focused TypeScript checking reports no diagnostics, ESLint reports no errors (existing test warnings remain), and destination definition validation passes. Settings/action metadata was regenerated; generated types already match the definitions.

Mocked tests cover legacy/default-legacy/OAuth authentication, cache reuse and concurrency, expiry, credential rotation and isolation, sanitized token failures, API 401 invalidation without replay, single/batch action payloads and failures, dropdowns, and engagement-event validation/routing. They do not establish live endpoint payload compatibility, credential permissions or distributed rate-limit behavior. Live Emarsys validation, staging bake time and an Action Tester recording remain release evidence to collect. The [Emarsys Postman collection](https://github.com/emartech/Emarsys-postman-collection) confirms endpoint paths; empty operation bodies do not prove payload compatibility.
