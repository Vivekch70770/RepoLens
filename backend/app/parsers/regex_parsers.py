"""Lightweight regex adapters for Java, C, C++, Go and Rust (basic support).

These adapters extract imports, function/class declarations and an *estimated* cyclomatic
complexity from comment- and string-stripped source. They do not build a full syntax tree,
so unusual formatting or heavy macro use can cause missed or extra matches. A Tree-sitter
based adapter can replace any of them without changing the rest of the system.
"""
from __future__ import annotations

import re

from .base import ClassInfo, FunctionInfo, ImportRef, LanguageParser, ParseResult, register
from .util import LineIndex, match_brace, strip_source

_KEYWORDS = {"if", "for", "while", "switch", "catch", "return", "sizeof", "else", "new", "synchronized", "do", "case", "defer", "go", "select", "match", "loop"}


class _BraceParser(LanguageParser):
    quotes = "\"'"
    backtick = False
    line_comments: tuple[str, ...] = ("//",)
    function_re: re.Pattern[str]
    class_re: re.Pattern[str] | None = None
    decision_re: re.Pattern[str]
    function_name_group = 1
    class_kind_group = 1
    class_name_group = 2

    def imports(self, text: str, idx: LineIndex) -> list[ImportRef]:  # text: comments stripped, strings kept
        return []

    def parse(self, source: str, path: str) -> ParseResult:
        res = ParseResult(parser="regex")
        no_comments = strip_source(source, line_comments=self.line_comments, quotes=self.quotes,
                                   backtick=self.backtick, blank_strings=False)
        clean = strip_source(source, line_comments=self.line_comments, quotes=self.quotes,
                             backtick=self.backtick, blank_strings=True)
        idx = LineIndex(clean)
        res.imports = self.imports(no_comments, LineIndex(no_comments))
        class_ranges: list[tuple[ClassInfo, int, int]] = []
        if self.class_re:
            for m in self.class_re.finditer(clean):
                kind = m.group(self.class_kind_group)
                brace = clean.find("{", m.end() - 1) if clean[m.end() - 1] != "{" else m.end() - 1
                end = match_brace(clean, brace) if brace != -1 else m.end()
                info = ClassInfo(name=m.group(self.class_name_group), line=idx.line(m.start()), kind=kind)
                res.classes.append(info)
                class_ranges.append((info, m.start(), end))
        for m in self.function_re.finditer(clean):
            name = m.group(self.function_name_group)
            if name in _KEYWORDS:
                continue
            brace = clean.find("{", m.end() - 1) if clean[m.end() - 1] != "{" else m.end() - 1
            if brace == -1:
                continue
            end = match_brace(clean, brace)
            body = clean[brace:end]
            cc = 1 + len(self.decision_re.findall(body))
            parent = None
            for info, s, e in class_ranges:
                if s < m.start() < e:
                    parent = info
                    info.methods += 1
            res.functions.append(FunctionInfo(
                name=name, line=idx.line(m.start()), end_line=idx.line(end), complexity=cc,
                kind="method" if parent else "function", parent=parent.name if parent else None))
        return res


@register
class JavaParser(_BraceParser):
    language = "Java"
    extensions = (".java",)
    features = ("imports", "functions", "classes", "complexity (estimated)")
    notes = "Regex-based. Wildcard imports are not expanded to files."
    function_re = re.compile(
        r"^[ \t]*(?:@\w+(?:\([^)]*\))?\s+)*(?:(?:public|protected|private|static|final|abstract|synchronized|native|default)\s+)*"
        r"[\w<>\[\],.? ]+?\s+(\w+)\s*\([^;{)]*\)\s*(?:throws\s+[\w., ]+)?\s*\{", re.M)
    class_re = re.compile(r"\b(class|interface|enum|record)\s+(\w+)[^;{]*\{")
    decision_re = re.compile(r"\b(?:if|for|while|case|catch)\b|&&|\|\||\s\?\s")

    def imports(self, text: str, idx: LineIndex) -> list[ImportRef]:
        out = []
        for m in re.finditer(r"^\s*import\s+(static\s+)?([\w.]+?)(\.\*)?\s*;", text, re.M):
            raw = m.group(2) + (".*" if m.group(3) else "")
            out.append(ImportRef(raw=raw, line=idx.line(m.start()), kind="static"))
        return out


class _CLike(_BraceParser):
    function_re = re.compile(
        r"^[ \t]*(?:template\s*<[^>]*>\s*)?[\w:<>*&~,\s]+?[\s*&]+([\w:~]+)\s*\([^;{}]*\)\s*(?:const\s*)?(?:noexcept\s*)?(?:override\s*)?\{",
        re.M)
    decision_re = re.compile(r"\b(?:if|for|while|case|catch)\b|&&|\|\||\s\?\s")

    def imports(self, text: str, idx: LineIndex) -> list[ImportRef]:
        out = []
        for m in re.finditer(r'^\s*#\s*include\s*([<"])([^>"\n]+)[>"]', text, re.M):
            raw = m.group(2).strip()
            out.append(ImportRef(raw=raw, line=idx.line(m.start()), kind="include",
                                 names=["system" if m.group(1) == "<" else "local"]))
        return out


@register
class CParser(_CLike):
    language = "C"
    extensions = (".c", ".h")
    features = ("includes", "functions", "structs", "complexity (estimated)")
    notes = "Regex-based. Macros and preprocessor conditionals are not expanded."
    class_re = re.compile(r"\b(struct|union|enum)\s+(\w+)\s*\{")


@register
class CppParser(_CLike):
    language = "C++"
    extensions = (".cpp", ".cc", ".cxx", ".hpp", ".hh", ".hxx")
    features = ("includes", "functions", "classes", "complexity (estimated)")
    notes = "Regex-based. Templates, macros and namespaces are only partially understood."
    class_re = re.compile(r"\b(class|struct|union|enum)\s+(\w+)\s*(?::[^{;]*)?\{")


@register
class GoParser(_BraceParser):
    language = "Go"
    extensions = (".go",)
    features = ("imports", "functions", "types", "complexity (estimated)")
    notes = "Regex-based. Imports resolve to packages (directories), so file-level edges are marked as inferred."
    backtick = True
    quotes = "\"'"
    function_re = re.compile(r"^func\s+(?:\(\s*\w*\s*\*?\s*[\w.\[\]]+\s*\)\s*)?(\w+)\s*(?:\[[^\]]*\])?\s*\([^{]*\{", re.M)
    class_re = re.compile(r"^type\s+(\w+)\s+(struct|interface)\s*\{", re.M)
    class_kind_group = 2
    class_name_group = 1
    decision_re = re.compile(r"\b(?:if|for|case|select)\b|&&|\|\|")

    def imports(self, text: str, idx: LineIndex) -> list[ImportRef]:
        out = []
        for m in re.finditer(r"^\s*import\s*\((.*?)\)", text, re.M | re.S):
            for s in re.finditer(r'"([^"\n]+)"', m.group(1)):
                out.append(ImportRef(raw=s.group(1), line=idx.line(m.start(1) + s.start()), kind="static"))
        for m in re.finditer(r'^\s*import\s+(?:[\w.]+\s+)?"([^"\n]+)"', text, re.M):
            out.append(ImportRef(raw=m.group(1), line=idx.line(m.start()), kind="static"))
        return out


@register
class RustParser(_BraceParser):
    language = "Rust"
    extensions = (".rs",)
    features = ("use/mod declarations", "functions", "structs/enums/traits", "complexity (estimated)")
    notes = "Regex-based. `mod x;` resolves to files; `use crate::...` paths are heuristic (inferred)."
    quotes = '"'
    function_re = re.compile(r"\bfn\s+(\w+)\s*(?:<[^>{]*>)?\s*\([^{;]*\{", re.S)
    class_re = re.compile(r"\b(struct|enum|trait)\s+(\w+)[^;{]*\{")
    decision_re = re.compile(r"\b(?:if|while|for|loop)\b|=>|&&|\|\|")

    def imports(self, text: str, idx: LineIndex) -> list[ImportRef]:
        out = []
        for m in re.finditer(r"^\s*(?:pub(?:\([^)]*\))?\s+)?use\s+([^;]+);", text, re.M):
            out.append(ImportRef(raw=" ".join(m.group(1).split()), line=idx.line(m.start()), kind="use"))
        for m in re.finditer(r"^\s*(?:pub(?:\([^)]*\))?\s+)?mod\s+(\w+)\s*;", text, re.M):
            out.append(ImportRef(raw=m.group(1), line=idx.line(m.start()), kind="mod"))
        return out
