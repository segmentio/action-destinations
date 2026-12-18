# Review instructions

These instructions are for Claude Code Review on GitHub. A local `/code-review` run reads
them too in Claude Code v2.1.333 or later, from this file on the `origin` default branch as of
your last fetch; older versions read only `CLAUDE.md`.

## What Important means here

Reserve Important for findings that would break behavior, leak data or secrets, open a
security hole, or block a rollback: incorrect logic, a broken contract or migration,
credentials or personal data in code or logs, and changes that cannot be reverted cleanly.
Style, naming and refactoring suggestions are Nit at most, unless they break a
blocking rule (below).

## Cap the nits

Report at most three Nits per review, the three that matter most.

## Report every rule break

Report every break of a rule that `.claude/rules/enforcement.yml` gives the reviewer, with
the rule's ID. A break of a rule whose entry says `severity: blocking` is Important. A
break of any other such rule is a Nit, even when it is about style or naming, and is never
dropped: these Nits do not count against the Nit cap.

## Do not report

- Anything CI already enforces: lint, formatting, type errors and the rule checks CI runs. A security finding is the exception: report it as Important even when a CI scanner such as gosec also flags it
- Generated output, such as lockfiles and code a tool writes; a hand edit to a file whose
  header says not to edit it is still reported when a rule forbids that edit
- Lockfiles, such as `*.lock`, `package-lock.json` and `go.sum`
- Vendored or third-party code, such as `vendor/`, `third_party/` and `node_modules/`
- A rule the existing code does not meet, when this change does not touch that code
<!-- generated from .claude/review-toolkit.yml suppressions by claude-native-repo; do not edit -->
<!-- end of generated suppressions -->

## Evidence

A claim about how code behaves needs a `file:line` citation in the source, not an
inference from a name.

## This repo's rules

Check the change against the rules in `.claude/rules/` that its registry gives to a reviewer:

@.claude/skills/rules-review/SKILL.md
