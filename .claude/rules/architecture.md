# Architecture

How the monorepo is laid out and where code for each kind of destination belongs.

## Outcome

A change lands in the package that owns it, so shared runtime changes are deliberate and a single destination can change without touching the others.

## Requirements

- ARC-01: Cloud-mode destinations live under `packages/destination-actions/src/destinations/`, and device-mode ones under `packages/browser-destinations/destinations/`.
- ARC-02: Behavior shared by all destinations lives in `packages/core`; a destination does not copy it.
- ARC-03: Generated types are kept in step with field definitions by running `yarn types` after a field changes.
- ARC-04: A change to `packages/core` gets regression tests across the destinations it can affect.

## Constraints

None yet.
