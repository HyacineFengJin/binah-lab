"""Compare every original numeric field with the offline skill table."""

import argparse
import hashlib
import json
import re
from pathlib import Path

from extract import HERE, convert, params


def facts(node):
    """Language-independent fields, including nested effects and conditions."""
    skip = {"Name", "Desc", "Parameters", "Icon", "GroupLabel", "StackLabel"}
    if isinstance(node, dict):
        return {k: facts(v) for k, v in node.items() if k not in skip}
    if isinstance(node, list):
        return [facts(v) for v in node]
    return node


def verify_skill(raw, cooked, checks):
    checks[0] += 1
    assert cooked["Trigger"]["kind"]
    for name, value in raw.items():
        if name in {"Icon", "Name", "Desc"}:
            continue
        if name == "FormChange":
            verify_skill(value, cooked[name], checks)
        elif name == "ExtraSkills":
            assert len(value) == len(cooked[name])
            for before, after in zip(value, cooked[name]):
                verify_skill(before, after, checks)
        elif name == "Parameters":
            assert cooked.get("Params", []) == [params(p) for p in value]
        elif name == "GroupLabel":
            assert cooked[name].keys() == value.keys()
            assert all(e.get("Group") is None or str(e["Group"]) in value for e in raw["Effects"])
        elif name == "Effects":
            assert len(cooked[name]) == len(value)
            for before, after in zip(value, cooked[name]):
                checks[1] += 1
                for field, original in before.items():
                    if field == "Icon":
                        assert original == after.get("Status")
                    elif field == "StackLabel":
                        assert len(original) == len(after[field])
                    else:
                        assert after[field] == original, (field, original, after[field])
                if "DurationByLevel" in after and "Duration" in before:
                    assert after["DurationByLevel"][-1] == before["Duration"]
                if before.get("Type") == "Damage" and "Scale" in before:
                    assert len(before["Scale"]) in {1, 5, 10}
        else:
            assert value == cooked[name], name


def read(path):
    blob = path.read_bytes()
    print(path.name, hashlib.sha256(blob).hexdigest())
    return json.loads(blob)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, nargs="?", default=HERE.parent / "research" / "students.json")
    parser.add_argument("--jp", type=Path, help="Optional matching Japanese snapshot")
    args = parser.parse_args()
    source = read(args.source)
    text = (HERE / "skills.json").read_text(encoding="utf-8")
    table = json.loads(text)
    assert len(source) == len(table) == 286
    assert convert(source) == table
    assert not re.search(r'[<>]|"(?:Desc|Name|Icon|Parameters)"|\.webp|&[a-z]+;|https?:', text)
    checks = [0, 0]
    for uid, student in source.items():
        assert table[uid].keys() == student["Skills"].keys()
        for slot, skill in student["Skills"].items():
            verify_skill(skill, table[uid][slot], checks)
    assert checks == [1737, 2315]
    print(f"核对 {len(table)} 人、{checks[0]} 个技能与形态、{checks[1]} 条效果，原始数值与嵌套条件一致。")
    if args.jp:
        jp = read(args.jp)
        assert source.keys() == jp.keys()
        for uid, student in source.items():
            assert facts(student["Skills"]) == facts(jp[uid]["Skills"]), uid
        print("英文与日文快照的技能结构和数值一致。此检查不含本地化参数与文案。")


if __name__ == "__main__":
    main()
