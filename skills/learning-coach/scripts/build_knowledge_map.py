"""Render the two tables in 知识体系.md as a self-contained, offline map."""

import argparse
from graphlib import CycleError, TopologicalSorter
import json
from pathlib import Path
import re
from urllib.parse import quote, unquote

TEMPLATE = Path(__file__).resolve().parents[1] / "assets" / "knowledge-map.html"
MARKER = '<meta name="generator" content="learning-coach">'
COLUMNS = {"知识点": ["编号", "分支", "知识点", "核心问题"],
           "知识关系": ["起点", "关系", "终点", "说明"]}


def tables(lines):
    """Read the two designated tables, preserving escaped pipes in cell text."""
    section = None
    result = {}
    for number, line in enumerate(lines, 1):
        line = line.strip()
        if line.startswith("#"):
            section = line[3:] if line.startswith("## ") else None
            if section in COLUMNS:
                if section in result:
                    raise ValueError(f"第 {number} 行重复出现「{section}」")
                result[section] = []
        elif section in COLUMNS and "|" in line:
            row = [s.strip() for s in re.split(r"(?<!\\)\|", line[1:-1])]
            row = [s.replace(r"\|", "|") for s in row]
            if not line.startswith("|") or not line.endswith("|") or len(row) != 4 or not all(row):
                raise ValueError(f"第 {number} 行需要四个非空单元格，首尾保留竖线")
            result[section].append((number, row))
    for key, header in COLUMNS.items():
        rows = result.get(key, [])
        if (len(rows) < 2 or rows[0][1] != header or
                not all(re.fullmatch(r":?-{3,}:?", v) for v in rows[1][1])):
            raise ValueError(f"请检查「{key}」表头和分隔行，列名为 {' / '.join(header)}")
        result[key] = rows[2:]
    return result


def reference(value, folder, line):
    if "[" not in value and "]" not in value:
        return value, None
    match = re.fullmatch(r"\[([^\]]+)\]\(([^)]+)\)", value)
    if not match:
        raise ValueError(f"第 {line} 行的链接格式有误")
    label, url = match.groups()
    path, _, anchor = url.partition("#")
    path = unquote(path)
    if (path.startswith("/") or any(c in path for c in ":\\\r\n\0")
            or Path(path).suffix.lower() not in {".md", ".html", ".htm"}
            or not (folder / path).is_file()):
        raise ValueError(f"第 {line} 行请链接已有的本地 Markdown 或 HTML 文件，检查 {path!r}")
    return label, quote(path) + ("#" + quote(unquote(anchor)) if anchor else "")


def load_map(source):
    lines = source.read_text(encoding="utf-8-sig").splitlines()
    title = next((s[2:].strip() for s in lines if s.startswith("# ")), "")
    intro = []
    for line in lines:
        if line.startswith("## "):
            break
        if line.startswith("> "):
            intro.append(line[2:].strip())
    groups = tables(lines)
    if not title or not groups["知识点"]:
        raise ValueError("需要一级标题和至少一个知识点")
    nodes = {}
    for line, (key, branch, name, question) in groups["知识点"]:
        if not re.fullmatch(r"[\w.-]+", key) or key in nodes:
            raise ValueError(f"第 {line} 行的编号 {key} 无效或重复")
        name, link = reference(name, source.parent, line)
        nodes[key] = dict(id=key, branch=branch, name=name, question=question, link=link)

    edges, dependencies = [], TopologicalSorter()
    for line, (start, kind, target, reason) in groups["知识关系"]:
        end, link = reference(target, source.parent, line)
        if start not in nodes or (not link and (end not in nodes or start == end)):
            raise ValueError(f"第 {line} 行请核对关系两端的编号 {start} → {end}")
        if kind == "依赖" and not link:
            dependencies.add(start, end)
        edges.append(dict(start=start, kind=kind, end=end, reason=reason, link=link))
    try:
        dependencies.prepare()
    except CycleError as exc:
        raise ValueError("请核对循环依赖 " + " → ".join(reversed(exc.args[1]))) from exc
    return dict(title=title, scope=" ".join(intro), source=quote(source.name),
                nodes=list(nodes.values()), edges=edges)


def build(source, *, link_source=True):
    data = load_map(source)
    if not link_source:
        data["source"] = None
    output = source.with_name("知识地图.html")
    if output.is_symlink() or (output.exists() and MARKER not in output.read_text(encoding="utf-8-sig")):
        raise ValueError(f"保留原有文件 {output}，请先核对内容")
    template = TEMPLATE.read_text(encoding="utf-8")
    payload = json.dumps(data, ensure_ascii=False).replace("<", r"\u003c")
    page = template.replace("<!--MAP_DATA-->", payload)
    output.write_bytes(page.encode("utf-8"))
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="知识体系.md 的路径")
    parser.add_argument("--no-source-link", action="store_true", help="只交付 HTML 时隐藏原文链接")
    args = parser.parse_args()
    try:
        print(build(args.source, link_source=not args.no_source_link))
    except (OSError, ValueError) as problem:
        parser.error(str(problem))
