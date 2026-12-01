"""Language parser adapters. Importing this package registers every adapter."""
from . import js_parser, python_parser, regex_parsers  # noqa: F401  (registration side effects)
from .base import ClassInfo, FunctionInfo, ImportRef, LanguageParser, ParseResult, all_parsers, get_parser

__all__ = ["ClassInfo", "FunctionInfo", "ImportRef", "LanguageParser", "ParseResult", "all_parsers", "get_parser"]
