"""Helpers shared by regex-based adapters."""
from __future__ import annotations

import re
from bisect import bisect_right
from functools import lru_cache


@lru_cache(maxsize=32)
def _stripper(line_comments: tuple[str, ...], block: tuple[str, str] | None, quotes: str, backtick: bool) -> re.Pattern[str]:
    parts: list[str] = []
    for p in line_comments:
        parts.append(re.escape(p) + r"[^\n]*")
    if block:
        parts.append(re.escape(block[0]) + r".*?(?:" + re.escape(block[1]) + r"|\Z)")
    for q in quotes:
        parts.append(f"{re.escape(q)}(?:\\\\.|[^{re.escape(q)}\\\\\\n])*{re.escape(q)}")
    if backtick:
        parts.append(r"`[^`]*`")
    return re.compile("|".join(parts), re.S)


def strip_source(
    text: str,
    *,
    line_comments: tuple[str, ...] = ("//",),
    block: tuple[str, str] | None = ("/*", "*/"),
    quotes: str = "\"'",
    backtick: bool = False,
    blank_strings: bool = True,
) -> str:
    """Blank out comments (and optionally string contents) while preserving offsets and newlines."""
    rx = _stripper(line_comments, block, quotes, backtick)
    string_starts = set(quotes) | ({"`"} if backtick else set())

    def repl(m: re.Match[str]) -> str:
        s = m.group(0)
        if s[0] in string_starts and not blank_strings:
            return s
        return re.sub(r"[^\n]", " ", s)

    return rx.sub(repl, text)


class LineIndex:
    def __init__(self, text: str) -> None:
        self._starts = [0] + [m.end() for m in re.finditer("\n", text)]

    def line(self, pos: int) -> int:
        return bisect_right(self._starts, pos)


def match_brace(text: str, open_idx: int) -> int:
    """Index of the brace closing the one at ``open_idx`` (or len(text)-1 if unbalanced)."""
    depth = 0
    for m in re.finditer(r"[{}]", text[open_idx:]):
        depth += 1 if m.group(0) == "{" else -1
        if depth == 0:
            return open_idx + m.start()
    return len(text) - 1
