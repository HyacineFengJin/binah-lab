#!/usr/bin/env python3
"""夜明绘师，国际服室外比纳 INS。仅依赖同目录 snapshot.json 和 Python 标准库。"""
import csv
import json
from fractions import Fraction as F
from math import ceil, floor
from pathlib import Path

DIR = Path(__file__).resolve().parent
DB = json.loads((DIR/'snapshot.json').read_text(encoding='utf-8'))
S, E, B = DB['characters'], DB['effects'], DB['boss']
M = S['Mika']
_, _, BEFORE, _, _, AFTER, TARGET = DB['hit']
assert BEFORE - AFTER == TARGET
BP = 10000
# 每一行依次为攻击、体力、防御、治疗的累计升星加成
RATES = {3: (2200,1200,0,1750), 5: (5300,3500,0,4450)}
TITLES = ['攻击','体力','防御','治疗']


def nearest(x):
    return floor(x + F(1,2))


def level_stat(bounds, level):
    if not level:
        return 0
    start, end = bounds
    step = nearest(F((level-1)*BP, 99))
    return nearest(start + F((end-start)*step, BP))


def equip(c, tiers):
    sums = {}
    for category, tier in zip(c['categories'], tiers):
        for key, val in DB['gear'][category+tier]['max'].items():
            sums[key] = sums.get(key, 0) + val
    return sums


def relationship(c, key, bond):
    val = c['bond'].get(key, [0]*7)
    return sum(val[x//5 if x<20 else 2+x//10] for x in range(1,min(bond,50)))


def calc(name, tiers=None, weapon=None, bond=None, bunny=1):
    c = S[name]
    stars = c.get('stars', 5)
    items = equip(c, tiers or c['gear'])
    if weapon is None:
        weapon = c['weapon_lv']
    if bond is None:
        bond = c['affection']
    rows = []
    for index,key in enumerate(DB['order']):
        star_base = ceil(level_stat(c['base'][index], c['level'])*F(BP+RATES[stars][index], BP))
        bonus = level_stat(c['weapon'][index], weapon)
        add = relationship(c,key,bond)
        if name=='Akane':
            add += relationship(DB['alternates']['Akane (Bunny)'],key,bunny)
        fixed = items.get(key+'_Base',0)
        coef = items.get(key+'_Coefficient',0)
        flat = star_base + bonus + add + fixed
        total = nearest(flat * F(BP+coef,BP))
        rows.append((star_base,bonus,add,fixed,coef,flat,total))
    return rows


def save(name, headings, data):
    with (DIR/name).open('w',encoding='utf-8-sig',newline='') as fp:
        out = csv.writer(fp)
        out.writerow(headings.split())
        out.writerows(data)


def infer_alt():
    # 相同的体力与攻击同时参与约束。为测试稳健性，连原版羁绊也放宽到 1..50。
    hits = []
    for t in range(1,8):
        gear = '77'+str(t)
        if calc('Akane',gear)[3][-1]!=S['Akane']['observed'][3]:
            continue
        for regular in range(1,DB['region1']['bondlevel_max']+1):
            for other in range(1,DB['region1']['bondlevel_max']+1):
                panel = [r[-1] for r in calc('Akane',gear,bond=regular,bunny=other)]
                if panel==S['Akane']['observed']:
                    hits.append((regular,other,gear))
    print('茜四项同时相容的原版羁绊、兔女郎羁绊和满级装备',hits)
    solutions = [x[1] for x in hits if x[0]==S['Akane']['affection'] and x[2]==S['Akane']['gear']]
    assert len(solutions)==1
    return solutions[0]


def check_panels():
    bunny = infer_alt()
    rows = []
    for name, c in S.items():
        if name == 'Mika':
            continue
        for field, stats, corrected, observed in zip(TITLES,calc(name),calc(name,bunny=bunny),c['observed']):
            rows.append((c['name'], c['video_sec'], c['level'], c['stars'], c['weapon_lv'],
                         c['affection'],'T'+c['gear'],field,*stats,observed,stats[-1]-observed,
                         corrected[2]-stats[2],corrected[-1],corrected[-1]-observed))
    save('panels.csv','学生 视频秒 等级 星级 专武等级 羁绊 装备 项目 升星后 专武加值 本人羁绊 装备定值 装备万分比 百分比前 单人复算 实读 单人减实读 换装羁绊假设加值 计入换装后 计入换装后减实读',rows)
    variants = []
    for name in ['Akane','Ui']:
        for t in range(1,8):
            c = S[name]
            gear = '77'+str(t)
            predicted = [r[-1] for r in calc(name,gear,bunny=bunny)]
            variants.append([c['name'],'T'+gear, *predicted,'一致' if c['observed']==predicted else '不一致'])
    save('third-slot.csv','学生 假设满级装备 攻击 体力 防御 治疗 四项核对',variants)
    print('五人逐项吻合',sum(r[-4]==0 for r in rows),'/',len(rows),'计入换装羁绊假设后',sum(r[-1]==0 for r in rows),'/',len(rows))


SUPPORT = sum(S[name]['observed'][0]//10 for name in ('Ako','Himari'))
RATE = nearest(E['DefaultStabilityRate']*F(BP+E['BinahInsanePassive01_StabilityRate_Coefficient'],BP))
MINROLL = F(M['StabilityPoint'],M['StabilityPoint']+1000)+F(RATE,BP)


def limits(gear, flat, *, support=SUPPORT, hp=BEFORE, ps=10, ss=10,
           effects='AMHC', minroll=MINROLL, work_round=nearest):
    # A 代表茜 EX，M 真纪标记，H 日鞠 EX，C 亚子 EX。亚子子技能固定。
    items = equip(M, gear)
    rate = BP + items['AttackPower_Coefficient'] + E['MikaAttack'][ps-1]
    if 'H' in effects:
        rate += E['HimariEX']
    elif 'U' in effects:
        rate += E['UiEX']
    atk = work_round((flat+support)*F(rate,BP))
    dr = E['AkaneEX']*('A' in effects) + E['MakiNS']*('M' in effects)
    defense = work_round(B['DefensePower1']*F(BP+dr,BP))
    base_cd = M['CriticalDamageRate'] + items['CriticalDamageRate_Base']
    cd = work_round(base_cd*F(BP+E['AkoSS']+E['AkoEX']*('C' in effects),BP))-B['CriticalDamageResistRate']
    # EX 5 的第二段按全额的 5%，取命中前血量。野外适性不受室内专三加成。
    skill = F(E['MikaEX']*E['MikaHits'][1],BP**2) * (1+F(hp,B['MaxHP1']))
    terrain = F(8+M['OutdoorBattleAdaptation'],10)
    pierce = F(DB['PierceHeavy']+E['MikaPierce'][ps-1], BP)
    ratio = F(BP+E['MikaRatio'][ss-1],BP)
    high = atk * skill * terrain * pierce * ratio * F(cd, BP+6*defense)
    return minroll*high,high,atk,defense,base_cd,cd


def accepts(test):
    return floor(test[0]) <= TARGET <= floor(test[1])


def cutoff(func, first, last):
    """在整数区间找单调条件首次成立的位置，不成立返回 last+1。"""
    while first<=last:
        m = (first+last)//2
        if func(m):
            last = m-1
        else:
            first = m+1
    return first


def inverse(gear):
    low = cutoff(lambda x: limits(gear,x)[1]>=TARGET, 0, 10000)
    high = cutoff(lambda x: limits(gear,x)[0]>=TARGET+1, 0, 10000)-1
    assert not accepts(limits(gear,low-1)) and not accepts(limits(gear,high+1))
    assert accepts(limits(gear,low)) and accepts(limits(gear,high))
    return low,high


def report():
    rows, controls, levels = [], [], []
    for gear in ['777','877']:
        basic,wp,fav,_,_,flat,panel = calc('Mika',gear,50)[0]
        lo,hi,atk,defense,base_cd,cd = limits(gear,flat)
        lower,upper = inverse(gear)
        hp_cap = cutoff(lambda x: limits(gear,flat,hp=x)[0]>=TARGET+1,0,B['MaxHP1'])-1
        assert accepts(limits(gear,flat,hp=hp_cap))
        assert not accepts(limits(gear,flat,hp=hp_cap+1))
        rows.append(['T'+gear, basic,wp,fav,flat,panel,SUPPORT,atk,defense,base_cd,cd,
                     f'{float(lo):.5f}',floor(lo),floor(hi),TARGET, TARGET-floor(lo),
                     f'{float(F(TARGET,1)/hi):.8f}',f'{float(F(TARGET+1,1)/hi):.8f}',
                     lower,upper,upper+SUPPORT-flat,hp_cap,'相容' if accepts((lo,hi)) else '冲突'])
        for w in range(30,51):
            flat_w,panel_w=calc('Mika',gear,w)[0][-2:]
            test = limits(gear,flat_w)
            levels.append(['T'+gear,w,flat_w,panel_w,floor(test[0]),floor(test[1]),'相容' if accepts(test) else '冲突'])
        for label,opts in [
            ('基线',{}),('支援合并取整',{'support':sum(S[n]['observed'][0] for n in ['Ako','Himari'])//10}),
            ('战斗属性向下取整',{'work_round':floor}),
            ('战斗属性向上取整',{'work_round':ceil}),
            ('稳定下界截到万分位',{'minroll':F(floor(MINROLL*BP),BP)}),
            ('取段后血量作压力测试',{'hp':AFTER}),
            ('子技能9',{'ss':9}),('强化技能9',{'ps':9}),
            ('仅去掉日鞠EX且不补忧',{'effects':'AMC'}),('假设忧EX替代日鞠EX',{'effects':'AMUC'}),
            ('仅去掉亚子EX',{'effects':'AMH'}),
            ('仅去掉茜EX',{'effects':'MHC'}),('仅去掉真纪标记',{'effects':'AHC'})]:
            test=limits(gear,flat,**opts)
            controls.append(['T'+gear,label,floor(test[0]),floor(test[1]),TARGET-floor(test[0]),'相容' if accepts(test) else '冲突'])
    save('damage.csv','满级装备 升星基础 专武50 羁绊50 装备前攻击 面板攻击 支援 战斗攻击 有效防御 暴伤基础万分比 净暴伤万分比 下界原值 下界整数 上界整数 第2段 实测减下界 所需浮动左闭 所需浮动右开 装备前攻击最小 装备前攻击最大 固定专50时支援上限 固定专50和支援时段前血量上限 判定',rows)
    save('controls.csv','满级装备 单项变更 下界 上界 实测减下界 判定',controls)
    save('weapon.csv','满级装备 专武等级假设 装备前攻击 面板攻击 下界 上界 判定',levels)
    print('支援',SUPPORT,'浮动下界',float(MINROLL))
    for r in rows:
        print(*r)


if __name__=='__main__':
    check_panels()
    report()
