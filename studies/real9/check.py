"""S39 同作者核查。Python 3.10+ 标准库，借用相邻 fieldrange9 的只读计算模块。"""
import csv
from pathlib import Path
import sys
sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/"fieldrange9"))
import infer as base


def dump(name, data):
    with (HERE / name).open("w",encoding="utf-8-sig",newline="") as out:
        writer = csv.DictWriter(out,fieldnames=list(data[0]))
        writer.writeheader()
        writer.writerows(data)


def projections():
    # An upper bound on support is enough to test the least favorable Mika profiles.
    # 0 denotes omitting the weapon term (conservative floor, not a UI observation).
    def support_values(name,g,wmax):
        return {base.displayed(name,g,base.flat_at_85(name,w,b)) // 10
                for w in range(wmax+1) for b in range(1,51)}
    for cap in (40,50):
        for sg in ("777","877"):
            a = support_values("Ako",sg,50)
            h = support_values("Himari",sg,cap)
            ss = sorted({i+j for i in a for j in h})
            for mg in ("777","877"):
                for desc,kinds,bp in (("全部",base.ALL,0),("金额±0.5%",base.ALL,50),("飘字与掉血相等",base.DIRECT,0)):
                    rows = base.rows(classes=kinds)
                    (lo,hi),_,_ = base.fit(rows,mg,bp=bp)
                    fits = []
                    for w in range(40,51):
                        for b in range(1,51):
                            flat = base.flat_at_85("Mika",w,b)
                            eligible = [s for s in ss if lo<=flat+s<=hi]
                            if eligible:
                                fits.append((w,b,base.displayed("Mika",mg,flat),eligible[0],eligible[-1]))
                    assert fits
                    yield dict(日鞠专武假设上限=cap,后援各自装备=sg,未花装备=mg,采用窗口=desc,
                               窗数=len(rows),含支援攻击下界=lo,含支援攻击上界=hi,
                               亚子支援上限=max(a),日鞠支援上限=max(h),合计支援上限=ss[-1],
                               未花专武羁绊可行组合数=len(fits),
                               最低专武=min(t[0] for t in fits),最低羁绊=min(t[1] for t in fits),
                               未花面板下界=min(t[2] for t in fits),未花面板上界=max(t[2] for t in fits),
                               可行支援下界=min(t[3] for t in fits),可行支援上界=max(t[4] for t in fits),
                               可行专武与最低羁绊=" / ".join(f"{w}级≥{min(t[1] for t in fits if t[0]==w)}"
                                                    for w in sorted({t[0] for t in fits})))


if __name__ == "__main__":
    with (HERE/"sources.csv").open(encoding="utf-8-sig") as f:
        src = list(csv.DictReader(f))
    assert len(src)==13 and len({s["BV号"] for s in src})==13
    assert all(s["链接"].startswith("https://www.bilibili.com/video/"+s["BV号"]+"/") and len(s["BV号"])==12 for s in src)
    assert base.DATA["video"]=="BV13vwJeBEt4" and sorted(base.DATA["totals"])==sorted([6120685,685308,124780,48309,0,20918])
    assert sum(base.DATA["totals"])==sum([256573,2385173,4021282,280361,0,56611])==7_000_000
    data = list(projections())
    assert len(data)==24
    dump("profiles.csv", data)
    print("核过 13 条投稿索引和两份 700 万结算，写入 24 行条件推算。")
