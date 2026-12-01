from app.parsers import all_parsers, get_parser


def test_registry_has_expected_languages():
    assert {"Python", "JavaScript", "TypeScript", "Java", "C", "C++", "Go", "Rust"} <= set(all_parsers())
    assert all_parsers()["Python"].support == "full"
    assert all_parsers()["Go"].support == "basic"


def test_python_parser():
    res = get_parser("Python").parse('''"""Module doc."""
import os, a.b
from . import x
from ..pkg import y as z


def f(a):
    """Doc."""
    if a and a > 1:
        return [i for i in a if i]
    return 0


class K:
    def m(self):
        pass
''', "x.py")
    assert res.ok
    assert [(i.raw, i.level) for i in res.imports] == [("os", 0), ("a.b", 0), ("", 1), ("pkg", 2)]
    f = next(fn for fn in res.functions if fn.name == "f")
    assert f.complexity == 5 and f.documented
    m = next(fn for fn in res.functions if fn.name == "m")
    assert m.kind == "method" and m.parent == "K"
    assert res.classes[0].name == "K" and res.classes[0].methods == 1
    assert 1 in res.comment_lines and 8 in res.comment_lines


def test_python_syntax_error_is_reported_not_raised():
    res = get_parser("Python").parse("def broken(:\n", "bad.py")
    assert not res.ok and res.error


def test_typescript_parser():
    res = get_parser("TypeScript").parse('''import { a } from "./a";
import type { B } from '@/b';
export * from './c';
const x = require('./d');
const lazy = () => import('./e');
export class Foo { bar(x: number) { if (x > 1 && x < 3) { return 1 } return x ? 2 : 3 } }
interface I {}
function top() {}
''', "x.ts")
    assert [(i.raw, i.kind) for i in res.imports] == [("./a", "static"), ("@/b", "static"), ("./c", "reexport"), ("./d", "static"), ("./e", "dynamic")]
    bar = next(f for f in res.functions if f.name == "bar")
    assert bar.complexity == 4 and bar.parent == "Foo"
    assert {f.name for f in res.functions} == {"lazy", "bar", "top"}
    assert [(c.name, c.kind) for c in res.classes] == [("Foo", "class"), ("I", "interface")]


def test_tsx_and_jsx_parse():
    assert get_parser("TypeScript").parse("export const A = () => <div onClick={() => 1} />;", "a.tsx").ok
    assert get_parser("JavaScript").parse("export const A = () => <div />;", "a.jsx").ok


def test_js_syntax_errors_flagged():
    res = get_parser("JavaScript").parse("function (", "bad.js")
    assert not res.ok


def test_go_rust_java_c_adapters():
    go = get_parser("Go").parse('package m\nimport (\n "fmt"\n u "ex.com/m/util"\n)\ntype S struct{}\nfunc (s *S) Run(x int) int { if x > 1 && x < 5 { return 1 }; return 0 }\n', "m.go")
    assert [i.raw for i in go.imports] == ["fmt", "ex.com/m/util"]
    assert go.functions[0].name == "Run" and go.functions[0].complexity == 3
    rs = get_parser("Rust").parse("use crate::a::b;\nmod util;\nstruct P { x: i32 }\nfn run(x: i32) -> i32 { match x { 1 => 2, _ => 3 } }\n", "main.rs")
    assert {(i.raw, i.kind) for i in rs.imports} == {("crate::a::b", "use"), ("util", "mod")}
    assert rs.functions[0].complexity == 3
    java = get_parser("Java").parse("import java.util.List;\npublic class M {\n public void a(int x) { if (x > 0 || x < -1) { } }\n}\n", "M.java")
    assert java.imports[0].raw == "java.util.List" and java.functions[0].complexity == 3 and java.classes[0].name == "M"
    c = get_parser("C").parse('#include <stdio.h>\n#include "u.h"\nint add(int a) { if (a) { return 1; } return 0; }\n', "m.c")
    assert [(i.raw, i.names) for i in c.imports] == [("stdio.h", ["system"]), ("u.h", ["local"])]
    assert c.functions[0].name == "add"


def test_comments_and_strings_do_not_create_false_matches():
    go = get_parser("Go").parse('package m\n// import "fake/comment"\nfunc a() { s := "if for case"; _ = s }\n', "m.go")
    assert go.imports == [] and go.functions[0].complexity == 1
