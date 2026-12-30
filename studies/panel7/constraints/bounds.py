#!/usr/bin/env python3
"""独立整数区间检验。仅用 ../snapshot.json 和 windows.json，不运行主模型。"""
import csv
import json
from collections import Counter
from fractions import Fraction as Q
from functools import lru_cache
from math import ceil, floor
from pathlib import Path
from typing import NamedTuple

BASE = Path(__file__).resolve().parent
WIN = json.loads((BASE/'windows.json').read_text(encoding='utf-8'))
DB = json.loads((BASE.parent/'snapshot.json').read_text(encoding='utf-8'))
P, E, B = WIN['settings'], DB['effects'], DB['boss']
M, G = DB['characters']['Mika'], DB['gear']
D, HP = 10000, B['MaxHP1']
SUP = sum(DB['characters'][n]['observed'][0]//10 for n in ['Ako','Himari'])
assert (P['tier'], P['gear'][1], P['critBase'], P['support'], P['hp'], P['def'], P['storm'], P['ue2'])==(7,40,239,SUP,HP,B['DefensePower1'],True,True)


def half(x):
    return floor(x+Q(1,2))


def interp(v,lv):
    k=half(Q((lv-1)*D,99))
    return half(v[0]+Q(k*(v[1]-v[0]),D))


stars=ceil(interp(M['base'][0],M['level'])*Q(153,100))
bond=sum(v*n for v,n in zip(M['bond']['AttackPower'],[4,5,5,5,10,10,10]))
FLAT={w:stars+bond+interp(M['weapon'][0],w) for w in range(30,51)}
ATK=G['Hat7']['max']['AttackPower_Coefficient']
CD=M['CriticalDamageRate']+sum(G[n+'7']['max'].get('CriticalDamageRate_Base',0) for n in M['categories'])
FLOOR=Q(M['StabilityPoint'],M['StabilityPoint']+1000)+Q(E['DefaultStabilityRate']*(D+E['BinahInsanePassive01_StabilityRate_Coefficient']),D*D)
assert CD==23900 and M['affection']==50 and FLAT[50]==4049 and SUP==758


def display(w):
    return half(FLAT[w]*Q(D+ATK,D))


assert display(50)==P['atk'][1]


class Hit(NamedTuple):
    key:str
    video:float
    time:float
    pre:int
    video2:float
    time2:float
    post:int
    amount:int
    mode:str
    other:int
    mask:str
    alt:str=''


class Params(NamedTuple):
    stat:str='nearest'
    finish:str='floor'
    passive:int=10
    sub:int=10
    unlock:bool=True
    switch:bool=False
    prior:bool=False
    stricter:bool=False
    minroll:Q=FLOOR
    maxroll:Q=Q(1)
    factor:Q=Q(1)


HITS=tuple(Hit(*row) for row in WIN['rows'])
assert Counter(h.mode for h in HITS)=={'both':21,'split':4,'text':1,'kill':1,'mix':6}
for h in HITS:
    assert h.pre>h.post>=0
    if h.mode=='both':
        assert h.amount==h.pre-h.post
    if h.mode in ('split','text'):
        assert 0<h.amount<h.pre-h.post
GROUPS=[
    ('仅同数', {'both'}),
    ('再含可拆非击杀', {'both','split','text'}),
    ('再含击杀飘字', {'both','split','text','kill'}),
    ('再含混伤上界', {'both','split','text','kill','mix'})]
STD=Params()
ROUNDS={'nearest':half,'floor':floor,'ceil':ceil,'real':lambda x:x}


@lru_cache(None)
def coeff(mask,tail,p):
    rnd=ROUNDS[p.stat]
    attack=D+ATK+E['MikaAttack'][p.passive-1]+(E['HimariEX'] if 'H' in mask else E['UiEX'] if 'U' in mask else 0)
    guard=rnd(Q(B['DefensePower1']*(D+E['AkaneEX']*('A' in mask)+E['MakiNS']*('M' in mask)),D))
    crit=rnd(Q(CD*(D+E['AkoSS']+E['AkoEX']*('C' in mask)),D))-B['CriticalDamageResistRate']
    ex=Q(E['MikaEX']*E['MikaHits'][10 if tail else 0],D*D)
    pierce=Q(DB['PierceHeavy']+E['MikaPierce'][p.passive-1]*p.unlock,D)
    amp=Q(D+E['MikaRatio'][p.sub-1],D)
    k=ex*pierce*amp*Q(8+M['OutdoorBattleAdaptation'],10)*crit/(D+6*guard)*p.factor
    return Q(attack,D),k


@lru_cache(None)
def hp_bands(h,p):
    # 分摊行的其他伤害可能在未花之前或之后。混伤行求上限 U 的必要条件。
    cap=h.amount if h.amount is not None else h.pre-h.post-(h.other if p.stricter else 0)
    least=h.pre if h.mode=='kill' or p.prior else h.post+cap
    return cap,Q(HP+least,HP)*p.minroll,Q(HP+h.pre,HP)*p.maxroll


def damage(h,z,p=STD):
    mask=h.alt if p.switch and h.alt else h.mask
    rate,k=coeff(mask,h.key.endswith('-11'),p)
    out=ROUNDS[p.stat](z*rate)*k
    _,l,r=hp_bands(h,p)
    rnd=ROUNDS[p.finish]
    return rnd(out*l),rnd(out*r)


def ok(h,z,p=STD):
    lo,hi=damage(h,z,p)
    cap=hp_bands(h,p)[0]
    return lo<=cap and (h.mode=='mix' or hi>=cap)


def first_true(f):
    i,j=1,20000
    while i<j:
        m=(i+j)//2
        if f(m):
            j=m
        else:
            i=m+1
    return i


@lru_cache(None)
def interval(h,p=STD):
    cap=hp_bands(h,p)[0]
    a=1 if h.mode=='mix' else first_true(lambda z:damage(h,z,p)[1]>=cap)
    b=first_true(lambda z:damage(h,z,p)[0]>cap)-1
    assert a<=b and ok(h,a,p) and ok(h,b,p)
    assert (a==1 or not ok(h,a-1,p)) and not ok(h,b+1,p)
    return a,b


def joint(rows,p=STD):
    q=[(*interval(h,p),h.key) for h in rows]
    a=max(x[0] for x in q)
    b=min(x[1] for x in q)
    return a,b,' '.join(x[2] for x in q if x[0]==a),' '.join(x[2] for x in q if x[1]==b)


def accepted(a,b,s=SUP):
    levels=[w for w,v in FLAT.items() if a<=v+s<=b]
    if not levels:
        return '无'
    assert levels==list(range(min(levels),max(levels)+1))
    return str(levels[0]) if len(levels)==1 else f'{levels[0]}–{levels[-1]}'


def save(name,columns,data):
    with (BASE/name).open('w',newline='',encoding='utf-8-sig') as f:
        writer=csv.writer(f)
        writer.writerow(columns.split())
        writer.writerows(data)


def by_hit():
    data=[]
    for h in HITS:
        a,b=interval(h)
        cap=hp_bands(h,STD)[0]
        Lo,Hi=damage(h,FLAT[50]+SUP)
        sums=[]
        for w in [49,50]:
            z=FLAT[w]+SUP
            sums.extend([damage(h,z)[1], '' if h.mode=='mix' else damage(h,z)[1]-h.amount])
        # 对混伤，Lo 只是把上限代入的成立条件，不能当作实际伤害下限。
        data.append([h.key,h.video,h.video2,h.mode,h.mask,h.pre,h.post,h.pre-h.post,
                     h.amount if h.amount else '',cap if h.mode=='mix' else '',a if h.mode!='mix' else '',
                     b,*sums,Lo if h.mode!='mix' else '',cap-Lo if h.mode=='mix' else ''])
        assert ok(h,FLAT[50]+SUP)
    save('hits.csv','发段 视频秒前 视频秒后 证据 增益 血前 血后 总差 单段读数 混伤上限 装备前加支援下限 装备前加支援上限 专49最高 专49上缘余量 专50最高 专50上缘余量 专50最低 专50混伤必要条件余量',data)


def summaries():
    data=[]
    def add(label,rows,p=STD):
        a,b,minhit,maxhit=joint(rows,p)
        for w in FLAT:
            assert (a <= FLAT[w]+SUP <= b)==all(ok(h,FLAT[w]+SUP,p) for h in rows)
        data.append([label,len(rows),a,b,minhit,maxhit,a-SUP if a<=b else '',b-SUP if a<=b else '',
                     accepted(a,b),accepted(a,b,759),accepted(a,b,761)])
    for title,modes in GROUPS:
        add(title,[h for h in HITS if h.mode in modes])
    add('混伤另扣两笔候选小字',HITS,Params(stricter=True))
    add('仅同数且去掉3-3',[h for h in HITS if h.mode=='both' and h.key!='3-3'])
    for omit in [('3-3',),('3-3','2-11'),('3-3','2-11','3-1'),('3-2',)]:
        add('全窗去掉'+'及'.join(omit),[h for h in HITS if h.key not in omit])
    for key in ['1-5','2-11','3-1','3-2','3-3','3-6']:
        h=next(h for h in HITS if h.key==key)
        add('仅'+key,[h])
        if key=='2-11':
            add('仅2-11且小字先扣',[h._replace(pre=h.post+h.amount)])
    add('首轮第3段已切日鞠且命中',HITS,Params(switch=True))
    save('subsets.csv','范围 窗数 装备前加支援下限 装备前加支援上限 卡下界 卡上界 支援758装备前最小 支援758装备前最大 支援758专武 支援759专武 支援761专武',data)
    print('各证据层联合区间',*[v[2:6] for v in data[:4]])


def weapons():
    a,b,_,_=joint(HITS)
    rows=[]
    for w,flat in FLAT.items():
        z=flat+SUP
        fails=[h.key for h in HITS if not ok(h,z)]
        assert (not fails)==(a<=z<=b)
        rows.append([w,flat,display(w),z,a-flat,b-flat,damage(HITS[24],z)[1],
                     damage(HITS[21],z)[1],damage(HITS[22],z)[1],len(fails),' '.join(fails)])
    save('weapons.csv','专武等级 装备前攻击 面板攻击 装备前加758 支援最小 支援最大 第3发3段最高 第2发尾击最高 第3发1段最高 支援758冲突数 冲突发段',rows)
    print('仅余等级',accepted(a,b),'专49和50',rows[-2:])


def perturb():
    rows=[]
    for label,p,s in [
        ('基线',STD,SUP),('支援减7',STD,751),('支援减8',STD,750),
        ('两人攻击合并后取整',STD,759),('支援加2',STD,760),('支援加3',STD,761),
        ('支援加13',STD,771),('属性向下',Params(stat='floor'),SUP),
        ('属性向上',Params(stat='ceil'),SUP),('属性不取整',Params(stat='real'),SUP),
        ('伤害四舍五入',Params(finish='nearest'),SUP),
        ('伤害向上',Params(finish='ceil'),SUP),
        ('稳定下限截至万分位',Params(minroll=Q(floor(FLOOR*D),D)),SUP),
        ('浮动上限99.9%',Params(maxroll=Q(999,1000)),SUP),
        ('浮动上限99.8%',Params(maxroll=Q(998,1000)),SUP),
        ('所有可拆均取窗前血量',Params(prior=True),SUP),
        ('强化9含专二贯通同步降级',Params(passive=9),SUP),
        ('子技能9',Params(sub=9),SUP),('无专二贯通的宽松上限',Params(unlock=False),SUP),
        ('统一倍率减0.1%',Params(factor=Q(999,1000)),SUP),
        ('统一倍率加0.05%',Params(factor=Q(10005,10000)),SUP),
        ('统一倍率加0.06%',Params(factor=Q(10006,10000)),SUP),
        ('统一倍率加0.1%',Params(factor=Q(1001,1000)),SUP),
    ]:
        a,b,x,y=joint(HITS,p)
        test=[]
        for w in [49,50]:
            z=FLAT[w]+s
            test.extend([damage(HITS[24],z,p)[1]-HITS[24].amount,
                         damage(HITS[21],z,p)[1]-HITS[21].amount])
            assert all(ok(h,z,p) for h in HITS)==(a<=z<=b)
        rows.append([label,s,a,b,a-s,b-s,x,y,accepted(a,b,s),*test])
    save('controls.csv','变更 支援 装备前加支援下限 装备前加支援上限 装备前最小 装备前最大 卡下界 卡上界 兼容等级 专49第3发3段余量 专49第2发尾击余量 专50第3发3段余量 专50第2发尾击余量',rows)


def exhaustive():
    # 强化、子技能的 100 种组合逐一查验。未花普通技能不参与 EX 段伤。
    matches=[]
    for ps in range(1,11):
        for ss in range(1,11):
            p=Params(passive=ps,sub=ss)
            for w,v in FLAT.items():
                if all(ok(h,v+SUP,p) for h in (HITS[24],*HITS)):
                    matches.append((ps,ss,w))
    print('强化、子技能、专武等级',matches)
    assert matches==[(10,10,50)]
    # 交叉检验整数反推区间附近的每个攻击之和。
    a,b,_,_=joint(HITS)
    for z in range(a-25,b+26):
        assert (a<=z<=b)==all(ok(h,z) for h in HITS)
    print('专49补偿下限百分数')
    for h in (HITS[24],HITS[21]):
        factor=Q(h.amount,1)/damage(h,FLAT[49]+SUP,Params(finish='real'))[1]
        need=Q(h.amount,1)/damage(h,FLAT[50]+SUP,Params(finish='real'))[1]
        print(h.key, f'{float(100*(factor-1)):.8f}%', '专50浮动至少',f'{float(need):.8f}')
        p=Params(factor=factor)
        assert ok(h,FLAT[49]+SUP,p) and not ok(h,FLAT[49]+SUP,Params(factor=factor-Q(1,10**9)))


if __name__=='__main__':
    by_hit()
    summaries()
    weapons()
    perturb()
    exhaustive()
