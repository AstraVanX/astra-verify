"""Find checks, prepare a review plan or interpret a local Astra Verify report."""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "assets/catalog.json"


def load(path: Path):
    if path.stat().st_size > 8 * 1024 * 1024:
        raise ValueError("input too large")
    return json.loads(path.read_text(encoding="utf-8-sig"))


def matching_ids(report: dict, index: dict) -> set[str]:
    if (
        not isinstance(report, dict)
        or report.get("kind") != "astra-inspection"
        or type(report.get("schema")) is not int
        or report.get("schema") != 1
        or not isinstance(report.get("views"), list)
        or not report["views"]
    ):
        raise ValueError("expected an Astra Verify report")
    ids = set()
    for view in report["views"]:
        if not isinstance(view, dict) or not isinstance(view.get("findings"), list):
            raise ValueError("missing findings")
        for finding in view["findings"]:
            if not isinstance(finding, dict):
                raise ValueError("invalid finding")
            item = index.get(finding.get("id"))
            if not item or not item.get("signal") or finding.get("signal") != item["signal"]:
                raise ValueError("unexpected check or signal")
            ids.add(item["id"])
    return ids


def tokens(value, stops):
    """Short symptom terms plus overlapping CJK pairs; no requests or models."""
    terms = {}
    for part in re.findall(r"av-\d{3}|[a-z0-9]+|[\u3400-\u9fff]+", value.lower()[:400]):
        if part in stops:
            continue
        terms[part] = 3
        if len(part) > 2 and "\u3400" <= part[0] <= "\u9fff":
            for i in range(len(part) - 1):
                pair = part[i : i + 2]
                if pair not in {
                    "这个",
                    "那个",
                    "我们",
                    "就是",
                    "应该",
                    "然后",
                    "怎么",
                    "什么",
                    "一下",
                    "自己",
                    "刚刚",
                }:
                    terms.setdefault(pair, 1)
    return terms


def score(item, terms, related):
    if not terms:
        return 0
    title = " ".join([item["id"], item["en"][0], item["zh"][0], item.get("hints", "")]).lower()
    body = " ".join([item["en"][1], item["zh"][1], item.get("signal", "")]).lower()
    points = 0
    hits = 0
    literal = 0
    for word, weight in terms.items():
        if word in title:
            points += 8 * weight
            literal += 1
        elif word in body:
            points += 4 * weight
            literal += 1
        elif any(
            word in group and any(alt in title + " " + body for alt in group)
            for group in related.values()
        ):
            points += weight
        else:
            continue
        hits += 1
    if not hits or (not literal and len(terms) > 2):
        return -1
    return points


def choose(data, args):
    index = {x["id"]: x for x in data["checks"]}
    allowed = set(index)
    ordered = {}
    if args.plan:
        for plan in args.plan:
            for ident in data["playbooks"][plan]["ids"]:
                ordered.setdefault(ident, len(ordered))
        allowed.intersection_update(ordered)
    if args.id:
        targets = set()
        for raw in args.id:
            match = re.fullmatch(r"(?:AV-)?(\d{1,3})", raw.upper())
            if not match:
                raise ValueError("invalid ID")
            targets.add(f"AV-{int(match[1]):03}")
        if not targets.issubset(index):
            raise ValueError("unknown ID")
        allowed.intersection_update(targets)
    if args.report:
        allowed.intersection_update(matching_ids(load(args.report), index))
    words = tokens(" ".join(args.words), data["stopWords"])
    if args.words and not words:
        return [], 0
    if not (words or ordered):
        ordered = {ident: i for i, ident in enumerate(data["featured"])}
    matches = []
    for item in data["checks"]:
        if item["id"] not in allowed:
            continue
        if args.topic and item["topic"] not in args.topic:
            continue
        if args.method and item["method"] not in args.method:
            continue
        if args.signals and "signal" not in item:
            continue
        rank = score(item, words, data["related"])
        if rank >= 0:
            matches.append((-rank, ordered.get(item["id"], len(ordered)), item["id"], item))
    matches.sort()
    if len(words) > 1 and matches:
        best = -matches[0][0]
        matches = [m for m in matches if -m[0] >= 0.32 * best]
    limit = args.limit
    if not limit and not (args.all or args.id or args.report or args.plan):
        limit = 12
    return [x[-1] for x in matches[:limit]], len(matches)


def main(argv=None):
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    data = load(DATA)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "words", nargs="*", help="rank a symptom or short phrase in English or Chinese"
    )
    parser.add_argument("--lang", choices=("en", "zh"), default="en")
    parser.add_argument("--topic", choices=data["topics"], action="append")
    parser.add_argument("--method", choices=data["methods"], action="append")
    parser.add_argument("--plan", choices=data["playbooks"], action="append")
    parser.add_argument("--id", action="append", metavar="AV-NNN")
    parser.add_argument("--report", type=Path, help="local inspection JSON")
    parser.add_argument("--list", action="store_true", help="show topic, method and plan names")
    parser.add_argument("--signals", action="store_true", help="only items with a browser signal")
    parser.add_argument("--format", choices=("text", "json", "markdown"), default="text")
    size = parser.add_mutually_exclusive_group()
    size.add_argument("--all", action="store_true", help="include every match")
    size.add_argument("--limit", type=int, help="maximum matches (default 12 for a search)")
    args = parser.parse_args(argv)
    zh = args.lang == "zh"
    ix = int(zh)
    if args.list:
        for key in ("playbooks", "topics", "methods"):
            print(key)
            for k, value in data[key].items():
                label = value["name"] if key == "playbooks" else value
                print(" ", k, label[ix])
        return 0
    if args.limit is not None and args.limit <= 0:
        parser.error("limit must be positive")
    try:
        chosen, total = choose(data, args)
    except (ValueError, OSError, TypeError, RecursionError):
        parser.error("check the ID or use a valid UTF-8 Astra Verify inspection JSON file")
    if args.format == "json":
        payload = {
            "version": data["version"],
            "total": total,
            "shown": len(chosen),
            "checks": chosen,
        }
        print(json.dumps(payload, ensure_ascii=False, indent=2))
    else:
        md = args.format == "markdown"
        heading = "网站检查计划" if zh else "Website review plan"
        print(("# " if md else "") + heading + f" ({len(chosen)}/{total})")
        print(
            "尚未执行。请记录版本、环境和实测结果。"
            if zh
            else "Unrun checks. Record the build, environment and observed outcomes."
        )
        if args.plan:
            labels = [data["playbooks"][key]["name"][ix] for key in dict.fromkeys(args.plan)]
            print(" · ".join(labels))
            if md and set(args.plan).intersection({"launch", "live"}):
                fields = (
                    ["访客路径与实际结果", "阻止上线或需要立即处理的问题", "还缺哪些证据", "剩余风险与恢复步骤"]
                    if zh
                    else ["Visitor path and actual result", "Release blockers", "Missing evidence",
                          "Remaining risks and recovery steps"]
                )
                print()
                for field in fields:
                    print("- " + field + " ______")
        for item in chosen:
            head, body = item[args.lang]
            method = data["methods"][item["method"]][ix]
            ident = item["id"]
            print(
                f"\n- [ ] **{ident} · {head}** ({method})"
                if md
                else f"\n{ident} · {head} · {method}"
            )
            print("  " + body)
            if item.get("signal"):
                print(("  相关信号 " if zh else "  Related signal ") + item["signal"])
                print("  " + data["signals"][item["signal"]][ix])
        if not total and args.report:
            print(
                "没有匹配的信号。仍需查看离线结果和实测流程。"
                if zh
                else "No matching signal. Review offline results and exercise the actual workflow."
            )
        elif not total:
            print(
                "没有匹配项。试试“菜单 图标”或用 --list 查专项计划。"
                if zh
                else "No matches. Try menu tap or use --list to find a plan."
            )
    return 0 if total else 1


if __name__ == "__main__":
    raise SystemExit(main())
