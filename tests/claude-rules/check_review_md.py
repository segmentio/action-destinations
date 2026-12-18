# Synced by claude-native-repo. Do not edit here, since an edit stops updates;
# run `review_md verbatim --write` to restore the plugin's copy.
# synced-from: twilio-internal/claude-marketplace/plugins/claude-tooling/claude-native-repo/templates/check_review_md.py@0.21.19
# synced-sha256: 058448843b01ff72c7debaee5381200877945991a4a99cb44907064387c8966d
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

- the rules-review skill is missing, or it or any other `.claude/skills/<folder>/SKILL.md`
  included from `REVIEW.md` is over Code Review's 30,000 bytes, frontmatter included;
- the generated suppressions block in `REVIEW.md` lacks an active
  suppression from the yml (one still listed after it expires is only
  printed, so CI does not turn red on the calendar);
- `REVIEW.md` has no line of only the skill include, or that line does not
  resolve: it is in a code fence, below an unclosed HTML comment or
  pre/script/style/textarea block, names no file, or goes through a symlink;
- `REVIEW.md` and its includes pass Code Review's limits: more than 8
  includes, 150,000 bytes or more, or more than 64 Markdown links that are not
  http, mailto or `#` links.

When `.claude/shared-skills.yml` exists, three more checks run from files in the repo
alone (no network, nothing fetched from the source repo), each failing CI:

- a skill copy stamped with `synced-sha256` whose body no longer hashes to it
  (a hand edit);
- a copy whose `synced-from: <repo>/<path>/<skill>@<tag>` folder is not the source's
  `path` (default `skills`) or whose tag is not the `ref` its source has in the config
  (a bump with no re-sync), or a configured skill with no copy;
- the generated `## Team standards` block in `REVIEW.md` (between the
  `claude-native-repo` markers) lacks a configured skill's include line or lists one
  that is not configured.

A skill the config does not list, with no `synced-sha256`, is not a synced copy and is
never checked. A path the config lists must carry `synced-from`, a non-empty
`synced-sha256` and closed frontmatter, or it fails.

With or without that config, three files the plugin copies into a repo unchanged are
also checked when they carry the plugin's stamp: this checker, the registry checker and
the rules-review skill. The stamp is `synced-from:` (the plugin's path to the template,
then `@` and its version) and `synced-sha256`, in the skill's frontmatter or a `.py`
file's leading comments. A copy whose body no longer hashes to its stamp (a hand edit)
fails CI, naming the file and the fix. An unstamped copy is not checked.

Each finding names the path and the fix, `review_md shared <repo> --write` (the plugin's
sync command) or, for a hand edit worth keeping, moving the change upstream.

The config is read with a small parser, since this file is stdlib only. It reads
exactly this subset of YAML, and reports anything else as a warning:

    sources:
      - repo: org/standards      # required
        ref: v1.4.0              # required, a tag
        prefix: cp               # optional; copies go to .claude/skills/cp-<skill>/
        path: plugins/cp/skills  # optional; where the skills sit in the repo, default skills
        skills: [go, testing]    # flow list, or one `- name` line per skill

The hash is the SHA-256, as hex, of the file's bytes after the frontmatter's closing
`---` line, with each CRLF turned into LF first so a CRLF checkout of an LF upstream
file still matches. The closing line and its line break are not hashed: the first
hashed byte is the one after that line break. Nothing is decoded, so a byte that is
not valid UTF-8 changes the hash.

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
import hashlib
import posixpath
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
RULES_PATH = ".claude/rules/eng-automated-reviews.md"
WRITING_PATH = ".claude/rules/writing.md"
PLUGIN_SOURCE = (
    "twilio-internal/claude-marketplace/plugins/claude-tooling/claude-native-repo/"
)
VERBATIM = {  # a repo's copy: the plugin's template it is copied from
    "tests/claude-rules/check_enforcement.py": "templates/check_enforcement.py",
    "tests/claude-rules/check_review_md.py": "templates/check_review_md.py",
    SKILL_PATH: "templates/review/rules-review.md",
    RULES_PATH: "templates/rules/eng-automated-reviews.md",
    WRITING_PATH: "templates/writing.md",
}
VERBATIM_FIX = (
    "Fix: delete the file and run `review_md verbatim <repo> {path} --write` from the "
    "claude-native-repo plugin to restore the plugin's copy, or, to keep the edit, "
    "delete the file's `synced-*` lines and its do-not-edit comment"
)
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
SHARED_CONFIG = ".claude/shared-skills.yml"
SHARED_START = (
    "<!-- generated from .claude/shared-skills.yml by claude-native-repo; "
    "do not edit -->"
)
SHARED_END = "<!-- end of generated shared skills -->"
SHARED_FIX = (
    "Fix: run `uv run scripts/run-skill.py review_md shared <repo> --write` from the "
    "claude-native-repo plugin"
)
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
    """Check REVIEW.md's includes; return the skill includes that resolve, in order."""
    lines, fenced, includes, skill_lines = text.splitlines(), False, [], 0
    skills = []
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
            elif target not in skills:
                skills.append(target)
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
    return skills


def _flow_list(value):
    """The items of `[a, b]`, or None when the value is not a flow list."""
    value = value.strip()
    if not (value.startswith("[") and value.endswith("]")):
        return None
    return [_scalar(v) for v in value[1:-1].split(",") if v.strip()]


DEFAULT_PATH = "skills"  # where a source repo keeps its skills when the config gives no `path`
PATH_FIX = "Fix: give a folder inside the source repo"
PATH_SEGMENT = re.compile(r"^[\w.+@][\w.+@-]*$")  # no leading `-`: git would read it as a flag


def clean_path(value):
    """(normalized `path` value, None), or (None, why not): a relative folder with no `..`, no URL scheme."""
    if re.match(r"^[A-Za-z][A-Za-z0-9+.-]*:", value):
        return None, f"path `{value}` is a URL, not a folder in the repo"
    if value.startswith("/") or "\\" in value:
        return None, f"path `{value}` must be relative, with `/` separators"
    parts = [p for p in value.split("/") if p not in ("", ".")]
    if ".." in parts:
        return None, f"path `{value}` must not contain `..`"
    if not parts or not all(PATH_SEGMENT.match(p) for p in parts):
        return None, f"path `{value}` must name a folder of letters, digits, `-`, `_`, `.`, `+` or `@`, with no segment starting with `-`"
    return posixpath.normpath("/".join(parts)), None


def shared_sources(text):
    """(sources, problems) from the shared-skills config's text.

    Each source is a dict with repo, ref, prefix, path ("" for the default) and skills. Only the subset the
    module docstring shows is read; any other line is a problem, never a guess.
    """
    sources, problems = [], []
    in_sources, skills_indent = False, None
    for n, raw in enumerate(text.splitlines(), 1):
        line = _strip_comment(raw).rstrip()
        if not line.strip():
            continue
        indent = len(line) - len(line.lstrip())
        item = line.strip()
        if indent == 0 and not (in_sources and item.startswith("- ")):  # `- repo:` may sit at indent 0
            key, _, rest = item.partition(":")
            in_sources = key == "sources" and rest.strip() == ""
            skills_indent = None
            if not in_sources:
                problems.append(f"line {n}: `{item}` is not `sources:`")
            continue
        if not in_sources:
            continue
        if skills_indent is not None and indent >= skills_indent \
                and item.startswith("- ") and ":" not in item:
            sources[-1]["skills"].append(_scalar(item[2:]))
            continue
        skills_indent = None
        if item.startswith("- "):
            sources.append({"repo": "", "ref": "", "prefix": "", "path": "", "skills": []})
            item = item[2:]
            indent += 2
        if not sources or ":" not in item:
            problems.append(f"line {n}: `{item}` is not a `key: value` line")
            continue
        key, value = (x.strip() for x in item.split(":", 1))
        if key == "skills":
            flow = _flow_list(value)
            if flow is not None:
                sources[-1]["skills"].extend(flow)
            elif value == "":
                skills_indent = indent
            else:
                problems.append(f"line {n}: skills must be `[a, b]` or a `- name` list")
        elif key == "path":
            cleaned, why = clean_path(_scalar(value))
            if why:
                problems.append(f"line {n}: {why}. {PATH_FIX}, such as "
                                "`plugins/cp-standards/skills`, or drop `path` for `skills`")
            else:
                sources[-1]["path"] = cleaned
        elif key in ("repo", "ref", "prefix"):
            sources[-1][key] = _scalar(value)
        else:
            problems.append(f"line {n}: the key `{key}` is not read")
    return sources, problems


def shared_paths(source):
    """Each configured skill's copy path, in config order."""
    pre = source["prefix"] + "-" if source["prefix"] else ""
    return [f".claude/skills/{pre}{s}/SKILL.md" for s in source["skills"]]


def _stamp(data):
    """(stamp dict, body bytes) of a skill file's bytes.

    The body is every byte after the closing `---` line and its line break, undecoded,
    with CRLF turned into LF (see the module docstring). The stamp is empty with no
    frontmatter, and the body is then the whole file."""
    data = data.replace(b"\r\n", b"\n")
    lines = data.splitlines(keepends=True)
    if not lines or lines[0].strip() != b"---":
        return {}, data
    for i in range(1, len(lines)):
        if lines[i].strip() == b"---":
            stamp = {}
            for raw in lines[1:i]:
                ln = raw.decode("utf-8", errors="replace")
                key, sep, value = ln.partition(":")
                if sep and not ln.lstrip().startswith("#") and key.strip().startswith("synced-"):
                    stamp[key.strip()] = _scalar(_strip_comment(value))
            return stamp, b"".join(lines[i + 1:])
    return {}, data


def _frontmatter_unclosed(data):
    """True when the first line is `---` and no later line closes the frontmatter."""
    lines = data.replace(b"\r\n", b"\n").splitlines()
    return bool(lines) and lines[0].strip() == b"---" and not any(ln.strip() == b"---" for ln in lines[1:])


def _py_stamp(data):
    """(stamp dict, body bytes) of a .py file's bytes: the stamp is its leading
    `# synced-*:` comments, and the body is what follows the `# synced-sha256:` line,
    with CRLF turned into LF like `_stamp`."""
    data = data.replace(b"\r\n", b"\n")
    text = data.decode("utf-8", errors="replace")
    lines = text.splitlines(keepends=True)
    stamp, i = {}, 1 if lines and lines[0].startswith("#!") else 0
    while i < len(lines) and lines[i].startswith("#"):
        key, sep, value = lines[i][1:].partition(":")
        key = key.strip()
        if sep and key.startswith("synced-"):
            stamp[key] = _scalar(value)
        i += 1
        if key == "synced-sha256":
            return stamp, "".join(lines[i:]).encode()
    return stamp, data  # a stamp with no `synced-sha256` line still names its source


def verbatim_stamp(path, data):
    """(stamp, body bytes) of a file's bytes the plugin copies unchanged, by its file type."""
    return _py_stamp(data) if path.endswith(".py") else _stamp(data)


def _verbatim_findings(repo, out):
    for path in VERBATIM:
        f = repo / path
        if not f.is_file():
            continue
        stamp, body = verbatim_stamp(path, f.read_bytes())
        sha = stamp.get("synced-sha256")
        ours = (stamp.get("synced-from") or "").startswith(PLUGIN_SOURCE)
        if ours and not (sha or "").strip():
            out("fail", True,
                f"{path} has the plugin's `synced-from` but no `synced-sha256`, so a hand edit "
                f"cannot be detected. {VERBATIM_FIX.format(path=path)}.")
        elif ours and hashlib.sha256(body).hexdigest() != sha.lower():
            out("fail", True,
                f"{path} was edited by hand: its body no longer matches synced-sha256, "
                f"so a plugin update cannot replace it. {VERBATIM_FIX.format(path=path)}.")


def _shared_findings(repo, out):
    sources, problems = shared_sources(
        (repo / SHARED_CONFIG).read_text(encoding="utf-8", errors="replace"))
    path_bad = False
    for why in problems:
        if PATH_FIX in why:  # a bad `path` fails: the sync refuses it, so a pass here would hide the break
            path_bad = True
            out("fail", True, f"{SHARED_CONFIG}: {why}. {SHARED_FIX}.")
        else:
            out("warn", False, f"{SHARED_CONFIG}: {why}, so this check ignores it. "
                               "Fix: write the file as the claude-native-repo plugin does.")
    for n, src in enumerate(sources, 1):
        if not src["repo"] or not src["ref"]:
            out("warn", False, f"{SHARED_CONFIG}: source {n} needs both `repo` and `ref`, "
                               "so its skills are not checked.")
    partial = bool(problems) or any(not s["repo"] or not s["ref"] for s in sources)
    sources = [s for s in sources if s["repo"] and s["ref"]]
    want = []
    for src in sources:
        for skill, path in zip(src["skills"], shared_paths(src)):
            want.append(path)
            f = repo / path
            if not f.is_file():
                out("fail", True, f"{path} is configured in {SHARED_CONFIG} but missing. "
                                  f"{SHARED_FIX}.")
                continue
            raw = f.read_bytes()
            stamp, _ = _stamp(raw)
            if _frontmatter_unclosed(raw):
                out("fail", True, f"{path} opens frontmatter with `---` but never closes it, so its "
                                  f"stamp cannot be read. {SHARED_FIX}.")
                continue
            frm = stamp.get("synced-from")
            if frm is None:  # a path the config lists is a synced copy, so a missing stamp is drift
                out("fail", True, f"{path} is configured in {SHARED_CONFIG} but has no `synced-from` "
                                  f"stamp, so it is not a synced copy. {SHARED_FIX}.")
                continue
            if frm.startswith(PLUGIN_SOURCE):
                continue  # the plugin's own copy has no source here
            if not (stamp.get("synced-sha256") or "").strip():  # no hash means a hand edit cannot be seen
                out("fail", True, f"{path} has `synced-from` but no `synced-sha256`, so a hand edit "
                                  f"cannot be detected. {SHARED_FIX}.")
                continue
            folder = src["path"] or DEFAULT_PATH
            if not path_bad and frm != f"{src['repo']}/{folder}/{skill}@{src['ref']}":  # no compare against a guessed folder
                out("fail", True, f"{path} was synced from {frm}, but {SHARED_CONFIG} "
                                  f"has {src['repo']} at {src['ref']}, path {folder}. {SHARED_FIX}.")
    skills_dir = repo / ".claude" / "skills"
    for f in sorted(skills_dir.glob("*/SKILL.md")) if skills_dir.is_dir() else []:
        stamp, body = _stamp(f.read_bytes())
        sha = stamp.get("synced-sha256")
        if f.relative_to(repo).as_posix() in VERBATIM and (
                stamp.get("synced-from") or "").startswith(PLUGIN_SOURCE):
            continue  # reported by _verbatim_findings
        rel = f.relative_to(repo).as_posix()
        if sha is not None and not sha.strip() and rel not in want:
            out("fail", True, f"{rel} has an empty `synced-sha256`, so a hand edit cannot be "
                              f"detected. {SHARED_FIX}.")
        elif sha and hashlib.sha256(body).hexdigest() != sha.lower():
            out("fail", True, f"{rel} was edited by hand: its body no longer matches "
                              f"synced-sha256. {SHARED_FIX} to restore the upstream copy, "
                              "or make the change in the source repo and bump `ref`.")
    review = repo / "REVIEW.md"
    text = review.read_text(encoding="utf-8", errors="replace") if review.is_file() else ""
    start, end = text.find(SHARED_START), text.find(SHARED_END)
    have = []
    if start >= 0 and end < start:
        out("fail", True, f"REVIEW.md has the generated Team standards block's start marker but "
                          f"not its end marker `{SHARED_END}`, so the block is unclosed and Code "
                          f"Review's view of the shared skills in {SHARED_CONFIG} is unknown. "
                          f"{SHARED_FIX}.")
        return
    if start < 0 and end >= 0:
        out("fail", True, f"REVIEW.md has the end marker `{SHARED_END}` of the generated Team "
                          "standards block but not its start marker, so the block is unreadable "
                          f"and Code Review's view of the shared skills in {SHARED_CONFIG} is "
                          f"unknown. {SHARED_FIX}.")
        return
    if partial:  # the config was only partly read, so the block cannot be compared with it
        out("warn", False, f"REVIEW.md's Team standards block was not compared with {SHARED_CONFIG}, "
                           "because the config could not be read in full (see the lines above). "
                           "Fix: correct the config, then re-run this check.")
        return
    if start >= 0 and end > start:
        have = [m.group(1) for m in (INCLUDE_LINE.match(ln.strip())
                                     for ln in text[start:end].splitlines()) if m]
    elif want:
        out("fail", True, "REVIEW.md has no generated Team standards block, so Code Review "
                          f"does not read the shared skills in {SHARED_CONFIG}. {SHARED_FIX}.")
        return
    for path in want:
        if path not in have:
            out("fail", True, f"REVIEW.md's generated Team standards block lacks "
                              f"@{path}. {SHARED_FIX}.")
    for path in dict.fromkeys(have):
        if path not in want:
            out("fail", True, f"REVIEW.md's generated Team standards block lists @{path}, "
                              f"which {SHARED_CONFIG} does not configure. {SHARED_FIX}.")


def findings(repo, today=None):
    """(severity, gates, message) per finding; `gates` marks what fails CI."""
    found = []
    today = today or datetime.date.today()

    def out(severity, gates, message):
        found.append((severity, gates, message))

    skills = []
    review = repo / "REVIEW.md"
    only_verbatim = not (repo / SHARED_CONFIG).is_file() and any(
        (repo / v).is_file() for v in VERBATIM if v.endswith(".py"))
    if not review.is_file() and only_verbatim:
        pass  # a repo that only holds a synced checker has not asked for Code Review
    elif not review.is_file():
        out("warn", False, "no root REVIEW.md: Code Review uses its default "
                           "severities, with no Nit cap or exclusions. Fix: run "
                           "claude-native-repo:start.")
    else:
        text = review.read_text(encoding="utf-8", errors="replace")
        skills = _review_findings(repo, text, out)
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
    if (repo / SKILL_PATH).is_file() and SKILL_PATH not in skills:
        skills.append(SKILL_PATH)
    for skill in skills:
        _skill_findings(repo, skill, out)
    if (repo / SHARED_CONFIG).is_file():
        _shared_findings(repo, out)
    _verbatim_findings(repo, out)
    return found


def _skill_findings(repo, skill, out):
    # Code Review counts the whole file, frontmatter included.
    size = len((repo / skill).read_bytes())
    if size > SKILL_LIMIT:
        fix = ("copy the plugin's rules-review template again" if skill == SKILL_PATH
               else "shorten it or move detail into a file it links to")
        out("fail", True, f"{skill} is {size} bytes, over Code Review's "
                          f"{SKILL_LIMIT}, so it is skipped. Fix: {fix}.")


def _summary_files(root, found):
    """The checked files the failing findings are in, else every checked file."""
    checked = [f for f in ("REVIEW.md", SKILL_PATH, SHARED_CONFIG, *VERBATIM)
               if (root / f).is_file()]
    checked = list(dict.fromkeys(checked)) or ["REVIEW.md", SKILL_PATH]
    failing = [m for _, gates, m in found if gates]
    named = [f for f in checked if any(f in m for m in failing)]
    return " and ".join(named or checked)


def main(argv):
    root = Path(argv[1] if len(argv) > 1 else ".").resolve()
    if not any((root / f).is_file() for f in ("REVIEW.md", SHARED_CONFIG, *VERBATIM)):
        return 0
    found = findings(root)
    for _, gates, message in found:
        print(("FAIL " if gates else "WARN ") + message, file=sys.stderr)
    failing = sum(1 for _, gates, _ in found if gates)
    print(f"{_summary_files(root, found)}: {failing} findings that fail")
    return 1 if failing else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
