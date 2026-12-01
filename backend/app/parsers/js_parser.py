"""JavaScript / TypeScript adapter built on Tree-sitter (full support)."""
from __future__ import annotations

from .base import ClassInfo, FunctionInfo, ImportRef, LanguageParser, ParseResult, register

try:  # tree-sitter is a declared dependency, but degrade gracefully if it is missing
    import tree_sitter_javascript as _tsjs
    import tree_sitter_typescript as _tsts
    from tree_sitter import Language, Parser

    _LANGS = {
        "javascript": Language(_tsjs.language()),
        "typescript": Language(_tsts.language_typescript()),
        "tsx": Language(_tsts.language_tsx()),
    }
    AVAILABLE = True
except Exception:  # pragma: no cover - exercised only when tree-sitter is absent
    _LANGS = {}
    AVAILABLE = False

_FUNC_TYPES = {
    "function_declaration", "generator_function_declaration", "function_expression", "function",
    "generator_function", "arrow_function", "method_definition",
}
_CLASS_TYPES = {"class_declaration": "class", "abstract_class_declaration": "class", "class": "class"}
_TYPE_DECLS = {"interface_declaration": "interface", "enum_declaration": "enum", "type_alias_declaration": "type"}
_DECISIONS = {
    "if_statement", "for_statement", "for_in_statement", "while_statement", "do_statement",
    "catch_clause", "ternary_expression", "switch_case",
}
_LOGICAL = {"&&", "||", "??"}


def _text(src: bytes, node) -> str:  # type: ignore[no-untyped-def]
    return src[node.start_byte : node.end_byte].decode("utf-8", "replace")


def _string_value(src: bytes, node) -> str | None:  # type: ignore[no-untyped-def]
    if node is None or node.type not in {"string", "template_string"}:
        return None
    raw = _text(src, node)
    if node.type == "template_string" and "${" in raw:
        return None
    return raw[1:-1] if len(raw) >= 2 else None


class _JsLikeParser(LanguageParser):
    grammar_for_ext = {".js": "javascript", ".jsx": "javascript", ".mjs": "javascript", ".cjs": "javascript",
                       ".ts": "typescript", ".mts": "typescript", ".cts": "typescript", ".tsx": "tsx"}
    support = "full"
    features = ("imports", "functions", "classes", "complexity")

    def parse(self, source: str, path: str) -> ParseResult:
        res = ParseResult(parser="tree-sitter")
        if not AVAILABLE:
            res.ok = False
            res.error = "tree-sitter is not installed; install backend requirements."
            return res
        ext = "." + path.rsplit(".", 1)[-1].lower() if "." in path else ""
        grammar = self.grammar_for_ext.get(ext, "typescript" if self.language == "TypeScript" else "javascript")
        parser = Parser(_LANGS[grammar])
        src = source.encode("utf-8", "replace")
        tree = parser.parse(src)
        if tree.root_node.has_error:
            res.ok = False
            res.error = "Syntax errors detected; results may be partial."
        self._walk(tree, src, res)
        return res

    # --- traversal -----------------------------------------------------------------
    def _walk(self, tree, src: bytes, res: ParseResult) -> None:  # type: ignore[no-untyped-def]
        cursor = tree.walk()
        frames: list[dict] = []  # open function frames
        class_stack: list[tuple[ClassInfo, int]] = []
        visited = False
        while True:
            node = cursor.node
            if not visited:
                self._enter(node, src, res, frames, class_stack)
                if cursor.goto_first_child():
                    continue
                visited = True
            node = cursor.node
            self._exit(node, res, frames, class_stack)
            if cursor.goto_next_sibling():
                visited = False
            elif cursor.goto_parent():
                visited = True
            else:
                break

    def _enter(self, node, src, res, frames, class_stack) -> None:  # type: ignore[no-untyped-def]
        t = node.type
        if t == "import_statement" or (t == "export_statement" and node.child_by_field_name("source")):
            s = _string_value(src, node.child_by_field_name("source"))
            if s:
                res.imports.append(ImportRef(raw=s, line=node.start_point[0] + 1,
                                             kind="static" if t == "import_statement" else "reexport"))
        elif t == "import_require_clause":
            for ch in node.children:
                s = _string_value(src, ch)
                if s:
                    res.imports.append(ImportRef(raw=s, line=node.start_point[0] + 1))
        elif t == "call_expression":
            fn = node.child_by_field_name("function")
            args = node.child_by_field_name("arguments")
            if fn is not None and args is not None and args.named_child_count >= 1:
                is_require = fn.type == "identifier" and _text(src, fn) == "require"
                is_dynamic = fn.type == "import"
                if is_require or is_dynamic:
                    s = _string_value(src, args.named_children[0])
                    if s:
                        res.imports.append(ImportRef(raw=s, line=node.start_point[0] + 1,
                                                     kind="dynamic" if is_dynamic else "static"))
        if node.is_named and (t in _CLASS_TYPES or t in _TYPE_DECLS):
            name_node = node.child_by_field_name("name")
            info = ClassInfo(name=_text(src, name_node) if name_node else "<anonymous>",
                             line=node.start_point[0] + 1, kind=_CLASS_TYPES.get(t) or _TYPE_DECLS[t])
            res.classes.append(info)
            class_stack.append((info, node.end_byte))
        if node.is_named and t in _FUNC_TYPES:
            parent_class = class_stack[-1][0].name if class_stack and t == "method_definition" else None
            frames.append({
                "name": self._func_name(node, src), "line": node.start_point[0] + 1,
                "end": node.end_point[0] + 1, "cc": 1,
                "kind": "method" if t == "method_definition" else ("arrow" if t == "arrow_function" else "function"),
                "parent": parent_class, "node_id": node.id,
            })
            if parent_class and class_stack:
                class_stack[-1][0].methods += 1
        elif frames:
            if t in _DECISIONS:
                frames[-1]["cc"] += 1
            elif t == "binary_expression":
                op = node.child_by_field_name("operator")
                if op is not None and op.type in _LOGICAL:
                    frames[-1]["cc"] += 1

    def _exit(self, node, res, frames, class_stack) -> None:  # type: ignore[no-untyped-def]
        if frames and frames[-1]["node_id"] == node.id:
            f = frames.pop()
            res.functions.append(FunctionInfo(name=f["name"], line=f["line"], end_line=f["end"],
                                              complexity=f["cc"], kind=f["kind"], parent=f["parent"]))
        if (class_stack and node.is_named and node.type in (_CLASS_TYPES.keys() | _TYPE_DECLS.keys())
                and class_stack[-1][1] == node.end_byte):
            class_stack.pop()

    @staticmethod
    def _func_name(node, src: bytes) -> str:  # type: ignore[no-untyped-def]
        name = node.child_by_field_name("name")
        if name is not None:
            return _text(src, name)
        parent = node.parent
        if parent is not None:
            for field_name in ("name", "key", "left"):
                if parent.type in {"variable_declarator", "pair", "assignment_expression", "public_field_definition",
                                   "field_definition"}:
                    target = parent.child_by_field_name(field_name)
                    if target is not None:
                        return _text(src, target)[:80]
        return "<anonymous>"


@register
class JavaScriptParser(_JsLikeParser):
    language = "JavaScript"
    extensions = (".js", ".jsx", ".mjs", ".cjs")
    notes = "Tree-sitter grammar (JSX supported). Webpack/Vite aliases are resolved only via tsconfig/jsconfig paths."


@register
class TypeScriptParser(_JsLikeParser):
    language = "TypeScript"
    extensions = (".ts", ".tsx", ".mts", ".cts")
    notes = "Tree-sitter grammar (TSX supported). Path aliases are read from tsconfig.json 'paths'/'baseUrl'."
