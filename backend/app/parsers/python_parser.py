"""Python adapter built on the standard-library ``ast`` module (full support)."""
from __future__ import annotations

import ast

from .base import ClassInfo, FunctionInfo, ImportRef, LanguageParser, ParseResult, register

_FUNC = (ast.FunctionDef, ast.AsyncFunctionDef)
_MATCH_CASE = getattr(ast, "match_case", None)


def _complexity(fn: ast.AST) -> int:
    c = 1
    stack = list(ast.iter_child_nodes(fn))
    while stack:
        n = stack.pop()
        if isinstance(n, (*_FUNC, ast.Lambda, ast.ClassDef)):
            continue
        if isinstance(n, (ast.If, ast.For, ast.AsyncFor, ast.While, ast.ExceptHandler, ast.IfExp)):
            c += 1
        elif isinstance(n, ast.BoolOp):
            c += len(n.values) - 1
        elif isinstance(n, ast.comprehension):
            c += 1 + len(n.ifs)
        elif _MATCH_CASE is not None and isinstance(n, _MATCH_CASE):
            c += 1
        stack.extend(ast.iter_child_nodes(n))
    return c


@register
class PythonParser(LanguageParser):
    language = "Python"
    extensions = (".py", ".pyi")
    support = "full"
    features = ("imports", "functions", "classes", "complexity", "docstrings")
    notes = "Uses Python's ast module. Dynamic imports (importlib, __import__) are not resolved."

    def parse(self, source: str, path: str) -> ParseResult:
        res = ParseResult(parser="python-ast")
        try:
            tree = ast.parse(source)
        except (SyntaxError, ValueError, RecursionError) as exc:
            res.ok = False
            res.error = f"Python syntax error: {exc}"[:200]
            return res

        def doc_lines(node: ast.AST) -> bool:
            body = getattr(node, "body", None)
            if body and isinstance(body[0], ast.Expr):
                v = body[0].value
                if isinstance(v, ast.Constant) and isinstance(v.value, str):
                    start, end = body[0].lineno, getattr(body[0], "end_lineno", body[0].lineno)
                    res.comment_lines.update(range(start, end + 1))
                    return True
            return False

        doc_lines(tree)

        def visit(node: ast.AST, cls: str | None) -> None:
            for child in ast.iter_child_nodes(node):
                if isinstance(child, ast.Import):
                    for a in child.names:
                        res.imports.append(ImportRef(raw=a.name, line=child.lineno))
                elif isinstance(child, ast.ImportFrom):
                    res.imports.append(
                        ImportRef(
                            raw=child.module or "",
                            line=child.lineno,
                            level=child.level or 0,
                            names=[a.name for a in child.names if a.name != "*"],
                        )
                    )
                elif isinstance(child, _FUNC):
                    documented = doc_lines(child)
                    res.functions.append(
                        FunctionInfo(
                            name=child.name,
                            line=child.lineno,
                            end_line=getattr(child, "end_lineno", child.lineno),
                            complexity=_complexity(child),
                            kind="method" if cls else "function",
                            parent=cls,
                            documented=documented,
                        )
                    )
                    visit(child, None)
                    continue
                elif isinstance(child, ast.ClassDef):
                    doc_lines(child)
                    methods = sum(isinstance(b, _FUNC) for b in child.body)
                    res.classes.append(ClassInfo(name=child.name, line=child.lineno, methods=methods))
                    visit(child, child.name)
                    continue
                visit(child, cls)

        try:
            visit(tree, None)
        except RecursionError:
            res.ok = False
            res.error = "File too deeply nested for analysis (partial results)."
        return res
