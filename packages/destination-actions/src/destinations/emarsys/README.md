# Migrate Emarsys from V2 to V3

The Emarsys (Actions) destination supports V3 OAuth authentication and legacy V2 WSSE authentication. Existing configurations continue to use V2 until you select the new authentication method. New installations default to V3.

## Before migrating

Ask your Emarsys account owner to create **V3 OpenID Connect API credentials** under **Management > Security Settings**. Save the client secret securely: it is displayed only once. Your existing WSSE username and password cannot be reused as OAuth credentials.

Grant access to the endpoints used by your destination:

- Account settings, for the authentication check.
- Contact fields and contacts, for identifier dropdowns and contact upserts.
- Contact lists, for list dropdowns and membership changes.
- External events, for event dropdowns and triggers.
- Integration and event-configuration endpoints, if you use **Trigger Engagement Event**. This action also needs a configured event JSON schema.

Retain your existing WSSE credentials during the transition so you can switch back while legacy access remains available.

## Update your Segment destination

1. Open your Emarsys (Actions) destination settings in Segment.
2. Set **Authentication Method** to **New (Recommended)**.
3. Enter your new **API ClientId** and **API Client Secret**.
4. Use the default endpoints below unless your Emarsys account owner supplies different URLs.
5. Save the settings and run the authentication check. Refresh any contact-field, contact-list and external-event dropdowns used by your mappings.

| Setting                               | V3 value                                |
| ------------------------------------- | --------------------------------------- |
| Authentication Method (`auth_type`)   | `new`                                   |
| API ClientId (`apiClientId`)          | Your V3 client ID                       |
| API Client Secret (`apiClientSecret`) | Your V3 client secret                   |
| Auth endpoint (`apiAuthEndpoint`)     | `https://auth.emarsys.net/oauth2/token` |
| API base URL (`apiBaseUrl`)           | `https://api.emarsys.net/api/v3/`       |

Adding OAuth credentials alone does not migrate an existing V2 configuration; you must change **Authentication Method**. The destination obtains and reuses access tokens automatically. You do not need to supply an access token or fetch one for each event.

Existing contact, contact-list and external-event mappings remain applicable. **Trigger Engagement Event** requires V3 authentication.

## Verify the migration

Start with a test destination or a small group of configurations. Send representative contact updates, list additions/removals and events. Confirm the expected contact values, list membership and automation results in Emarsys before migrating the remaining configurations. Use a non-production integration and event configuration when testing engagement events.

If authentication or delivery fails, check that **New (Recommended)** is selected, both OAuth credentials are populated, the endpoints match your account, and the credentials have the required permissions. Review failed deliveries in Segment before replaying events; replaying a trigger that already reached Emarsys can start duplicate automation.

Revoke legacy credentials only after migration is verified and other integrations no longer need them.

## Switch back to V2

While Emarsys still permits legacy access, set **Authentication Method** to **Legacy** and restore your valid **API username (legacy)** and **API password (legacy)**. Save, run the authentication check, and verify a representative contact or list operation.

Switching back requires usable WSSE credentials. It will not restore delivery after Emarsys restricts or retires legacy access, and **Trigger Engagement Event** is unavailable with legacy authentication.

## Migration deadline

The [Emarsys WSSE lifecycle notice](https://dev.emarsys.com/docs/emarsys-core-api-guides/0947127867701-good-to-know) lists February 1, 2027 as end of life, while the [V3 authentication guide](https://dev.emarsys.com/docs/emarsys-core-api-guides/b3c3a1eba8515-authentication-in-v3-api) refers to the end of 2026. Plan to migrate by the end of 2026 and confirm the applicable deadline with your Emarsys account team. Continued WSSE access after end of life is not guaranteed.
