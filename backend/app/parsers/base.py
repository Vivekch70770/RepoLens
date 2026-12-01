"""Parser adapter interface.

To add a language, create a module in this package that defines a subclass of
``LanguageParser`` decorated with ``@register``. See docs/ADDING_A_LANGUAGE.md.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import ClassVar


@dataclass
class ImportRef:
    raw: str  # module specifier / dotted path / include path as written
    line: int
    kind: str = "static"  # static | dynamic | reexport | include | mod | use
    level: int = 0  # Python relative-import level
    names: list[str] = field(default_factory=list)


@dataclass
class FunctionInfo:
    name: str
    line: int
    end_line: int
    complexity: int
    kind: str = "function"  # function | method | arrow
    parent: str | None = None
    documented: bool = False


@dataclass
class ClassInfo:
    name: str
    line: int
    kind: str = "class"  # class | interface | enum | type | struct | trait
    methods: int = 0


@dataclass
class ParseResult:
    parser: str
    imports: list[ImportRef] = field(default_factory=list)
    functions: list[FunctionInfo] = field(default_factory=list)
    classes: list[ClassInfo] = field(default_factory=list)
    ok: bool = True
    error: str | None = None
    comment_lines: set[int] = field(default_factory=set)  # extra lines to count as comments


class LanguageParser:
    language: ClassVar[str]
    extensions: ClassVar[tuple[str, ...]]
    support: ClassVar[str] = "basic"  # full | basic
    features: ClassVar[tuple[str, ...]] = ()
    notes: ClassVar[str] = ""

    def parse(self, source: str, path: str) -> ParseResult:  # pragma: no cover - interface
        raise NotImplementedError


_REGISTRY: dict[str, LanguageParser] = {}


def register(cls: type[LanguageParser]) -> type[LanguageParser]:
    _REGISTRY[cls.language] = cls()
    return cls


def get_parser(language: str | None) -> LanguageParser | None:
    return _REGISTRY.get(language) if language else None


def all_parsers() -> dict[str, LanguageParser]:
    return dict(_REGISTRY)
