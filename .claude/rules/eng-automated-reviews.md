---
# Synced by claude-native-repo. Do not edit here, since an edit stops updates;
# run `review_md verbatim --write` to restore the plugin's copy.
synced-from: twilio-internal/claude-marketplace/plugins/claude-tooling/claude-native-repo/templates/rules/eng-automated-reviews.md@0.21.19
synced-sha256: 359163af6a31ec242de61ca30cb33e109eaf191b409444ec7b4b6bf22c5a29c5
---
# Automated reviews

The review readiness rules, in brackets: RR-01, RR-02 and RR-18 stop the Claude review agent from reviewing a PR here; RR-11 keeps its context complete.

## Outcome

A PR that asks for an automated review gets one, not a "not ready" notice, and its reviewers read every file listed for them.

## Requirements

- EAR-02 [RR-02]: A root `CLAUDE.md` or `AGENTS.md` says what the repo is and how to build and test it.
- EAR-07 [RR-18]: The root `catalog-info.yaml` or its `Location` targets name a `spec.owner`; else Backstage has one for the repo's `github.com/project-slug`.
- EAR-08 [RR-11]: Every file listed under `review_context.files` in `.claude/review-toolkit.yml` exists, since a missing file is skipped.

## Constraints

- EAR-05 [RR-11]: No globs and no `CLAUDE.md` in `review_context.files`, since a glob is read as a missing path.
- EAR-06 [RR-01]: Never archive the repo or remove the review App's read access.
