"""Checks `REVIEW.md` and the rules-review skill are as Claude Code Review needs them.

    python3 tests/claude-rules/check_review_md.py [repo root]

Claude Code Review reads the root `REVIEW.md` and, through its line
`@.claude/skills/rules-review/SKILL.md`, a short procedure that has the
reviewer read `.claude/rules/enforcement.yml` and the rule files it names from
the PR's base branch. `REVIEW.md` also holds a block generated from the
suppressions in `.claude/review-toolkit.yml`, which a person edits, so a yml
change can leave it stale without anyone noticing. It runs on its own, and
`check_enforcement.py` runs it too when it sits beside it, so the registry
checker's CI step checks both.

Exit 1, with one line per finding, when a repo change can fix what is wrong:

- the rules-review skill is missing or over Code Review's 30,000 bytes;
- the generated suppressions block in `REVIEW.md` lacks an active
  suppression from the yml (one still listed after it expires is only
  printed, so CI does not turn red on the calendar);
- `REVIEW.md` has no line of only the skill include, or that line does not
  resolve: it is in a code fence, below an unclosed HTML comment or
  pre/script/style/textarea block, names no file, or goes through a symlink;
- `REVIEW.md` and its includes pass Code Review's limits: more than 8
  includes, 150,000 bytes or more, or more than 64 Markdown links that are not
  http, mailto or `#` links.

Other findings, such as an `@` line naming a file Code Review does not
include, are printed and exit 0. A repo with neither `REVIEW.md` nor the skill
has nothing to check. Branch protection is never checked here: it is a
setting, not a file, and the plugin's `doctor` reports it.

The fix for each finding is to run the claude-native-repo plugin again.
Stdlib only. Read-only.

Owned and tested upstream. This file is a copy of the claude-native-repo
plugin's template, twilio-internal/claude-marketplace
plugins/claude-tooling/claude-native-repo/templates/check_review_md.py, and
its tests are tests/claude-tooling/claude-native-repo/test_review_md.py there,
so the repo that holds the copy needs no tests of its own for it. Change it
upstream, not here: the plugin replaces a copy with a newer template only
while the copy is byte for byte a version the plugin shipped.
"""

# The repo's Python formatter skips the rest of this file, whatever its line
# length: the plugin upgrades the copy only while it is byte for byte a
# version the plugin shipped, so a reformat would stop its upgrades.
# fmt: off

import datetime
import re
import sys
from pathlib import Path


def _strip_comment(raw):
    """The line without a `#` comment; a `#` inside quotes is text."""
    quote = None
    for i, ch in enumerate(raw):
        if quote:
            quote = None if ch == quote else quote
        elif ch in "\"'":
            quote = ch
        elif ch == "#" and (i == 0 or raw[i - 1].isspace()):
            return raw[:i]
    return raw


def _scalar(value):
    value = value.strip()
    if len(value) > 1 and value[0] == value[-1] and value[0] in "\"'":
        return value[1:-1]
    return value


SKILL_PATH = ".claude/skills/rules-review/SKILL.md"
INCLUDE = "@" + SKILL_PATH
SKILL_LIMIT = 30_000
TOTAL_LIMIT = 150_000
MAX_INCLUDES = 8
MAX_LINKS = 64

LINK = re.compile(r"(?<!!)\[([^\]]*)\]\(([^)\s]+)[^)]*\)")
INCLUDE_LINE = re.compile(r"^@(\S+)$")
SKILL_INCLUDE = re.compile(r"^\.claude/skills/([^/\s]+)/SKILL\.md$")
FENCE = re.compile(r"^\s*(```|~~~)")
CONFIG = ".claude/review-toolkit.yml"
BLOCK_START = (
    "<!-- generated from .claude/review-toolkit.yml suppressions by "
    "claude-native-repo; do not edit -->"
)
BLOCK_END = "<!-- end of generated suppressions -->"
OUTCOMES = {
    "4A": "behavior-breaking", "4B": "caller or contract",
    "4C": "docs-versus-code", "4D": "runtime or platform", "4E": "security",
    "4F": "test", "4G": "design or shape", "4H": "reviewer-readiness",
    "ai-guidelines": "AI-guidelines", "service-protection": "service-protection",
}

def suppression_entries(repo):
    """The `suppressions:` list of the review-toolkit config, each a flat mapping."""
    f = repo / CONFIG
    if not f.is_file():
        return []
    entries = []
    inside = False
    folded = None  # (key, indent) of a `key: >` or `key: |` value still being read
    for raw in f.read_text(encoding="utf-8", errors="replace").splitlines():
        line = _strip_comment(raw).rstrip()
        if not line.strip():
            continue
        indent = len(line) - len(line.lstrip())
        if folded and indent > folded[1]:
            key = folded[0]
            entries[-1][key] = (entries[-1][key] + " " + line.strip()).strip()
            continue
        folded = None
        if not line[0].isspace() and not line.startswith("-"):
            key, _, rest = line.partition(":")
            inside = key == "suppressions" and rest.strip() == ""
            continue
        if not inside:
            continue
        item = line.strip()
        if item.startswith("- "):
            entries.append({})
            item = item[2:]
            indent += 2
        if entries and ":" in item:
            key, value = item.split(":", 1)
            key = key.strip()
            if value.strip() in (">", "|", ">-", "|-", ">+", "|+"):
                entries[-1][key] = ""
                folded = (key, indent)
            else:
                entries[-1][key] = _scalar(value)
    return entries


CODEOWNERS = (".github/CODEOWNERS", "CODEOWNERS", "docs/CODEOWNERS")
MAX_EXPIRY_DAYS = 180  # review-toolkit ignores a suppression further out than this
MIN_REASON_LEN = 10  # and one with a shorter reason
MAX_MATCHES_CEILING = 10  # and one whose max_matches is outside 1 to this
NO_CODEOWNERS_MAX = "medium"  # with no CODEOWNERS, it suppresses nothing rated higher


def _owners(repo):
    """Every owner a CODEOWNERS file names, or None when the repo has none."""
    for name in CODEOWNERS:
        f = repo / name
        if f.is_file():
            text = f.read_text(encoding="utf-8", errors="replace")
            return {t for line in text.splitlines()
                    for t in line.split("#", 1)[0].split()[1:]}
    return None


def _ignored(entry, owners):
    """Why review-toolkit ignores an unexpired suppression; None when it applies.

    review-toolkit also ignores one expiring more than MAX_EXPIRY_DAYS out, but the
    block lists it anyway: leaving it out would add its line once the date comes
    within range, failing CI with no repo change.
    """
    if len(str(entry.get("reason", "")).strip()) < MIN_REASON_LEN:
        return f"its reason is under {MIN_REASON_LEN} characters"
    if owners is not None and entry.get("accepted_by") not in owners:
        return "its accepted_by is not in CODEOWNERS"
    if _max_matches(entry) is None:
        return f"its max_matches is not a whole number from 1 to {MAX_MATCHES_CEILING}"
    return None


def _max_matches(entry):
    """How many findings review-toolkit lets the entry suppress; None when invalid."""
    raw = entry.get("max_matches", "")
    if raw in ("", "null", "~"):
        return 3 if str(entry.get("rule_id", "")).endswith("*") else 1
    try:
        n = int(raw)
    except ValueError:
        return None
    return n if 1 <= n <= MAX_MATCHES_CEILING else None


def _finding_class(rule_id):
    outcome, _, pattern = rule_id.partition(":")
    kind = OUTCOMES.get(outcome, outcome.replace("-", " "))
    if pattern in ("", "*"):
        return f"{kind} findings"
    if pattern.endswith("*"):
        return f'{kind} findings whose title starts with "{pattern[:-1]}"'
    return f'{kind} findings titled "{pattern}"'


def suppression_lines(repo, today, skipped=None, far=None, unread=None):
    """One "Do not report" line per unexpired suppression review-toolkit can apply.

    Each one it ignores for good is added to `skipped` with the reason, each
    listed one it ignores for now, expiring too far out, to `far`, and the number
    of each entry with no rule_id or file this reader finds, such as one written
    as a `{...}` mapping, to `unread`.
    """
    lines = []
    owners = _owners(repo)
    for n, e in enumerate(suppression_entries(repo), 1):
        if not e.get("file") or not e.get("rule_id"):
            if unread is not None:
                unread.append(n)
            continue
        try:
            expires = datetime.date.fromisoformat(str(e.get("expires", "")))
        except ValueError:
            continue  # no valid expiry: review-toolkit drops it too
        if expires < today:
            continue
        why = _ignored(e, owners)
        if why is None and (expires - today).days > MAX_EXPIRY_DAYS and far is not None:
            far.append(f"{e['rule_id']} in {e['file']}")
        if why:
            if skipped is not None:
                skipped.append(f"{e['rule_id']} in {e['file']}: {why}")
            continue
        where = f"`{e['file']}`" + (f" line {e['line']}" if e.get("line") else "")
        # a comment marker in a reason would hide the rest of REVIEW.md
        reason = str(e.get("reason", "")).rstrip(".").replace("<!--", "<! --")
        reason = reason.replace("-->", "-- >")
        # the same limits review-toolkit applies, so Code Review suppresses no more
        limit = f", but skip at most {_max_matches(e)} of them"
        if owners is None:
            limit += f", and still report any rated above {NO_CODEOWNERS_MAX}"
        lines.append(f"- In {where}: don't report "
                     f"{_finding_class(str(e['rule_id']))}{limit}. Reason: {reason}. "
                     f"Accepted by {e.get('accepted_by', 'no one named')}, "
                     f"expires {expires.isoformat()}.")
    return lines


def suppression_block(repo, today):
    return "\n".join([BLOCK_START, *suppression_lines(repo, today), BLOCK_END])


def current_block(text):
    start, end = text.find(BLOCK_START), text.find(BLOCK_END)
    if start < 0 or end < start:
        return None
    return text[start:end + len(BLOCK_END)]


def _blocks_open(lines):
    """True when an HTML comment or pre/script/style/textarea block is still open.

    Tags in a code fence or an inline code span are text, so they do not count.
    """
    kept, fenced = [], False
    for line in lines:
        if FENCE.match(line):
            fenced = not fenced
        elif not fenced:
            kept.append(re.sub(r"`[^`]*`", "", line))
    text = "\n".join(kept)
    if text.count("<!--") > text.count("-->"):
        return True
    return any(len(re.findall(rf"<{t}\b", text, re.IGNORECASE))
               > len(re.findall(rf"</{t}>", text, re.IGNORECASE))
               for t in ("pre", "script", "style", "textarea"))


def _is_link(repo, rel):
    """True when the file or a folder on its path inside the repo is a symlink."""
    path = repo
    for part in Path(rel).parts:
        path = path / part
        if path.is_symlink():
            return True
    return False


def _review_findings(repo, text, out):
    lines, fenced, includes, skill_lines = text.splitlines(), False, [], 0
    total, link_text = len(text.encode()), text
    for n, line in enumerate(lines, 1):
        if FENCE.match(line):
            fenced = not fenced
            continue
        m = INCLUDE_LINE.match(line.strip())
        if not m:
            continue
        target = m.group(1)
        if fenced:
            if target == SKILL_PATH:
                out("warn", True, f"REVIEW.md:{n}: the skill include is inside a code "
                                  "fence, so it is read as text. Move it out of the "
                                  "fence.")
            continue
        sm = SKILL_INCLUDE.match(target)
        path = repo / target
        if sm:
            skill_lines += 1
            if _blocks_open(lines[:n - 1]):
                out("warn", True, f"REVIEW.md:{n}: an HTML comment or pre/script/style/"
                                  "textarea block above this include is not closed, "
                                  "so it is skipped.")
            elif not path.is_file():
                out("warn", True, f"REVIEW.md:{n}: {target} does not exist, so it is "
                                  "skipped.")
            elif _is_link(repo, target):
                out("warn", True, f"REVIEW.md:{n}: {target} or a folder in its path is "
                                  "a symlink, so it is skipped. Commit a copy.")
        elif "/" in target:
            out("warn", False, f"REVIEW.md:{n}: @{target} is in a subdirectory, so it "
                               "stays plain text. Only root files and "
                               ".claude/skills/<folder>/SKILL.md are included.")
            continue
        elif not path.is_file():
            out("warn", False, f"REVIEW.md:{n}: @{target} names no root file (exact "
                               "case, no spaces), so it stays plain text.")
            continue
        if path.is_file() and target not in includes:
            includes.append(target)
            body = path.read_bytes()
            total += len(body)
            if not sm:
                link_text += "\n" + body.decode("utf-8", errors="replace")
    if INCLUDE not in [line.strip() for line in lines]:
        out("warn", True, f"REVIEW.md has no line of only `{INCLUDE}`, so the repo's "
                          "rules do not reach Code Review. Fix: run "
                          "claude-native-repo:start.")
    if len(includes) > MAX_INCLUDES or skill_lines > MAX_INCLUDES:
        out("warn", True, f"REVIEW.md includes more than {MAX_INCLUDES} files; the "
                          "rest are skipped.")
    if total >= TOTAL_LIMIT:
        out("warn", True, f"REVIEW.md and its includes are {total} bytes, not under "
                          f"{TOTAL_LIMIT}; a file that reaches the limit is skipped "
                          "whole.")
    links = [u for _, u in LINK.findall(link_text)
             if not u.startswith(("http://", "https://", "mailto:", "#"))]
    if len(links) > MAX_LINKS:
        out("fail", True, f"REVIEW.md and its root includes have {len(links)} Markdown "
                          "links that are not http, mailto or #; over "
                          f"{MAX_LINKS}, Code Review skips the whole REVIEW.md.")


def findings(repo, today=None):
    """(severity, gates, message) per finding; `gates` marks what fails CI."""
    found = []
    today = today or datetime.date.today()

    def out(severity, gates, message):
        found.append((severity, gates, message))

    review = repo / "REVIEW.md"
    if not review.is_file():
        out("warn", False, "no root REVIEW.md: Code Review uses its default "
                           "severities, with no Nit cap or exclusions. Fix: run "
                           "claude-native-repo:start.")
    else:
        text = review.read_text(encoding="utf-8", errors="replace")
        _review_findings(repo, text, out)
        skipped, far, unread = [], [], []
        want = suppression_lines(repo, today, skipped, far, unread)
        block = current_block(text)
        have = block.splitlines()[1:-1] if block is not None else []
        # Only a missing active line fails CI: an expired one still listed is the
        # calendar's doing, and failing every PR the day after an expiry helps no one.
        if [line for line in want if line not in have]:
            out("warn", True, "REVIEW.md's generated suppressions block lacks an "
                              f"active suppression from {CONFIG}. Fix: run "
                              "claude-native-repo:start.")
        if [line for line in have if line not in want]:
            out("warn", False, "REVIEW.md's generated suppressions block still lists "
                               "a suppression that has expired or that review-toolkit "
                               "ignores. Fix: run claude-native-repo:start.")
        for which in far:
            out("warn", False, f"{CONFIG}: the suppression {which} "
                               f"expires more than {MAX_EXPIRY_DAYS} days out, so "
                               "review-toolkit ignores it for now; REVIEW.md lists "
                               "it for Code Review.")
        for n in unread:
            out("warn", False, f"{CONFIG}: suppression {n} has no rule_id or file "
                               "this check can read, so REVIEW.md leaves it out. Fix: "
                               "write it as one `key: value` line per field.")
        for why in skipped:
            out("warn", False, f"{CONFIG}: review-toolkit ignores the suppression "
                               f"{why}, so REVIEW.md leaves it out.")
    if (repo / SKILL_PATH).is_file():
        _skill_findings(repo, out)
    return found


def _skill_findings(repo, out):
    size = len((repo / SKILL_PATH).read_bytes())
    if size > SKILL_LIMIT:
        out("fail", True, f"{SKILL_PATH} is {size} bytes, over Code Review's "
                          f"{SKILL_LIMIT}, so it is skipped. Fix: copy the plugin's "
                          "rules-review template again.")


def main(argv):
    root = Path(argv[1] if len(argv) > 1 else ".").resolve()
    if not (root / "REVIEW.md").is_file() and not (root / SKILL_PATH).is_file():
        return 0
    found = findings(root)
    for _, gates, message in found:
        print(("FAIL " if gates else "WARN ") + message, file=sys.stderr)
    failing = sum(1 for _, gates, _ in found if gates)
    print(f"REVIEW.md and {SKILL_PATH}: {failing} findings that fail")
    return 1 if failing else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
