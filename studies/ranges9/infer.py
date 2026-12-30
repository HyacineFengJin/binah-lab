#!/usr/bin/env python3
"""Mika EX interval inversion. Python >=3.10, stdlib, integer arithmetic.
This script does not import the simulator or read any live project data.
"""
from collections import defaultdict
from dataclasses import dataclass
from fractions import Fraction
from itertools import product
from pathlib import Path
import csv
import json
import re

HERE = Path(__file__).resolve().parent
SOURCE = json.loads((HERE/'snapshot.json').read_text(encoding='utf-8'))
HP = 7_000_000
SAND = Fraction(1376, 2376) + Fraction(1, 10)
CLEAR = Fraction(1376, 2376) + Fraction(1, 5)
HALF_STAT = Fraction(688, 1688) + Fraction(1, 5)
D = 10_000
INF = 10**15
UNKNOWN = (1, INF)
ALL = {'both','split','text','hp','kill'}
DIRECT = {'both'}
TEXTS = ALL - {'hp'}


@dataclass(frozen=True)
class Loadout:
    run: str
    gear: str
    base_range: tuple  # observed panel or stated scenario in effective flat attack
    nominal: int
    support: int      # used for displaying attack equivalent
    @property
    def city(self):
        return self.run == 'city'
    @property
    def hat(self):
        return 4500 if self.gear[0]=='8' else 4000
    @property
    def crit(self):
        return 20_000 + (2000 if self.gear[0]=='8' else 1800) + (2400 if self.gear[2]=='8' else 2100)


# base = flat student attack BEFORE gear multiplier + transferred support.
# Priors constrain the timing tests and one set of holdout predictions.
# Independent intervals and "noPrior" holdout results omit them.
BUILDS = [
    Loadout('city','888',(4118+840,4118+871),4118+860,860),
    Loadout('hestia','777',(3870+765,3870+765),3870+765,765),
    Loadout('snow','777',(3942+790,4041+790),4041+790,790),
    Loadout('snow','877',(3942+790,4041+790),4041+790,790),
]
MAIN = {p.run:p for p in BUILDS[:3]}


@dataclass(frozen=True)
class Hit:
    run: str
    volley: int
    part: int
    t0: float
    t1: float
    hp0: int   # last HP before the visible change
    hp1: int
    damage: int | None
    kind: str
    hp_start: int | None  # HP before first observed shot, NOT cast HP
    @property
    def key(self):
        return f'{self.volley}.{self.part:02d}'


def read():
    result = defaultdict(list)
    for burst in SOURCE['bursts']:
        run, volley, hits = (burst[k] for k in ('run','serial','hits'))
        assert len(hits)==11
        for j, row in enumerate(hits,1):
            _,t0,h0,_,t1,h1,d,k,_ = row
            assert 0<=h1<=h0<=HP and t0<t1
            if k in ('both','hp'):
                assert h0-h1==d
            if k in ('text','split'):
                assert 0<d<=h0-h1
            if k in ('mix','overlap'):
                assert d is None
            result[run].append(Hit(run,volley,j,t0,t1,h0,h1,d,k,hits[0][2]))
    # Third Snow tail is documented in the HP checkpoints only in this
    # snapshot. Overkill is shown, but the exact HP immediately before it isn't.
    x,y = SOURCE['videos']['snow']['checkpoints'][-2:]
    assert x[2]==728342 and y[2]==0 and not any(h.volley==3 for h in result['snow'])
    shown = int(re.search(r'(\d+,\d+)',y[3]).group(1).replace(',',''))
    result['snow'].append(Hit('snow',3,11,x[1],y[1],x[2],y[2],shown,'kill',None))
    return result


DATA = read()
DEFAULT = {
    ('city',1):(4,11),   # Himari + swimsuit Ui NS onsets
    ('city',2):(5,),     # Himari
    ('hestia',1):(5,), ('snow',1):(5,),    # Akane
    ('hestia',2):(3,3), ('snow',2):(2,2),  # Himari + Ako
}


def states(h, onset=None):
    s = DEFAULT.get((h.run,h.volley)) if onset is None else onset
    if h.run=='city':
        # A=Akane, M=Maki, H=Himari, F=NY Fuuka, W=Swim Ui EX, N=Swim Ui NS
        if h.volley==1:
            return 'AMFW' + ('H' if h.part>=s[0] else '') + ('N' if h.part>=s[1] else '')
        if h.volley==2:
            return 'AMFWN' + ('H' if h.part>=s[0] else '')
        return 'AMHFWN' if h.volley==3 else 'AMHFN'
    # C=Ako EX, U=regular Ui EX attack, replaced by H. Ako SS is always on.
    if h.volley==1:
        return 'MHC' + ('A' if h.part>=s[0] else '')
    if h.volley==2:
        return 'AM' + ('H' if h.part>=s[0] else 'U') + ('C' if h.part>=s[1] else '')
    return 'AMHC'


def nearest(x):
    return (x + D//2)//D


def factors(p, h, mask=None):
    """High damage = round(flat * rate/D) * num * (HP + h_before) / den."""
    m = states(h) if mask is None else mask
    rate = D + p.hat + 2660 + (1732 if p.city else 0)
    rate += 10503 if 'H' in m else 1613 if 'U' in m else 0
    crit = nearest(p.crit * (D + (3211*('F' in m) if p.city else 1732+7336*('C' in m)))) - 8000
    defense = nearest(5000 * (D-3775*('A' in m)-3489*('M' in m)))
    type_mult = 24940 + 7010*('W' in m) + 2891*('N' in m)
    num = 154036 * (5000 if h.part==11 else 500) * (8000 if p.city else 11000) * type_mult * 12426 * crit
    den = (D**5)*HP*(D+6*defense)
    return rate,num,den


def hp_range(h, mode):
    if mode=='first':
        if h.hp_start is None:
            raise ValueError("No first-shot HP was recorded")
        return h.hp_start,h.hp_start
    # Other damage sharing an interval may have preceded the shot.
    lo = 1 if h.kind=='kill' else h.hp1+(h.damage or 0)
    hi = h.hp0
    if mode=='percent':
        return lo//70000*70000,hi//70000*70000
    assert mode=='current'
    return lo,hi


def ceildiv(a,b):
    return -(-a//b)


def allowed(p,h,mask=None, *, mode='current', stable=SAND, tolerance=0):
    """Exact inverse for integer round-half-up ATK and floor damage.
    tolerance is a relative reading tolerance in basis points (stress only).
    With an unresolved mixed interval, this yields an upper bound ONLY if
    the shot is assumed to have landed. No such assumption in primary fit.
    """
    rate,num,den = factors(p,h,mask)
    hp_lo,hp_hi = hp_range(h,mode)
    d = h.damage
    a = (d or 0)*(D-tolerance)//D
    b = ceildiv((d if d is not None else h.hp0-h.hp1)*(D+tolerance),D)
    need_atk = ceildiv(a*den,num*(HP+hp_hi))
    max_atk = ((b+1)*den*stable.denominator-1)//(num*(HP+hp_lo)*stable.numerator)
    least = ceildiv(need_atk*D-D//2,rate)
    most = ((max_atk+1)*D-D//2-1)//rate
    return max(1,least),most


def envelope(p,h,flat,mask=None, *, mode='current',stable=SAND):
    rate,num,den = factors(p,h,mask)
    hp_lo,hp_hi = hp_range(h,mode)
    a = nearest(flat[0]*rate)*num*(HP+hp_lo)*stable.numerator//(den*stable.denominator)
    b = nearest(flat[1]*rate)*num*(HP+hp_hi)//den
    return a,b


def intersection(*pairs):
    return max(x for x,_ in pairs), min(y for _,y in pairs)


def nonempty(i):
    return i[0]<=i[1]


def within(x,i):
    return i[0]<=x<=i[1]


def fmt(i):
    return f'{i[0]}–{i[1]}' if nonempty(i) else '∅'


def fit(p,hits,**kw):
    intervals = [(allowed(p,h,**kw),h.key) for h in hits]
    lb = max(intervals,key=lambda z:z[0][0])
    ub = min(intervals,key=lambda z:z[0][1])
    return (lb[0][0],ub[0][1]), lb[1],ub[1]


def rows(p,subset=ALL,phase='all'):
    return [h for h in DATA[p.run] if h.kind in subset and
            (phase=='all' or (h.volley<=2)==(phase=='train'))]



# Recover switches from the damage record alone, holding other channels
# unchanged as specified in states(). k=12 denotes "after all 11 hits".
SCHEDULE = {
    ('city',1):'HN',('city',2):'H',
    ('hestia',1):'A',('hestia',2):'HC',
    ('snow',1):'A',('snow',2):'HC',
}


def possible(p,volley,*,mixed=False,prior=True,subset=ALL,stable=SAND,no_ui=False):
    group = [h for h in DATA[p.run] if h.volley==volley
             and (h.kind in subset or (mixed and h.kind=='mix'))]
    switches = SCHEDULE.get((p.run,volley))
    if switches:
        options = list(product(range(1,13),repeat=len(switches)))
    else:
        letters = 'AMHFWN' if p.city else 'AMHCU'
        options = [''.join(c for i,c in enumerate(letters) if mask & 1<<i)
                   for mask in range(1<<len(letters))]
        options = [s for s in options if not ('U' in s and 'H' in s)]
    result = {}
    for option in options:
        common = p.base_range if prior else UNKNOWN
        for h in group:
            mask = states(h,option) if switches else option
            if no_ui:
                mask = mask.replace('U','')
            common = intersection(common,allowed(p,h,mask,stable=stable))
            if not nonempty(common):
                break
        if nonempty(common):
            result[option] = common
    return result


def print_switches(p,volley,ans):
    if not ans:
        return '∅'
    keys = SCHEDULE.get((p.run,volley))
    if not keys:
        return '|'.join(ans)
    def compact(nums):
        ordered=sorted(set(nums))
        if len(ordered)>2 and ordered[-1]-ordered[0]+1==len(ordered):
            return f'{ordered[0]}–{ordered[-1]}'
        return '/'.join(map(str,ordered))
    return ' '.join(k+compact(option[i] for option in ans) for i,k in enumerate(keys))



def tick(x):
    return int(x*30+.5)


def collect_timing():
    # Payment windows come from the source trace, not a fitted model schedule.
    # Under first-effective-tick convention, an inactive -> active transition
    # requires last_inactive < payment + effective_delay <= first_active.
    channels = [('HC','hestia',2,3,53.767,53.834,2),
                ('H','city',2,5,57.634,57.667,1),
                ('H','city',1,4,37.100,37.167,1),
                ('A','snow',1,5,31.100,31.167,1),
                ('A','hestia',1,5,31.667,31.767,1)]
    records = []
    for names,run,v,j,c0,c1,n in channels:
        times={row[1] for row in SOURCE['traces'][run]}
        assert c0 in times and c1 in times
        x,y = [h for h in DATA[run] if h.volley==v and h.part in (j-1,j)]
        a,b,c,d = tick(x.t0)+1,tick(x.t1),tick(y.t0)+1,tick(y.t1)
        i,k = tick(c0)+1,tick(c1)
        assert i+n-1<=k
        # Earliest feasible common delay assumes latest n distinct fees.
        feasible=(a+1-(k-n+1), d-(i+n-1))
        robust=(b+1-i, c-k)
        records.append(dict(run=run, volley=v, firstActive=j, channels=names,
                            feeFirst=i, feeLast=k, lastHitFirst=a, lastHitLast=b,
                            nextHitFirst=c, nextHitLast=d,
                            feasibleLo=feasible[0], feasibleHi=feasible[1],
                            robustLo=robust[0], robustHi=robust[1]))
    common = []
    for subset in (records[:3],records[3:]):
        possible_delay=intersection(*[(r['feasibleLo'],r['feasibleHi']) for r in subset])
        robust_delay=intersection(*[(r['robustLo'],r['robustHi']) for r in subset])
        common.append((possible_delay,robust_delay))
        print('delays',subset[0]['channels'],fmt(possible_delay),fmt(robust_delay))
    assert common == [((31,34),(31,31)),((37,47),(40,45))]
    x,y = [h for h in DATA['snow'] if h.volley==2 and h.part in (1,2)]
    fee_rows=[]
    for delay in range(common[0][0][0],common[0][0][1]+1):
        for exact in (False,True):
            start=(tick(x.t1) if exact else tick(x.t0)+1)+1-delay
            last=(tick(y.t0)+1 if exact else tick(y.t1))-delay
            fee_rows.append(dict(delay=delay,commonToAllReads=bit(within(delay,common[0][1])),
                                 rule='all' if exact else 'some',
                                 firstTick=start,lastTick=last,
                                 firstSec=f'{start/30:.3f}',lastSec=f'{last/30:.3f}',
                                 pairs=(last-start+1)*(last-start)//2))
    return records,fee_rows


def write(name,values):
    with (HERE/name).open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.DictWriter(f,fieldnames=values[0].keys())
        w.writeheader()
        w.writerows(values)


def bit(z):
    return int(bool(z))


def stable_cap(p,group,base,mode):
    caps=[]
    for h in group:
        r,n,d=factors(p,h)
        lo,_=hp_range(h,mode)
        caps.append((Fraction((h.damage+1)*d,nearest(r*base)*n*(HP+lo)),h.key))
    cap,key=min(caps)
    return round(float(cap),7),key


def relaxation(p,group,mode,prior):
    # Smallest symmetric per-reading relative tolerance in 1 bp steps
    # allowing a single common base attack. Not an error estimate.
    a,b=-1,10000
    while b-a>1:
        mid=(a+b)//2
        span=fit(p,group,mode=mode,tolerance=mid)[0]
        if nonempty(intersection(span,prior)):
            b=mid
        else:
            a=mid
    return b


def sensitivity(p):
    records=[]
    group=[h for h in rows(p) if h.hp_start is not None]
    for mode,low,label in [('current',SAND,'按段'),('first',SAND,'锁首段'),
                           ('percent',SAND,'HP向下取整到1%'),
                           ('current',CLEAR,'不减稳定率'),
                           ('current',HALF_STAT,'稳定值减半'),
                           ('first',HALF_STAT,'锁首段且稳定值减半')]:
        span,lo,hi=fit(p,group,mode=mode,stable=low)
        cap,key=stable_cap(p,group,span[0],mode)
        records.append(dict(run=p.run,gear=p.gear,case=label,count=len(group),
            minimum=round(float(low),7),baseLo=span[0],baseHi=span[1],
            lowKey=lo,highKey=hi,feasible=bit(nonempty(span)),
            withPrior=fmt(intersection(span,p.base_range)),
            maxStabilityFloorExclusive=cap,capKey=key,
            bpFree=relaxation(p,group,mode,UNKNOWN) if low==SAND else '',
            bpPrior=relaxation(p,group,mode,p.base_range) if low==SAND else ''))
    return records


def validate(p,mode):
    # Keep round 3 onwards out of the attack fit. Known pre-hit HP is a
    # condition, never a trajectory forecast. Status assumptions are fixed.
    if mode=='first' and p.run=='snow':
        return []
    train = rows(p,ALL,'train')
    test = rows(p,ALL,'test')
    span=fit(p,train,mode=mode)[0]
    prior=intersection(span,p.base_range)
    assert nonempty(prior)
    result=[]
    for h in test:
        lo,hi=envelope(p,h,prior,mode=mode)
        a,b=envelope(p,h,(p.nominal,p.nominal),mode=mode)
        unbounded=envelope(p,h,span,mode=mode)
        result.append(dict(run=p.run,gear=p.gear,hpMode=mode,trainN=len(train),
                           fitLo=span[0],fitHi=span[1],
                           priorLo=prior[0],priorHi=prior[1],
                           volley=h.volley,part=h.part,observation=h.damage,
                           predictedMin=lo,predictedMax=hi,compatible=bit(lo<=h.damage<=hi),
                           point=p.nominal,pointLo=a,pointHi=b,pointOK=bit(a<=h.damage<=b),
                           noPriorLo=unbounded[0],noPriorHi=unbounded[1],
                           noPriorOK=bit(within(h.damage,unbounded))))
    return result


def summarize(p):
    result=[]
    for rule,subset,phase,bp in [('前两发',ALL,'train',0),('全部',ALL,'all',0),
                              ('飘字且血差相符',DIRECT,'all',0),('去除纯血差',TEXTS,'all',0),
                              ('±0.1%',ALL,'all',10),('±0.5%',ALL,'all',50),
                              ('±1%',ALL,'all',100)]:
        hits=rows(p,subset,phase)
        span,lo,hi=fit(p,hits,tolerance=bp)
        assert nonempty(span)
        prior=intersection(span,p.base_range)
        as_panel=tuple(nearest((x-p.support)*(D+p.hat)) for x in span)
        result.append(dict(run=p.run,gear=p.gear,subset=rule,n=len(hits),
                           flatLo=span[0],flatHi=span[1],lowKey=lo,highKey=hi,
                           nominal=p.nominal,nominalOK=bit(within(p.nominal,span)),
                           priorLo=p.base_range[0],priorHi=p.base_range[1],
                           jointFlat=fmt(prior),assumedSupport=p.support,
                           panelAtFixedSupport=fmt(as_panel),
                           supportAtFixedPanel=fmt(tuple(x-(p.nominal-p.support) for x in span))
                                                if p.run!='snow' else ''))
    return result


def growth(a,b,lv):
    return a + nearest((b-a)*(((lv-1)*D+49)//99))


def mika_atk(level,bond,weapon):
    ranks = [1,5,10,15,20,30,40,50]
    favor = sum(max(0,min(bond,hi)-lo)*x for lo,hi,x in
                zip(ranks,ranks[1:],[3,4,5,7,2,3,4]))
    return ceildiv(growth(247,2477,level)*153,100) + growth(109,1088,weapon) + favor


def equipment():
    # Scenario checks, keeping student-level and bond fixed. Tiers not read
    # from the footage are hypotheses. The middle item does not change damage.
    cases=[]
    city=MAIN['city']
    t7=Loadout('city','887',city.base_range,city.nominal,city.support)
    for p in BUILDS + [t7]:
        group=rows(p)
        fmin,fmax=fit(p,group)[0]
        _,lv,_,wl,bond,_,panel,_,_=SOURCE['panels'][p.run][1]
        for w in range(40,51) if p.run=='snow' else [wl]:
            base=mika_atk(lv,bond or 50,w)
            atk=nearest(base*(D+p.hat))
            if panel:
                assert panel==atk
            prior=tuple(base+s for s in ((840,871) if p.city else (p.support,)*2))
            assert intersection(prior,p.base_range)==prior
            cases.append(dict(run=p.run,gear=p.gear,level=lv,bond=bond or 50,
                              weaponLevel=w,weaponATK=growth(109,1088,w),flatBeforeSupport=base,
                              panel=atk,requiredSupportLo=fmin-base,requiredSupportHi=fmax-base,
                              priorSupportLo=prior[0]-base,priorSupportHi=prior[1]-base,
                              feasible=bit(nonempty(intersection(prior,(fmin,fmax)))),
                              toleranceBp=relaxation(p,group,'current',prior)))
    return cases


def first_bullet():
    result=[]
    for p in BUILDS[1:]:
        h=next(x for x in rows(p) if x.volley==2 and x.part==1)
        for mask in ('AM','AMU','AMH','AMC','AMUC','AMHC'):
            lo,hi=envelope(p,h,p.base_range,mask)
            result.append(dict(run=p.run,gear=p.gear,observed=h.damage,mask=mask,
                               low=lo,high=hi,possible=bit(lo<=h.damage<=hi)))
    return result


def blind_search():
    """Scan held-out City with only the first two rounds' flat ATK bounds.
    No equipment prior or presumed active attack buffs for rounds 3 and 4.
    Test all 64 constant sets, then all 64*6*10 single-toggle schedules.
    """
    p=MAIN['city']
    letters='AMHFWN'
    names=[''.join(x for k,x in enumerate(letters) if 1<<k & m) for m in range(64)]
    result=[]
    for mode,stable in [('current',SAND),('first',SAND),('first',HALF_STAT)]:
        train=fit(p,rows(p,phase='train'),mode=mode,stable=stable)[0]
        for v in (3,4):
            group=[h for h in rows(p,phase='test') if h.volley==v]
            bounds={ (h.part,m): allowed(p,h,name,mode=mode,stable=stable)
                     for h in group for m,name in enumerate(names) }
            for toggles in (0,1):
                found=[]
                tried=0
                for start,name in enumerate(names):
                    options=[(12,start)] if not toggles else [
                        (k,start^(1<<i)) for i in range(6) for k in range(2,12)]
                    for k,end in options:
                        tried+=1
                        span=intersection(train,*[bounds[h.part,start if h.part<k else end] for h in group])
                        if nonempty(span):
                            path=name if not toggles else f'{name}→{names[end]}@{k}'
                            found.append(f'{path} ({fmt(span)})')
                assert tried==(3840 if toggles else 64)
                if stable==SAND and mode=='first' and v==4:
                    assert not found
                result.append(dict(hpMode=mode,minStability=round(float(stable),7),
                    trainFlat=fmt(train),volley=v,changes=toggles,tried=tried,
                    feasible=len(found),schedules=' | '.join(found) or '∅'))
    return result


def validate_inverse(p,h):
    # Verify both interval endpoints and the adjacent rejected integers with
    # the forward formula. Includes every eligible packet in every gear case.
    modes=['current','percent']+(['first'] if h.hp_start is not None else [])
    for mode in modes:
        for stable in (SAND,CLEAR,HALF_STAT):
            span=allowed(p,h,mode=mode,stable=stable)
            a,b=span
            for f in [a-1,a,b,b+1]:
                assert within(h.damage,envelope(p,h,(f,f),mode=mode,stable=stable))==within(f,span)


def per_packet(p):
    result=[]
    for h in DATA[p.run]:
        used=h.kind in ALL
        a,b=allowed(p,h) if used else ('','')
        lo,hi=envelope(p,h,(p.nominal,p.nominal))
        if used:
            validate_inverse(p,h)
        result.append(dict(run=h.run,gear=p.gear,volley=h.volley,part=h.part,
                    t0=h.t0,t1=h.t1,hp0=h.hp0,hp1=h.hp1,kind=h.kind,
                    observation=h.damage,assumed=states(h),used=bit(used),
                    nominalFlat=p.nominal,nominalMin=lo,nominalMax=hi,
                    flatLo=a,flatHi=b,compatible=bit(lo<=h.damage<=hi) if used else ''))
    return result


def switch_report(p):
    result=[]
    for v in sorted({h.volley for h in DATA[p.run]}):
        entry={'run':p.run,'gear':p.gear,'volley':v}
        for key,params in [('main',{}),('mixIfLanded',{'mixed':True}),
                           ('directOnly',{'subset':DIRECT}),
                           ('halfStat',{'stable':HALF_STAT})]:
            if not any(h.volley==v for h in rows(p,params.get('subset',ALL))):
                entry[key]='无对应金额'
            else:
                ans=possible(p,v,**params)
                entry[key]=print_switches(p,v,ans)
        result.append(entry)
    return result


def main():
    for name,func in [('ranges',summarize),('packets',per_packet),
                      ('alternatives',sensitivity),('switches',switch_report)]:
        write(name+'.csv',[r for p in BUILDS for r in func(p)])
    held=[r for p in BUILDS for mode in ('current','first','percent') for r in validate(p,mode)]
    write('holdout.csv',held)
    records,fees=collect_timing()
    write('timing.csv',records)
    write('snow-fee.csv',fees)
    write('equipment.csv',equipment())
    write('second-opener.csv',first_bullet())
    write('blind-city.csv',blind_search())
    for p in BUILDS:
        group=rows(p)
        train=fit(p,rows(p,ALL,'train'))[0]
        test=rows(p,ALL,'test')
        jointly=intersection(train,p.base_range,fit(p,test)[0])
        print(p.run,p.gear,'n',len(group),'train',fmt(train),'test',len(test),
              'all',fmt(fit(p,group)[0]),'joint with prior',fmt(jointly))
        assert within(p.nominal,jointly)
        assert fit(p,rows(p,DIRECT))[0]==fit(p,group)[0]
        assert not nonempty(fit(p,group,stable=CLEAR)[0])
    city=MAIN['city']
    t7=Loadout('city','887',city.base_range,city.nominal,city.support)
    print('City T7 watch',fmt(fit(t7,rows(t7))[0]))
    assert not nonempty(fit(city,rows(city),mode='first')[0])
    q=[r for r in held if r['run']=='city' and r['hpMode']=='first' and not r['compatible']]
    assert [(r['volley'],r['part']) for r in q]==[(4,8),(4,10)]
    assert not possible(MAIN['hestia'],2,no_ui=True)
    assert possible(MAIN['snow'],2,no_ui=True)
    print('Checks passed.')


if __name__=='__main__':
    main()

