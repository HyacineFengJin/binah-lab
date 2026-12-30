"""S39 Mika EX, independent 30 Hz window check. Python 3.10+, stdlib only.
No simulator calls, no network. All damage and stat operations use rational
arithmetic. Invert each monotone bound by a forward search over integers.
"""

import csv
import json
from dataclasses import dataclass
from fractions import Fraction as Q
from functools import lru_cache
from itertools import pairwise, product
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATA = json.loads((HERE / "readings.json").read_text(encoding="utf-8"))
HP = 7_000_000
SAND = Q(1376, 2376) + Q(1, 10)
DIRECT = {"both"}
VISIBLE = DIRECT | {"text", "split", "kill"}
ALL = VISIBLE | {"hp"}
ALLGEAR = ("777", "877", "778", "878")
NOMINAL = "777"


def rnd(q):
    if isinstance(q, int):
        return q
    return (2 * q.numerator + q.denominator) // (2 * q.denominator)


def tick(s):
    return round(30 * s)


def fmt(bounds):
    lo, hi = bounds
    return f"{lo}–{hi}" if lo <= hi else "∅"


def merge(*spans):
    return max(lo for lo, _ in spans), min(hi for _, hi in spans)


def valid(span):
    return span[0] <= span[1]


def has(span, value):
    return span[0] <= value <= span[1]


def save(name, rows):
    with (HERE / (name + ".csv")).open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=rows[0].keys())
        w.writeheader()
        w.writerows(rows)


@dataclass(frozen=True)
class Packet:
    volley: int
    part: int
    v0: float
    t0: float
    hp0: int
    v1: float
    t1: float
    hp1: int
    amount: int | None
    kind: str
    note: str

    @property
    def key(self):
        return f"{self.volley}.{self.part:02d}" if self.volley else "陨石"

    @property
    def drop(self):
        return self.hp0 - self.hp1

    @property
    def mask(self):
        if self.volley == 1:
            return "MH" + ("C" if self.part >= 2 else "") + ("A" if self.part >= 6 else "")
        if self.volley == 2 and self.part <= 3:
            return "AMU"
        return "AMHC"


EX = [Packet(b["serial"], i, *row) for b in DATA["bursts"] for i, row in enumerate(b["hits"], 1)]
FIRST = {h.volley: h.hp0 for h in EX if h.part == 1}
METEOR = Packet(0, 0, *DATA["meteor"])
assert len(EX) == 33 and sum(DATA["totals"]) == HP
assert all(h.t0 < h.t1 and h.hp0 > h.hp1 for h in EX)
assert all(a.t1 <= b.t0 and a.hp1 >= b.hp0 for a, b in pairwise(EX))
for h in EX + [METEOR]:
    if h.kind in ["both", "hp"]:
        assert h.drop == h.amount
    if h.kind in ["split", "text"]:
        assert h.drop > h.amount
    if h.kind == "mix":
        assert h.amount is None
    if h.kind == "kill":
        assert h.amount >= h.hp0


def hp_bounds(h, mode="shot"):
    if mode == "first":
        return (FIRST[h.volley],) * 2
    lo = 1 if h.kind == "kill" else h.hp1 + (h.amount or 0)
    high = h.hp0
    if mode == "percent":
        return lo // 70000 * 70000, high // 70000 * 70000
    assert mode == "shot"
    return lo, high


@lru_cache(None)
def coefficients(gear, mask, part, rounded):
    assert not ("U" in mask and "H" in mask)
    hat = 4000 if gear[0] == "7" else 4500
    attack = Q(10000 + hat + 2660 + (10503 if "H" in mask else 1613 if "U" in mask else 0), 10000)
    crit_base = 20000 + (1800 if gear[0] == "7" else 2000) + (2100 if gear[2] == "7" else 2400)
    crit_bp = Q(crit_base * (11732 + 7336 * ("C" in mask)), 10000)
    defense = Q(5000 * (10000 - 3489 * ("M" in mask) - 3775 * ("A" in mask)), 10000)
    if rounded:
        crit_bp, defense = rnd(crit_bp), rnd(defense)
    crit = (crit_bp - 8000) * Q(1, 10000)
    scale = Q(33984, 10000) if part == 0 else Q(154036, 10000) * Q(1, 2 if part == 11 else 20)
    multi = scale * Q(11, 10) * Q(2494, 1000) * Q(12426, 10000) * crit / (1 + Q(6, 10000) * defense)
    return attack, multi


@lru_cache(None)
def factors(h, gear, mask, stable, mode, rounded=True):
    attack, m = coefficients(gear, mask, h.part, rounded)
    lo, hi = hp_bounds(h, mode)
    return attack, m * stable * (1 + Q(lo, HP) if h.part else 1), m * (1 + Q(hi, HP) if h.part else 1)


def envelope(h, flat, gear=NOMINAL, mask=None, stable=SAND, mode="shot", rounded=True):
    a, lo, hi = factors(h, gear, mask or h.mask, stable, mode, rounded)
    atk = rnd(flat * a) if rounded else flat * a
    return int(lo * atk), int(hi * atk)


def first_true(predicate):
    lo, hi = 0, 100000
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if predicate(mid):
            hi = mid
        else:
            lo = mid
    assert hi < 100000
    return hi


@lru_cache(None)
def inverse(h, gear=NOMINAL, mask=None, stable=SAND, mode="shot", bp=0):
    a, low, high = factors(h, gear, mask or h.mask, stable, mode)
    # bp is a sensitivity test on the theoretical interval, not a noise model.
    target_lo = ((h.amount or 0) * (10000 - bp) + 9999) // 10000
    target_hi = (h.amount or h.drop) * (10000 + bp) // 10000

    def attack(n):
        return (a.numerator * n * 2 + a.denominator) // (2 * a.denominator)

    x = first_true(lambda n: attack(n) * high.numerator >= target_lo * high.denominator)
    y = first_true(lambda n: attack(n) * low.numerator >= (target_hi + 1) * low.denominator) - 1
    return x, y


def fit(group, gear=NOMINAL, **kw):
    intervals = [(inverse(h, gear, **kw), h.key) for h in group]
    lo = max(intervals, key=lambda r: r[0][0])
    hi = min(intervals, key=lambda r: r[0][1])
    return (lo[0][0], hi[0][1]), lo[1], hi[1]


def rows(v=None, classes=ALL):
    return [h for h in EX if h.kind in classes and (v is None or h.volley in v)]


def branch(h, k):
    # Restrict to known chronological order of events, not exact tick.
    # First volley preceded by Himari, second by Ui. Search for each change
    # point, including the option that an effect never arrived (k = 12).
    if h.volley == 1:
        c, a = k
        return "MH" + ("C" if h.part >= c else "") + ("A" if h.part >= a else "")
    if h.volley == 2:
        c, hima = k
        return "AM" + ("H" if h.part >= hima else "U") + ("C" if h.part >= c else "")
    return "AMHC"


def possibilities(gear, v, subset=ALL, prior=(1, 100000), no_ui=False, **kw):
    group = rows([v], subset)
    answers = {}
    for k in product(range(1, 13), repeat=2):
        span = prior
        for h in group:
            mask = branch(h, k)
            if no_ui:
                mask = mask.replace("U", "")
            span = merge(span, inverse(h, gear, mask, **kw))
            if not valid(span):
                break
        if valid(span):
            answers[k] = span
    return answers


def joint(gear, subset=ALL, prior=(1, 100000), no_ui=False, **kw):
    prior = merge(prior, fit(rows([3], subset), gear, **kw)[0])
    a = possibilities(gear, 1, subset, prior, no_ui, **kw)
    b = possibilities(gear, 2, subset, prior, no_ui, **kw)
    return {k1 + k2: merge(a[k1], b[k2]) for k1, k2 in product(a, b) if valid(merge(a[k1], b[k2]))}


@lru_cache(None)
def grade(base, lv):
    if lv == 0:
        return 0
    level_part = rnd(Q(lv - 1, 99) * 10000)
    return base[0] + rnd(Q(base[1] - base[0], 10000) * level_part)


@lru_cache(None)
def flat_at_85(name, weapon_level, bond):
    unit = DATA["roster"][name]
    # Five-star, Lv.85, no companion-costume stats.
    naked = (grade(tuple(unit["base"]), 85) * 153 + 99) // 100
    weapon = grade(tuple(unit["weapon"]), weapon_level)
    steps = (1, 5, 10, 15, 20, 30, 40, 50)
    favor = sum(
        max(min(bond, b) - a, 0) * t for a, b, t in zip(steps[:-1], steps[1:], unit["bond"], strict=True)
    )
    return naked + weapon + favor


def displayed(name, gear, flat):
    tiers = DATA["gear"]
    ratio = tiers[DATA["roster"][name]["gear"]][gear[0]]
    if name == "Ako":
        ratio += tiers["Necklace"][gear[2]]
    return rnd(Q(10000 + ratio, 10000) * flat)


def support_stats(ako_w, him_w, ako_b, him_b, ako_gear, him_gear):
    a = displayed("Ako", ako_gear, flat_at_85("Ako", ako_w, ako_b))
    b = displayed("Himari", him_gear, flat_at_85("Himari", him_w, him_b))
    return a, b, a // 10 + b // 10


def old_mask(line):
    return "".join(
        c
        for tag, c in [("茜", "A"), ("真纪", "M"), ("日鞠", "H"), ("亚子", "C"), ("忧", "U")]
        if tag in line["tags"]
    )


def payload(h):
    return dict(
        发数=h.volley,
        段号=h.part,
        视频前秒=h.v0,
        视频后秒=h.v1,
        战斗前秒=h.t0,
        战斗后秒=h.t1,
        窗前血量=h.hp0,
        窗后血量=h.hp1,
        实扣上限=h.drop,
        可归原始金额=h.amount,
        证据=h.kind,
    )


def packet_audit():
    table = []
    for h, old in zip(EX + [METEOR], DATA["legacy_hits"] + [None], strict=True):
        if old:
            assert h.volley == int(old["round"]) and h.part == int(old["part"])
            m = old_mask(old)
            ospan = inverse(h, mask=m) if h.amount else None
        else:
            m = ospan = None
        fspan = inverse(h) if h.amount else None
        row = {
            **payload(h),
            "旧增益": m,
            "旧轴期望扣血": old and int(old["mean"]),
            "按旧增益最低裸攻加支援": ospan and ospan[0],
            "按旧增益最高裸攻加支援": ospan and ospan[1],
            "切点推断": h.mask,
            "推断最低裸攻加支援": fspan and fspan[0],
            "推断最高裸攻加支援": fspan and fspan[1],
        }
        for label, s in [("旧640", 640), ("试765", 765), ("试790", 790)]:
            low, high = envelope(h, Q(5650 * 5, 7) + s, rounded=False)
            row[label + "下限"] = low
            row[label + "上限"] = high
            row[label + "超出"] = None if h.amount is None else max(h.amount - high, low - h.amount, 0)
        low, high = envelope(h, 4839)
        row["T777攻5669支援790下限"] = low
        row["T777攻5669支援790上限"] = high
        row["说明"] = h.note
        table.append(row)
    return table


def unchanged(step=1):
    records = []
    for i in range(len(EX) - step):
        a, b = EX[i], EX[i + step]
        if not a.amount or not b.amount or a.volley != b.volley or b.part == 11:
            continue
        # If the underlying multiplier is the same, the greatest next hit
        # occurs when the previous draw was as low as possible. The +1 is
        # strict because damage was rounded down to a displayed integer.
        max_open = Q((a.amount + 1) * (HP + hp_bounds(b)[1]), HP + hp_bounds(a)[0]) / SAND
        cap = (max_open.numerator - 1) // max_open.denominator
        min_open = Q(b.amount * (HP + hp_bounds(a)[0]), HP + hp_bounds(b)[1]) * SAND / (a.amount + 1)
        records.append(
            dict(
                发数=a.volley,
                起段=a.part,
                终段=b.part,
                前伤=a.amount,
                后伤=b.amount,
                起证据=a.kind,
                终证据=b.kind,
                不变时后段上限=cap,
                超出上限=max(b.amount - cap, 0),
                所需数值倍率严格大于=(min_open * 1_000_000).__floor__() / 1_000_000,
                旧轴增益相同=int(old_mask(DATA["legacy_hits"][i]) == old_mask(DATA["legacy_hits"][i + step])),
            )
        )
    return records


def summaries():
    out = []
    for gear in ALLGEAR:
        for title, subset, v, kw in [
            ("首发", ALL, [1], {}),
            ("二发", ALL, [2], {}),
            ("前两发", ALL, [1, 2], {}),
            ("三发", ALL, [3], {}),
            ("全部", ALL, None, {}),
            ("全部掉血窗视作命中", ALL | {"mix"}, None, {}),
            ("剔除纯血差", VISIBLE, None, {}),
            ("只用飘字及血差相同", DIRECT, None, {}),
            ("金额±0.1%", ALL, None, dict(bp=10)),
            ("金额±0.5%", ALL, None, dict(bp=50)),
            ("金额±1%", ALL, None, dict(bp=100)),
            ("锁首段血量", ALL, None, dict(mode="first")),
            ("百分比取整", ALL, None, dict(mode="percent")),
            ("无风沙", ALL, None, dict(stable=SAND + Q(1, 10))),
            ("稳定值减半", ALL, None, dict(stable=Q(688, 1688) + Q(1, 5))),
        ]:
            group = rows(v, subset)
            span, l, r = fit(group, gear, **kw)
            out.append(
                dict(
                    装备=gear,
                    情景=title,
                    窗口=len(group),
                    下限=span[0],
                    约束下限=l,
                    上限=span[1],
                    约束上限=r,
                    有交集=int(valid(span)),
                )
            )
    return out


def switch_tables():
    recs, detail = [], []
    for gear in ALLGEAR:
        for title, subset, kw in [
            ("全部", ALL, {}),
            ("剔除纯血差", VISIBLE, {}),
            ("只用飘字及血差相同", DIRECT, {}),
            ("金额±0.5%", ALL, dict(bp=50)),
            ("全部且不计忧", ALL, dict(no_ui=True)),
            ("全部且不计忧且限定等级", ALL, dict(no_ui=True, prior=(1, 4893))),
            ("锁首段血量", ALL, dict(mode="first")),
            ("无风沙", ALL, dict(stable=SAND + Q(1, 10))),
            ("稳定值减半", ALL, dict(stable=Q(688, 1688) + Q(1, 5))),
        ]:
            opts = joint(gear, subset, **kw)
            row = dict(装备=gear, 情景=title, 组合数=12**4, 可行数=len(opts))
            for j, lab in enumerate(["亚子首发", "茜首发", "亚子二发", "日鞠二发"]):
                row[lab] = ",".join(map(str, sorted({key[j] for key in opts}))) or "∅"
            recs.append(row)
            for k, span in opts.items():
                detail.append(
                    dict(
                        装备=gear,
                        情景=title,
                        亚子首发=k[0],
                        茜首发=k[1],
                        亚子二发=k[2],
                        日鞠二发=k[3],
                        有效攻击下限=span[0],
                        有效攻击上限=span[1],
                    )
                )
    return recs, detail


def check_equipment():
    profiles = []
    for gear, w, b in product(ALLGEAR, [40, 50], [20, 25, 40, 48, 49, 50]):
        native = flat_at_85("Mika", w, b)
        panel = displayed("Mika", gear, native)
        lo, hi = fit(rows(), gear)[0]
        q = dict(
            装备=gear,
            专武等级=w,
            羁绊=b,
            裸攻=native,
            面板=panel,
            所需支援下限=lo - native,
            所需支援上限=hi - native,
        )
        for s in (640, 765, 790):
            flat = native + s
            misses = [h.key for h in rows() if not has(envelope(h, flat, gear), h.amount)]
            q["支援" + str(s) + "不符"] = " ".join(misses) or "相容"
            q["支援" + str(s) + "尾二上限"] = envelope(EX[21], flat, gear)[1]
        profiles.append(q)
    supports = []
    for wa, wh, g in product([30, 40, 50], [40, 50], ["777", "877", "888"]):
        cases = [support_stats(wa, wh, b, b, g, g) for b in (1, 50)]
        supports.append(
            dict(
                亚子专武等级=wa,
                日鞠专武等级=wh,
                共用装备情景=g,
                亚子攻击下限=cases[0][0],
                亚子攻击上限=cases[1][0],
                日鞠攻击下限=cases[0][1],
                日鞠攻击上限=cases[1][1],
                支援下限=cases[0][2],
                支援上限=cases[1][2],
            )
        )
    return profiles, supports


def holdout():
    result = []
    for gear in ALLGEAR:
        # The last volley contributes no fitted cutoff or HP input to the
        # preceding two volleys. Its segment HP is only for the local test.
        first_two = rows([1, 2])
        span = fit(first_two, gear)[0]
        for h in rows([3]):
            lo, hi = envelope(h, span[0], gear)[0], envelope(h, span[1], gear)[1]
            result.append(
                dict(
                    装备=gear,
                    前两发数量=len(first_two),
                    初下限=span[0],
                    初上限=span[1],
                    第三发段号=h.part,
                    金额=h.amount,
                    条件下限=lo,
                    条件上限=hi,
                    在界内=int(lo <= h.amount <= hi),
                )
            )
    return result


def credited(h, level="split", gear=None, flat=None):
    # Conservative upper bounds on effective HP lost to this EX event.
    if level == "drop":
        return 0, h.drop
    if h.kind == "kill":
        upper = h.hp0
        if level == "landed":
            a, m = coefficients(gear, h.mask, h.part, True)
            peak = m * rnd(flat * a)
            raw = Q(h.amount, 1)
            low = max(1, (HP * (raw / peak - 1)).__ceil__())
            high = min(upper, (HP * ((raw + 1) / (peak * SAND) - 1)).__ceil__() - 1)
            assert 1 <= low <= high <= upper <= h.amount
            return low, high
        return 1, upper
    if h.kind == "mix":
        if level == "landed":
            # If the hit landed, pre-hit HP is at least hp1+d. Iterate the
            # monotone lower bound to its least fixed point.
            a, m = coefficients(gear, h.mask, h.part, True)
            peak = m * rnd(flat * a)
            low = 0
            while True:
                next_low = int(peak * SAND * (1 + Q(h.hp1 + low, HP)))
                if low == next_low:
                    break
                assert low < next_low <= h.drop
                low = next_low
            return low, min(h.drop, int(peak * (1 + Q(h.hp0, HP))))
        return 0, h.drop
    if level == "loose" and h.kind == "hp":
        return 0, h.drop
    return h.amount, h.amount


def budgets():
    result = []
    old = DATA["legacy"][1]
    actual = int(old["observed"])
    ex = int(old["ex"])
    non = int(old["aa"]) + int(old["ns"])
    old_meteor = int(DATA["legacy_shift"]["meteorDmg"])
    assert non + ex == int(old["byEnd"]) and actual == DATA["totals"][1]
    assert sum(int(i["mean"]) for i in DATA["legacy_hits"]) == ex
    assert sum(int(i["observedMinusByEnd"]) for i in DATA["legacy"]) == int(DATA["legacy_shift"]["err"])
    groups = [
        (1, 1, 5),
        (1, 6, 9),
        (1, 10, 11),
        (2, 1, 3),
        (2, 4, 10),
        (2, 11, 11),
        (3, 1, 10),
        (3, 11, 11),
        (1, 1, 11),
        (2, 1, 11),
        (3, 1, 11),
        (0, 1, 11),
    ]
    for label, level, gear, flat in [
        ("全窗口上限", "drop", None, None),
        ("拆分后上限", "loose", None, None),
        ("有读数均按命中", "split", None, None),
        ("T777未读出均命中", "landed", "777", 4839),
        ("T877未读出均命中", "landed", "877", 4734),
    ]:
        for v, p, q in groups:
            idx = [i for i, h in enumerate(EX) if (not v or h.volley == v) and p <= h.part <= q]
            lower, upper = [
                sum(seq) for seq in zip(*(credited(EX[i], level, gear, flat) for i in idx), strict=True)
            ]
            old_sum = sum(int(DATA["legacy_hits"][i]["mean"]) for i in idx)
            assert lower <= upper
            result.append(
                dict(
                    情景=label,
                    发数=v or "合计",
                    首段=p,
                    末段=q,
                    旧EX期望=old_sum,
                    实扣下限=lower,
                    实扣上限=upper,
                    实扣减旧下限=lower - old_sum,
                    实扣减旧上限=upper - old_sum,
                    旧普攻及普通技能=None if v else non,
                    其余伤害下限=None if v else actual - upper,
                    其余伤害上限=None if v else actual - lower,
                    其余缺口至少=None if v else actual - upper - non,
                    再扣陨石后缺口至少=None if v else actual - upper - non - METEOR.amount + old_meteor,
                )
            )
    return result


def counterfactual():
    out = []
    for gear, flat in [("777", 4839), ("877", 4734), ("777", 5103)]:
        for h in EX[:4] + EX[4:7] + EX[11:16] + [EX[19], EX[21], EX[32]]:
            for m in (
                ["MH", "MHC", "MHA", "MHCA"] if h.volley == 1 else ["AM", "AMU", "AMH", "AMC", "AMUC", "AMHC"]
            ):
                lo, hi = envelope(h, flat, gear, m)
                out.append(
                    dict(
                        装备=gear,
                        裸攻加支援=flat,
                        发数=h.volley,
                        段号=h.part,
                        证据=h.kind,
                        金额=h.amount,
                        假设增益=m,
                        下限=lo,
                        上限=hi,
                        高于上限=max(h.amount - hi, 0),
                        低于下限=max(lo - h.amount, 0),
                        可容纳=int(lo <= h.amount <= hi),
                    )
                )
    return out


def trials():
    out = []
    for s in [640, 765, 790, 796, 797]:
        for rounding in [False, True]:
            flat = (4036 if rounding else Q(5650 * 5, 7)) + s
            for mask in ["08", "按段"]:
                misses = []
                errors = []
                for i, h in enumerate(EX):
                    if h.amount is None:
                        continue
                    m = h.mask if mask == "按段" else old_mask(DATA["legacy_hits"][i])
                    lo, hi = envelope(h, flat, mask=m, rounded=rounding)
                    if not lo <= h.amount <= hi:
                        misses.append(h.key)
                        errors.append(h.amount - hi if h.amount > hi else h.amount - lo)
                out.append(
                    dict(
                        装备="777",
                        面板=5650,
                        支援=s,
                        取整="四舍五入" if rounding else "连续",
                        增益=mask,
                        符合=len(rows()) - len(misses),
                        不符段=" ".join(misses),
                        越界量正为高于上限负为低于下限=" ".join(map(str, errors)),
                        二发第九段上限=envelope(EX[19], flat, rounded=rounding)[1],
                        二发尾击上限=envelope(EX[21], flat, rounded=rounding)[1],
                    )
                )
    return out


def ticks(pair):
    t0, t1 = pair
    span = (tick(t0) + 1, tick(t1))
    assert valid(span)
    return span


def within(span):
    return range(span[0], span[1] + 1)


def cadence():
    field = [
        dict(
            run="field",
            serial=b["serial"],
            video=DATA["video"],
            cast=b["cast"][1::2],
            shots=[[h[1], h[4]] for h in b["hits"]],
        )
        for b in DATA["bursts"]
    ]
    seqs = {}
    ranges = []
    for fees in product(*(within(ticks(b["cast"])) for b in field)):
        offsets = []
        for j in range(11):
            pairs = [tuple(t - fee for t in ticks(b["shots"][j])) for b, fee in zip(field, fees, strict=True)]
            offsets.append(merge(*pairs))
            ranges.append(
                dict(
                    扣费刻=" ".join(map(str, fees)),
                    段=j + 1,
                    一发=fmt(pairs[0]),
                    二发=fmt(pairs[1]),
                    三发=fmt(pairs[2]),
                    交集=fmt(offsets[-1]),
                )
            )
        choices = list(product(*(within(s) for s in offsets)))
        if choices:
            seqs[fees] = choices
    assert set(seqs) == {(872, 1592, 1901)}
    assert len(next(iter(seqs.values()))) == 8
    schedules = {
        "08": tuple(int(x["lagTicks"]) for x in DATA["legacy_hits"][:11]),
        "踏雪旧": (35, 39, 43, 47, 57, 62, 67, 71, 76, 80, 127),
    }
    for offsets in next(iter(seqs.values())):
        schedules[f"S39-{offsets[7]}-{offsets[10]}"] = offsets
    out = []
    for label, offsets in schedules.items():
        for b in field + DATA["times"]:

            def errors(fee, b=b, offsets=offsets):
                return tuple(
                    max(lo - fee - d, 0, fee + d - hi)
                    for d, (lo, hi) in zip(offsets, map(ticks, b["shots"]), strict=True)
                )

            def cost(fee, errors=errors):
                x = errors(fee)
                return sum(i > 0 for i in x), sum(x), max(x), fee

            span = ticks(b["cast"])
            best = min(within(span), key=cost)
            x = errors(best)
            out.append(
                dict(
                    方案=label,
                    延迟=" ".join(map(str, offsets)),
                    录像=b["run"],
                    视频=b["video"],
                    发数=b["serial"],
                    扣费左开秒=b["cast"][0],
                    扣费右闭秒=b["cast"][1],
                    选择扣费刻=best,
                    严格=sum(i == 0 for i in x),
                    放宽一刻=sum(i <= 1 for i in x),
                    放宽两刻=sum(i <= 2 for i in x),
                    偏出总刻=sum(x),
                    最大偏出=max(x),
                    逐段偏出=" ".join(map(str, x)),
                )
            )
    return ranges, out


def timing():
    answers = []
    spans = []
    for name, cost, v, onset in [
        ("首发亚子", (29.234, 29.267), 1, 2),
        ("首发茜", (29.7, 29.734), 1, 6),
        ("二发亚子", (53.434, 53.467), 2, 4),
        ("二发日鞠", (53.467, 53.534), 2, 4),
    ]:
        before, after = EX[11 * (v - 1) + onset - 2 : 11 * (v - 1) + onset]
        for t in cost:
            assert any(row[1] == t for row in DATA["traces"])
        fee = ticks(cost)
        a = ticks((before.t0, before.t1))
        b = ticks((after.t0, after.t1))
        possible = (a[0] + 1 - fee[1], b[1] - fee[0])
        robust = (a[1] + 1 - fee[0], b[0] - fee[1])
        spans.append((possible, robust))
        answers.append(
            dict(
                项目=name,
                扣费左开秒=cost[0],
                扣费右闭秒=cost[1],
                首个覆盖段=onset,
                扣费刻=fmt(fee),
                前段刻=fmt(a),
                本段刻=fmt(b),
                存在读数相容刻=fmt(possible),
                所有读数相容刻=fmt(robust),
            )
        )
    spans.pop(1)
    answers.append(
        dict(
            项目="后援三次共用延迟",
            存在读数相容刻=fmt(merge(*(x for x, _ in spans))),
            所有读数相容刻=fmt(merge(*(y for _, y in spans))),
        )
    )
    return answers


def replay():
    # Recompute all 33 old means from the 08 model. Timing, other events,
    # and accuracy stay fixed. Aggregate non-Mika-EX amounts between events
    # are old HP differences, never observations from the footage.
    baseline = Q(5650 * 5, 7) + 640

    def peak(gear, flat, rounded, h, mask, hp):
        a, m = coefficients(gear, mask, h.part, rounded)
        attack = rnd(flat * a) if rounded else flat * a
        return attack * m * (1 + Q(hp, HP))

    old_hp = HP
    fixed = []
    rates = []
    for h, r in zip(EX, DATA["legacy_hits"], strict=True):
        before = int(r["before"])
        fixed.append(old_hp - before)
        old_hp = int(r["after"])
        cap = peak("777", baseline, False, h, old_mask(r), before)
        (accuracy,) = [a for a in [Q(1250, 1271), Q(1)] if int(a * cap * (1 + SAND) / 2) == int(r["mean"])]
        rates.append(accuracy)
        assert int(cap) == int(r["maximum"]) and old_hp == before - int(r["mean"])
    assert old_hp == int(DATA["legacy_shift"]["err"]) and min(fixed) >= 0
    out = []
    for name, gear, flat, rounded in [
        ("08", "777", baseline, False),
        ("08支援765", "777", baseline + 125, False),
        ("08支援790", "777", baseline + 150, False),
        ("假设T777攻5669支援790", "777", 4839, True),
        ("假设T877攻5755支援765", "877", 4734, True),
    ]:
        for cuts in ["08", "仅改首发", "仅改二发", "改首发和二发"]:
            for high in [(), (2,), (3,), (2, 3), (1, 2, 3)]:
                hp = HP
                total = [0, 0, 0]
                tails = []
                for h, r, other, accuracy in zip(EX, DATA["legacy_hits"], fixed, rates, strict=True):
                    hp = max(0, hp - other)
                    modify = h.volley == 1 and "首" in cuts or h.volley == 2 and "二" in cuts
                    mask = h.mask if modify else old_mask(r)
                    cap = peak(gear, flat, rounded, h, mask, hp)
                    scale = 1 if h.part == 11 and h.volley in high else accuracy * (1 + SAND) / 2
                    damage = int(cap * scale)
                    total[h.volley - 1] += min(hp, damage)
                    if h.part == 11:
                        tails.append(damage)
                    hp = max(0, hp - damage)
                if name == "08" and cuts == "08" and not high:
                    assert hp == old_hp
                out.append(
                    dict(
                        仅改未花EX面板=name,
                        切换增益=cuts,
                        拉满尾击发数=" ".join(map(str, high)) or "无",
                        首发实扣=total[0],
                        二发实扣=total[1],
                        三发实扣=total[2],
                        首尾原始=tails[0],
                        二尾原始=tails[1],
                        三尾原始=tails[2],
                        终点剩血=hp,
                        相对08少剩=old_hp - hp,
                    )
                )
    return out


def blind():
    # Let each of four effects arrive once, including already active or
    # never active. No cast constraints in this check.
    rows_out = []
    for gear, v in product(ALLGEAR, (1, 2, 3)):
        group = rows([v])
        patterns = []
        for h in group:
            allowed = {}
            for config in product([0, 1], repeat=4):
                mask = "".join(c for c, x in zip("AMHC", config, strict=True) if x)
                if "H" not in mask:
                    mask += "U"
                allowed[config] = inverse(h, gear, mask)
            patterns.append((h, allowed))
        for start in product(range(1, 13), repeat=4):
            span = (1, 4893)
            for h, allowed in patterns:
                span = merge(span, allowed[tuple(h.part >= cut for cut in start)])
                if not valid(span):
                    break
            if valid(span):
                rows_out.append(
                    dict(
                        装备=gear,
                        发数=v,
                        读数=len(group),
                        茜=start[0],
                        真纪=start[1],
                        日鞠=start[2],
                        亚子=start[3],
                        有效攻击下限=span[0],
                        有效攻击上限=span[1],
                    )
                )
    return rows_out


def snow3():
    # New independent panel check, separate from S39. Accompanying supports
    # are known on this clip, the borrowed attack panel is not.
    out = []
    hits = [Packet(3, i, *r) for i, r in enumerate(DATA["snow3"]["hits"], 1) if r[6] is not None]
    support = 3314 // 10 + 4599 // 10
    assert support == 790
    for gear in ALLGEAR:
        full, a, b = fit(hits, gear)
        for w in range(40, 51):
            flat = flat_at_85("Mika", w, 48)
            for h in hits:
                lo, hi = envelope(h, flat + support, gear)
                out.append(
                    dict(
                        录像="踏雪P1",
                        装备=gear,
                        专武等级=w,
                        羁绊=48,
                        假设面板=displayed("Mika", gear, flat),
                        裸攻=flat,
                        支援=support,
                        有效攻击=flat + support,
                        段=h.part,
                        证据=h.kind,
                        金额=h.amount,
                        下限=lo,
                        上限=hi,
                        超出=max(h.amount - hi, lo - h.amount, 0),
                        全发反推下限=full[0],
                        约束下限=a,
                        全发反推上限=full[1],
                        约束上限=b,
                    )
                )
    return out


def verify():
    for g in ALLGEAR:
        assert set(joint(g)) == {(2, 6, 4, 4)}
        for h in rows() + [METEOR]:
            a, b = inverse(h, g)
            assert envelope(h, a - 1, g)[1] < h.amount <= envelope(h, a, g)[1]
            assert envelope(h, b, g)[0] <= h.amount < envelope(h, b + 1, g)[0]
    assert fit(rows())[0] == (4832, 5103)
    ok_snow = {
        r["专武等级"]
        for r in snow3()
        if r["装备"] == "877" and r["全发反推下限"] <= r["有效攻击"] <= r["全发反推上限"]
    }
    assert ok_snow == {47, 48, 49, 50}
    assert sum(r["严格"] for r in cadence()[1] if r["方案"] == "S39-70-126") == 153
    assert [r["其余缺口至少"] for r in budgets() if r["发数"] == "合计"][:2] == [108096, 140806]
    assert [r["终点剩血"] for r in replay() if r["仅改未花EX面板"] == "08" and r["拉满尾击发数"] == "无"] == [
        413396,
        380170,
        520018,
        486347,
    ]
    assert all(x["在界内"] for x in holdout())
    assert all(r["支援上限"] <= 844 for r in check_equipment()[1])
    assert all(
        has(envelope(h, 4839), h.amount) and has(envelope(h, 4734, "877"), h.amount)
        for h in rows() + [METEOR]
    )
    assert [r["不变时后段上限"] for r in unchanged() if r["超出上限"]] == [57613, 103453, 43719]
    from collections import Counter

    assert Counter(h.kind for h in EX) == dict(both=18, text=6, split=2, mix=3, kill=1, hp=3)


def main():
    verify()
    switches, solutions = switch_tables()
    equipment, supports = check_equipment()
    offsets, cross = cadence()
    tables = dict(
        packets=packet_audit(),
        adjacent=unchanged() + unchanged(2),
        ranges=summaries(),
        blind=blind(),
        snow3=snow3(),
        switches=switches,
        solutions=solutions,
        equipment=equipment,
        supports=supports,
        holdout=holdout(),
        comparison=counterfactual(),
        trials=trials(),
        budget=budgets(),
        replay=replay(),
        offsets=offsets,
        cadence=cross,
        timing=timing(),
    )
    for name, data in tables.items():
        save(name, data)
    print("S39 checks passed. CSV data rows:", {key: len(v) for key, v in tables.items()})


if __name__ == "__main__":
    main()
