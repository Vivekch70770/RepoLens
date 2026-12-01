"""Best-effort secret redaction. Secrets found in analysed repositories are never stored or shown."""
from __future__ import annotations

import fnmatch
import re

REDACTED = "[REDACTED]"

_PATTERNS: list[re.Pattern[str]] = [
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----.*?-----END [A-Z ]*PRIVATE KEY-----", re.S),
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"\bgh[pousr]_[A-Za-z0-9]{30,}\b"),
    re.compile(r"\bgithub_pat_[A-Za-z0-9_]{20,}\b"),
    re.compile(r"\bxox[abprs]-[A-Za-z0-9-]{10,}\b"),
    re.compile(r"\bsk_live_[A-Za-z0-9]{16,}\b"),
    re.compile(r"\bsk-[A-Za-z0-9_-]{32,}\b"),
    re.compile(r"\bAIza[0-9A-Za-z_-]{35}\b"),
    re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b"),
]
_ASSIGNMENT = re.compile(
    r"""(?ix)
    (\b[\w.-]*(?:password|passwd|secret|api[_-]?key|access[_-]?key|auth[_-]?token|token|private[_-]?key)[\w.-]*
     \s*[:=]\s*)
    (["']?)([^\s"'#,;]{8,})(\2)
    """
)
_SAFE_VALUES = re.compile(
    r"(?i)^(true|false|none|null|undefined|changeme|your[_-].*|<.*>|\$\{.*\}|\{\{.*\}\}"
    r"|process\.env.*|os\.environ.*|example.*|xxx+|\*+)$"
)

_SENSITIVE_NAMES = (
    ".env", ".env.*", "*.pem", "*.key", "*.p12", "*.pfx", "id_rsa", "id_rsa.*",
    "id_ed25519", "*.keystore", "*.jks", ".npmrc", ".pypirc", ".netrc",
)
_SAFE_NAMES = (".env.example", ".env.sample", ".env.template", ".env.dist", "*.pub")


def is_sensitive_filename(name: str) -> bool:
    n = name.lower()
    if any(fnmatch.fnmatch(n, p) for p in _SAFE_NAMES):
        return False
    return any(fnmatch.fnmatch(n, p) for p in _SENSITIVE_NAMES)


def redact(text: str) -> tuple[str, int]:
    """Return (redacted_text, number_of_redactions)."""
    count = 0

    def sub_fixed(_m: re.Match[str]) -> str:
        nonlocal count
        count += 1
        return REDACTED

    for pat in _PATTERNS:
        text = pat.sub(sub_fixed, text)

    def sub_assign(m: re.Match[str]) -> str:
        nonlocal count
        value = m.group(3)
        if _SAFE_VALUES.match(value) or value.startswith(("(", "[", "{")) or value == REDACTED:
            return m.group(0)
        count += 1
        return f"{m.group(1)}{m.group(2)}{REDACTED}{m.group(4)}"

    text = _ASSIGNMENT.sub(sub_assign, text)
    return text, count
