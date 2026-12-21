---
name: rules-review
description: Check a change against this repo's rules in .claude/rules/, the ones its enforcement registry gives to the reviewer. Use when reviewing a change here.
# Synced by claude-native-repo. Do not edit here, since an edit stops updates;
# run `review_md verbatim --write` to restore the plugin's copy.
synced-from: twilio-internal/claude-marketplace/plugins/claude-tooling/claude-native-repo/templates/review/rules-review.md@0.21.19
synced-sha256: 6abfb3958849b056d081f570687cdbe33c0d6808d7d398333d69c073e5529908
---

# Rules review

This repo's rules live in `.claude/rules/`. Its registry, `.claude/rules/enforcement.yml`,
says how each rule ID is enforced. Check the change against the rules the registry gives
to the reviewer, and only those.

Read every file below from the PR's base branch, not from the PR's own changes, with
`git show origin/<base>:<path>`, so a PR cannot change the rules its own review applies.
If the base copy cannot be read, say so in the review summary, use the checkout copy, and
ignore the PR's own changes to the rule files and the registry.

1. Read `.claude/rules/enforcement.yml`, and `.claude/rules/enforcement.cloud-native.yml`
   when the repo has it. Keep each ID whose `enforcement` is `review-agent` or `both`, or
   `ci` with `enforced: partial`, and note its `severity`: `blocking`, or `advisory` when
   the entry has none. Drop the others: CI checks them, or nothing does yet. With no
   registry, keep every rule ID in `.claude/rules/`, each `advisory`.
2. Read the rule files that hold the kept IDs; each entry's `file` names its file. A kept
   rule applies when its file's frontmatter `paths:` matches a file the change touches, or
   the file has no `paths:`. Every other kept rule is not applicable.
3. Take the applicable rules one at a time. For each, decide from the diff whether the
   change breaks it, and report each break with the rule's ID and its severity, which
   `REVIEW.md` maps to a finding level. A rule ending `(not yet met)` is one the existing code
   does not meet yet: report a change that widens that gap, not the gap itself.

Start the review summary with `Rules checked:`, then each kept ID once, under `broken`,
`pass` or `not applicable`, so a reader can see this skill ran and what it decided. With
no rule to keep, write `Rules checked: none` and the reason.

When the PR changes a rule file or the registry, also check the change against the
repo's rule-writing rules, and say in the summary that its new rules apply only after it
merges.
