# Adding a language

1. Create `backend/app/parsers/<lang>_parser.py`:

```python
from .base import ImportRef, FunctionInfo, ClassInfo, LanguageParser, ParseResult, register

@register
class KotlinParser(LanguageParser):
    language = "Kotlin"            # must match the name in services/languages.py EXT_MAP
    extensions = (".kt", ".kts")
    support = "basic"              # "full" only with a real syntax tree
    features = ("imports", "functions", "classes")
    notes = "Regex-based; ..."

    def parse(self, source: str, path: str) -> ParseResult:
        res = ParseResult(parser="regex")
        # fill res.imports / res.functions / res.classes
        return res
```
2. Import the module in `backend/app/parsers/__init__.py`.
3. Add the extension to `EXT_MAP` (and comment syntax to `COMMENT_SYNTAX`) in `services/languages.py` if missing.
4. To get dependency edges, add a resolver `resolve_<lang>(ctx, file, ref) -> Resolution` in `graph/resolvers.py`, register it in `RESOLVERS`, and add the language to `SOURCE_LANGS` in `graph/builder.py` and `services/insights.py`. Mark edges `verified` only if the mapping is deterministic.
5. Add tests in `backend/tests/test_parsers.py` and, if possible, a file to `examples/polyglot-demo`.

The docs page and `/api/languages` pick up the new adapter automatically.
