"""将四条投稿的文字练度换到同一张属性表。未报的等级、武器与装备必须另列假设。"""
import csv
import json
from pathlib import Path
from importlib.util import spec_from_file_location, module_from_spec

HERE = Path(__file__).resolve().parent
spec = spec_from_file_location("snapshot_math", HERE.parent / "panel7" / "audit.py")
source = module_from_spec(spec)
spec.loader.exec_module(source)
DB = source.S
source.DB["gear"].update(json.loads((HERE / "extra-gear.json").read_text()))
names = {c["name"]: n for n, c in DB.items()}
with (HERE / "panels.csv").open(encoding="utf-8-sig", newline="") as fp:
    input_rows = list(csv.DictReader(fp))
assert len(input_rows) == 24 and all(None not in row and None not in row.values() for row in input_rows)
assert all(not row["实拍攻击"] for row in input_rows)
JP = {"L7Luf769ksI","sRxGQPkIZ5s"}
KR = "qUtSGjCtnqw"
CN = "BV1284y1S7Mk"

def save(name, rows):
    with (HERE / name).open("w", encoding="utf-8-sig", newline="") as fp:
        csv.writer(fp).writerows(rows)

def calc(row):
    # 静态成长、装备、羁绊数据来自快照。覆盖夜明那局的个人输入。
    zh, src = row["学生"], row["片源"]
    key = names[zh]
    actor = DB[key]
    actor["stars"] = int(row["星级"] or 5)
    actor["level"] = int(row["等级"] or 85)
    gear = row["装备阶"][1:] or "777"
    if row["专武等级"]:
        weapon = int(row["专武等级"])
    else:
        weapon = {1:30, 2:40, 3:50}[int(row["专武星"] or 3)]
    cap = 20 if actor["stars"]==3 else 50
    bonds = [int(row["羁绊"])] if row["羁绊"] else list(range(1,cap+1))
    bunnies = [1,50] if zh == "茜" else [1]
    def at(wpn, bond, alt):
        return source.calc(key, tiers=gear, weapon=wpn, bond=bond, bunny=alt)[0][-1]
    attack = [at(weapon,x,y) for x in bonds for y in bunnies]
    note = {
        KR:"另假设装备满级，未报羁绊取区间",
        CN:"另假设五星满级、专武练至对应上限、装备满级，未花和真纪按全满试算",
    }.get(src,"另假设专武练至对应上限、装备满级，未报羁绊取区间")
    rows.append([src,zh,row["技能EX普通强化子技能"] or "试MMMM",actor["level"],actor["stars"],"T"+gear,weapon,
                 bonds[0] if len(bonds)==1 else f"1-{cap}","1-50" if zh=="茜" else "",min(attack),max(attack),note])
    if zh in ("亚子","日鞠"):
        support.setdefault(src,{})[zh] = attack
    if zh=="未花":
        assert len(attack)==1
        if src==KR:
            assert attack[0]==5669
        first = 50 if src==KR else 40
        for wpn in range(first,weapon+1):
            mika.append([src,bonds[0],wpn,at(wpn,bonds[0],1)])
    if zh=="真纪" and src==KR:
        assert attack==[4903]

rows = [["片源","学生","技能声明或假设","等级","星级","按满级装备","按专武等级","本体羁绊","兔女郎茜羁绊","最低攻击","最高攻击","说明"]]
mika = [["片源","羁绊","试算专武等级","同表T777攻击"]]
support = {}
for r in input_rows:
    if r["片源"]==CN and r["学生"] in ("忧","茜"):
        continue
    calc(r)
save("bands.csv", rows)
save("mika.csv", mika)
pairs = [["片源","亚子羁绊","日鞠羁绊","亚子攻击","日鞠攻击","试算攻击支援"]]
for src, actors in support.items():
    possible = set()
    for i, a in enumerate(actors["亚子"],1):
        for j,h in enumerate(actors["日鞠"],1):
            total = a//10 + h//10
            pairs.append([src,i,j,a,h,total])
            possible.add(total)
    print(src,min(possible),max(possible),len(possible),"个不同支援整数")
    assert len(possible)==max(possible)-min(possible)+1
assert len(pairs)==10001
assert len(rows)==23 and len(mika)==35
save("support.csv",pairs)
