# Requirements

What every destination and action in this repo must do for Segment customers.

## Outcome

Events reach the third-party tool correctly, failures are reported with the right retry behavior, and a change never silently alters what customers already rely on.

## Requirements

- REQ-01: A destination action raises only the error classes from `packages/core/src/errors.ts`, so every failure carries a message, an error code and a status code (not yet met).
- REQ-02: An action that implements `performBatch` uses a batch key with low cardinality.
- REQ-03: A field that holds a secret is declared with `type: 'password'`.
- REQ-04: A destination or action that is new is registered in `packages/destination-actions/src/index.ts` (cloud) or `packages/destinations-manifest/index.ts` (browser).

## Constraints

- REQ-05: No plain `Error` is thrown from an action (not yet met).
- REQ-06: No new required field is added to an existing action, and no field type changes in a way that breaks existing mappings.
- REQ-07: `batch_bytes` stays hidden from customers (`unsafe_hidden: true`) unless the destination has a stated reason (not yet met).
- REQ-08: PII is hashed with the `processHashing` utility, not with direct crypto calls.
