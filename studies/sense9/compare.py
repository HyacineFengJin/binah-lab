"""Mika EX snapshot comparison. Python 3.10+, standard library, no network.
Read one fixed input snapshot. Compute shot envelopes with exact fractions,
then test intersection of necessary bounds under each hypothesis.
"""

import csv
import json
from dataclasses import dataclass
from fractions import Fraction as F
from functools import lru_cache
from itertools import combinations
from math import ceil
from pathlib import Path

HERE = Path(__file__).resolve().parent
SAMPLE = json.loads((HERE / "sample.json").read_text(encoding="utf-8"))
TOTAL = 7_000_000
S = F(1376, 2376) + F(1, 10)
NAME = {"hestia": "上神", "snow": "踏雪", "field": "S39", "city": "市街", "yumi": "佑米子","otogi":"恋结"}
HEALTH = {"live": "逐击", "first": "首击", "cast": "扣费", "early": "扣费至首击", "loose": "放宽首段归属"}
BUFF = {"live": "逐击", "first": "首击", "cast": "扣费", "offense": "首击锁我方", "armor": "首击锁降防"}


def nearest(v):
    return int(v + F(1, 2))


def label(q):
    return f"{float(q):.4f}"


def csvfile(file, rows):
    with (HERE / f"{file}.csv").open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=rows[0].keys())
        w.writeheader()
        w.writerows(rows)


def hp_mult(hp):
    return 1 + F(hp, TOTAL)


@dataclass(frozen=True)
class Hit:
    i: int
    video1: float
    t0: float
    hp0: int
    video2: float
    t1: float
    hp1: int
    amount: int | None
    quality: str
    tick: int
    state: str
    stored: int

    @property
    def hp(self):
        # Mixed: all other damage could be before or after the EX shot.
        return 1 if self.quality == "kill" else self.hp1 + (self.amount or 0), self.hp0

    @property
    def weight(self):
        return 10 if self.i == 11 else 1

    @property
    def strong(self):
        return self.quality == "both"


class Volley:
    def __init__(self, r, b):
        self.run = r["run"]
        self.serial = b["serial"]
        self.id = NAME[self.run] + "#" + str(self.serial)
        self.cfg = r
        self.shots = [Hit(i, *h) for i, h in enumerate(b["hits"], 1)]
        self.sample = [h for h in self.shots if h.amount is not None]
        self.first = self.shots[0]
        self.t0 = b["cast"][1]
        self.t1 = b["cast"][3]
        self.cast = b["castState"]
        self.cost = b["cost"]
        self.states = b["states"]
        self.cast_hp = (
            b["after"][2] if b["after"] else self.first.hp0,
            b["before"][2] if b["before"] else TOTAL,
        )
        self.flat = r["flat"]
        assert self.flat == nearest(F(100 * r["attack"], 100 + r["hat"])) + r["support"]
        assert len(self.shots) == 11 and len(self.sample) >= 2
        assert self.first.hp0 <= self.cast_hp[0] <= self.cast_hp[1]
        assert round(self.t0 * 30) < b["cost"] <= round(self.t1 * 30)
        for h in self.shots:
            assert h.hp0 > h.hp1 and h.hp[0] <= h.hp[1]
            assert (h.amount is None) == (h.quality == "mix")
            if h.strong:
                assert h.amount == h.hp0 - h.hp1
            if h.quality == "kill":
                assert h.hp1 == 0 and h.hp0 <= h.amount
            # Independent implementation must agree with extracted JS factors.
            assert abs(self.coeff(h) * 1_000_000 - h.stored) < 1

    def mask(self, h, mode):
        if mode == "live":
            return h.state
        if mode == "cast":
            return self.cast
        if mode == "first":
            return self.first.state
        assert mode in ("offense", "armor")

        def group(s, defense):
            return "".join(c for c in s if (c in "AM") == defense)

        frozen = mode == "armor"
        return group(self.first.state, frozen) + group(h.state, not frozen)

    def base(self, state):
        return self.raw_base(self.run, self.flat, self.cfg["hat"], self.cfg["crit"], state)

    @staticmethod
    @lru_cache(None)
    def raw_base(run, flat, hat, crit, state):
        assert not ("H" in state and "U" in state)
        attack_pct = (
            10000 + hat * 100 + 2660 + 1732 * (run == "city") + 10503 * ("H" in state) + 1613 * ("U" in state)
        )
        attack = nearest(F(flat * attack_pct, 10000))
        crit_pct = 10000 + 1732 * (run != "city") + 7336 * ("C" in state) + 3211 * ("F" in state)
        crit_bp = nearest(F(crit * crit_pct, 100)) - 8000
        armor = nearest(F(5000 * (10000 - 3489 * ("M" in state) - 3775 * ("A" in state)), 10000))
        type_bp = 24940 + 7010 * ("W" in state) + 2891 * ("N" in state)
        ground = F(8 if run == "city" else 11, 10)
        return (
            attack
            * F(154036, 200000)
            * ground
            * F(type_bp, 10000)
            * F(12426, 10000)
            * F(crit_bp, 10000)
            / (1 + F(armor * 6, 10000))
        )

    def coeff(self, h, buff="live"):
        return h.weight * self.base(self.mask(h, buff))

    def health(self, h, hp):
        if hp == "live":
            return h.hp
        if hp == "first":
            return self.first.hp
        if hp == "cast":
            return self.cast_hp
        if hp == "loose":
            bottom = self.first.hp0 if self.first.strong else self.first.hp1
            return bottom, self.cast_hp[1]
        assert hp == "early"
        return self.first.hp[0], self.cast_hp[1]

    def bounds(self, h, hp="live", buff="live", stable=S):
        a, b = self.health(h, hp)
        c = self.coeff(h, buff)
        return int(stable * c * hp_mult(a)), int(c * hp_mult(b))

    def misses(self, hp="live", buff="live", stable=S):
        return [h for h in self.sample if not inside(h.amount, self.bounds(h, hp, buff, stable))]

    def shared_hp(self, group, hp="first", buff="live", stable=S):
        # One integer HP simultaneously satisfying every shot of the volley.
        lo, hi = self.health(self.first, hp)
        a, b = intersection(
            [
                (
                    TOTAL * (h.amount / self.coeff(h, buff) - 1),
                    TOTAL * ((h.amount + 1) / (stable * self.coeff(h, buff)) - 1),
                    h,
                )
                for h in group
            ]
        )
        return max(lo, ceil(a[0])), min(hi, ceil(b[1]) - 1), a[2], b[2]

    def free_scale(self, group, buff="first", stable=S):
        # Allow any positive rescaling of this volley's coefficients. This
        # also allows any one fixed per-volley offensive/defensive multiplier.
        return intersection(
            [
                (
                    h.amount / (self.coeff(h, buff) * hp_mult(h.hp[1])),
                    (h.amount + 1) / (self.coeff(h, buff) * stable * hp_mult(h.hp[0])),
                    h,
                )
                for h in group
            ]
        )

    def block(self, start, end, mode="HP", strong=False):
        # Update only on the chosen segment indices. Compare integer HP ranges
        # on [start,end) against ALL its known amounts jointly.
        anchor = self.shots[start - 1]
        lo, hi = window = anchor.hp
        if strong and not anchor.strong:
            lo, hi = window = (anchor.hp1, anchor.hp0)
        for h in self.sample:
            if not start <= h.i < end or (strong and not h.strong):
                continue
            c = h.weight * self.base(h.state if mode == "HP" else anchor.state)
            lower = ceil(TOTAL * (h.amount / c - 1))
            upper = ceil(TOTAL * ((h.amount + 1) / (c * S) - 1)) - 1
            if mode == "攻防":
                if max(h.hp[0], lower) > min(h.hp[1], upper):
                    return False, False
            else:
                lo = max(lo, lower)
                hi = min(hi, upper)
        return lo <= hi, (lo, hi) == window

    def grouped(self, starts, mode="HP", strong=False):
        tested = [self.block(i, j, mode, strong) for i, j in zip(starts, starts[1:] + [12], strict=True)]
        return all(f for f, g in tested), all(g for f, g in tested)


def intersection(spans):
    return max(spans, key=lambda x: x[0]), min(spans, key=lambda x: x[1])


def inside(x, span):
    return span[0] <= x <= span[1]


V = [Volley(r, b) for r in SAMPLE["runs"] for b in r["volleys"]]


def cases():
    return [
        ("live", "live"),
        ("first", "live"),
        ("cast", "live"),
        ("early", "live"),
        ("loose", "live"),
        ("live", "first"),
        ("live", "cast"),
        ("live", "offense"),
        ("live", "armor"),
        ("first", "first"),
        ("cast", "cast"),
    ]


def summary():
    out = []
    for hp, buff in cases():
        bad = [(v, h) for v in V for h in v.misses(hp, buff)]
        full = {v.id for v in V if v.misses(hp, buff)}
        if hp != "live":
            joint = {v.id for v in V if not feasible(v.shared_hp(v.sample, hp, buff))}
            assert full == joint
        out.append(
            dict(
                血量=HEALTH[hp],
                攻防状态=BUFF[buff],
                冲突发数=len(full),
                冲突段数=len(bad),
                飘字血差相同段冲突=sum(h.strong for v, h in bad),
                **{f"{name}冲突段数": sum(v.run == key for v, h in bad) for key, name in NAME.items()},
                涉及发次=" ".join(v.id for v in V if v.id in full),
            )
        )
    return out


def feasible(x):
    return x[0] <= x[1]


def packets():
    table = []
    for v in V:
        for h in v.shots:
            r = dict(
                录像发数=v.id,
                段=h.i,
                视频秒=h.video2,
                窗前秒=h.t0,
                窗后秒=h.t1,
                模型秒=round(h.tick / 30, 3),
                窗前HP=h.hp0,
                窗后HP=h.hp1,
                金额=h.amount,
                证据=h.quality,
                扣费状态=v.cast,
                首段状态=v.first.state,
                本段状态=h.state,
            )
            for hp, buff, title in [
                ("live", "live", "逐项更新"),
                ("first", "live", "锁首段HP"),
                ("live", "first", "锁首段攻防"),
                ("first", "first", "两者锁首段"),
            ]:
                lo, hi = v.bounds(h, hp, buff)
                r[title + "下限"] = lo
                r[title + "上限"] = hi
                r[title + "冲突"] = None if not h.amount else int(not lo <= h.amount <= hi)
            table.append(r)
    return table


def amplitude():
    # Allow an arbitrary per-volley common scale. Given d=floor(K*c*r),
    # K must belong to [d/cHigh, (d+1)/(s*cLow)). No distribution assumed.
    out = []
    for mode in ("first", "offense", "armor"):
        for kind in ["全部", "排除纯血差", "飘字及血差吻合"]:
            for v in V:
                group = [
                    h
                    for h in v.sample
                    if kind == "全部" or (kind == "排除纯血差" and h.quality != "hp") or h.strong
                ]
                a, b = v.free_scale(group, mode)
                if a[0] < b[1]:
                    continue
                high, low = a[2], b[2]
                cap = ceil(b[1] * v.coeff(high, mode) * hp_mult(high.hp[1])) - 1
                assert cap < high.amount
                out.append(
                    dict(
                        录像发数=v.id,
                        比较组=kind,
                        锁定项={"first": "全部攻防", "offense": "仅我方", "armor": "仅降防"}[mode],
                        约束上限段=low.i,
                        金额甲=low.amount,
                        证据甲=low.quality,
                        冲突段=high.i,
                        金额乙=high.amount,
                        证据乙=high.quality,
                        给定甲时乙至多=cap,
                        超出=high.amount - cap,
                        倍率下限=label(a[0]),
                        倍率上限不含=label(b[1]),
                    )
                )
    return out


def hp_diagnostics():
    out = []
    for v in V:
        assert set(v.misses("early")) == set(v.misses("cast")) == set(v.misses("first"))
        for h in v.misses("early"):
            early = v.first.hp[0]
            upper = ceil(TOTAL * ((h.amount + 1) / (v.coeff(h) * S) - 1)) - 1
            threshold = (h.amount + 1) / (v.coeff(h) * hp_mult(early))
            lo = v.bounds(h, "early")[0]
            assert lo > h.amount and early > upper
            out.append(
                dict(
                    录像发数=v.id,
                    段=h.i,
                    证据=h.quality,
                    金额=h.amount,
                    逐击最低=v.bounds(h)[0],
                    逐击最高=v.bounds(h)[1],
                    扣费锁最低=v.bounds(h, "cast")[0],
                    首击锁最低=lo,
                    低于首击锁下限=lo - h.amount,
                    首击前HP下界=early,
                    该段允许锁定HP至多=upper,
                    放宽首段归属仍冲突=int(h in v.misses("loose")),
                    浮动下界需低于约百分比=f"{float(100 * threshold):.5f}",
                )
            )
    return out


def refresh_test():
    out = []
    for starts in [[1]] + [[1, i] for i in range(2, 12)] + [list(range(1, 12))]:
        failed = []
        robust = []
        for v in V:
            ok, sure = v.grouped(starts)
            if not ok:
                failed.append(v.id)
            if sure:
                robust.append(v.id)
        out.append(
            dict(
                重新读取HP的段=" ".join(map(str, starts)),
                满足发数=len(V) - len(failed),
                HP区间内任取均通过发数=len(robust),
                未通过发次=" ".join(failed),
            )
        )
    return out


def snow_control():
    import copy

    scenarios = []
    for atk, hat, crit in [(5859, 45, 241), (5657, 40, 239), (5519, 40, 239)]:
        for mode in ("live", "first", "cast"):
            total = 0
            bad = []
            for x in V:
                if x.run != "snow":
                    continue
                v = copy.copy(x)
                v.cfg = {**x.cfg, "attack": atk, "hat": hat, "crit": crit}
                v.flat = 790 + nearest(F(100 * atk, 100 + hat))
                total += len(v.sample)
                misses = v.misses(mode)
                if mode != "live":
                    assert bool(misses) != feasible(v.shared_hp(v.sample, mode))
                bad.extend(f"{v.serial}.{h.i:02}" for h in misses)
            scenarios.append(
                dict(
                    假定攻击=atk,
                    帽子百分比=hat,
                    装备后暴伤百分比=crit,
                    支援=790,
                    血量=HEALTH[mode],
                    读数=total,
                    通过=total - len(bad),
                    冲突位置=" ".join(bad),
                )
            )
    return scenarios


def schedules():
    # A schedule is shared across all runs and all volleys. One refresh at
    # segment 1 is mandatory. Exhaustive enumeration over remaining 10 bits.
    plans = [[1, *ids] for n in range(11) for ids in combinations(range(2, 12), n)]
    assert len(plans) == 1024
    out = []
    for strong in (False, True):
        for mode in ("HP", "攻防", "两者"):
            bad_groups = {
                (i, j): {v.run for v in V if not v.block(i, j, mode, strong)[0]}
                for i in range(1, 12)
                for j in range(i + 1, 13)
            }
            results = [
                (p, set.union(*(bad_groups[step] for step in zip(p, p[1:] + [12], strict=True))))
                for p in plans
            ]
            for held in [None, *NAME]:
                train = [(p, bad) for p, bad in results if not bad - {held}]
                fewest = len(train[0][0])
                shortest = [(p, bad) for p, bad in train if len(p) == fewest]
                key = sorted(set.intersection(*(set(p) for p, _ in train)))
                out.append(
                    dict(
                        取样="飘字血差吻合" if strong else "全部",
                        更新项=mode,
                        留出录像=NAME.get(held, "不留出"),
                        方案总数=len(plans),
                        训练可行数=len(train),
                        训练必选段=" ".join(map(str, key)),
                        最少更新次数=fewest,
                        最短方案数=len(shortest),
                        最短方案=" / ".join(" ".join(map(str, p)) for p, bad in shortest),
                        最短方案经留出仍通过=sum(not bad for p, bad in shortest) if held else None,
                        未通过留出=" / ".join(" ".join(map(str, p)) for p, bad in shortest if bad),
                    )
                )
    return out


def boundaries():
    out = []
    for v in V:
        for old, h in zip(v.shots[:-1], v.shots[1:], strict=True):
            if old.state == h.state:
                continue
            m = h.weight * v.base(old.state)
            lo, hi = int(S * m * hp_mult(h.hp[0])), int(m * hp_mult(h.hp[1]))
            out.append(
                dict(
                    录像发数=v.id,
                    段=h.i,
                    证据=h.quality,
                    金额=h.amount,
                    前段状态=old.state,
                    本段状态=h.state,
                    沿用前段下限=lo,
                    沿用前段上限=hi,
                    超出上限=None if not h.amount else max(0, h.amount - hi),
                )
            )
    return out


def main():
    from collections import Counter

    assert len(V)==19 and sum(len(v.sample) for v in V)==182
    print(Counter(h.quality for v in V for h in v.shots))
    assert not any(v.misses() for v in V)
    assert all(next(s for t, s in reversed(v.states) if t <= h.tick) == h.state for v in V for h in v.shots)
    assert all(next(s for t, s in reversed(v.states) if t <= v.cost) == v.cast for v in V)
    data = dict(
        summary=summary(),
        shots=packets(),
        arbitrary=amplitude(),
        hp=hp_diagnostics(),
        refresh=refresh_test(),
        snow=snow_control(),
        schedules=schedules(),
        boundaries=boundaries(),
    )
    for key,table in data.items():
        csvfile(key,table)


if __name__=='__main__':
    main()
