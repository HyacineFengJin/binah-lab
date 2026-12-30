"""Conditional Mika roll diagnostics. Python >=3.10, standard library only."""
import csv
import json
import math
import random
from dataclasses import dataclass, replace
from fractions import Fraction as F
from functools import lru_cache
from pathlib import Path
from statistics import mean

HERE=Path(__file__).resolve().parent
RUNS=json.loads((HERE/'snapshot.json').read_text(encoding='utf-8'))['runs']
NAME=dict(field='S39',hestia='上神',otogi='恋结',snow='踏雪',yumi='佑米子',city='市街')
TOTAL=7_000_000
S=F(1376,2376)+F(1,10)
D=10000


def write(name,rows):
    with (HERE/(name+'.csv')).open('w',newline='',encoding='utf-8-sig') as stream:
        writer=csv.DictWriter(stream,fieldnames=rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)


def pct(x):
    return round(100*float(x),7)


def near(q):
    return int(q+F(1,2))


@lru_cache(None)
def factor(panel,city,mask,tail):
    attack,hat,crit,support=panel
    flat=near(F(attack*100,100+hat))+support
    rate=D+100*hat+2660+1732*city+10503*('H' in mask)+1613*('U' in mask)
    power=near(F(flat*rate,D))
    bonus=D+1732*(not city)+7336*('C' in mask)+3211*('F' in mask)
    cm=near(F(crit*bonus,100))-8000
    armor=near(F(5000*(D-3775*('A' in mask)-3489*('M' in mask)),D))
    pierce=24940+7010*('W' in mask)+2891*('N' in mask)
    scale=F(154036,20000 if tail else 200000)
    return power*scale*F(8 if city else 11,10)*F(pierce,D)*F(12426,D)*F(cm,D)*F(D,D+6*armor)


@dataclass(frozen=True)
class Shot:
    run:str
    panel:tuple
    volley:int
    part:int
    v0:float
    t0:float
    hp0:int
    v1:float
    t1:float
    hp1:int
    d:int|None
    kind:str
    mask:str
    historic:float
    nearby:int|None

    @property
    def key(self):
        return f'{NAME[self.run]}#{self.volley}.{self.part:02d}'

    @property
    def tail(self):
        return self.part==11

    def peak(self,hp):
        return factor(self.panel,self.run=='city',self.mask,self.tail)*F(TOTAL+hp,TOTAL)

    def hpmin(self,limit=False):
        if self.kind=='kill':
            return max(1,self.hp0-self.nearby) if limit else 1
        return self.hp1+self.d

    def quantile(self,limit=False):
        a,b=self.peak(self.hpmin(limit)),self.peak(self.hp0)
        q0=max(0,(self.d/b-S)/(1-S))
        q1=min(1,((self.d+1)/a-S)/(1-S))
        return q0,q1

    def support(self):
        a,b=self.quantile()
        return a<b

    def roll(self,mode='hit',hp='high'):
        # Mode hit conditions only on hitting. Kill and paid additionally hold
        # observed lethal/nonlethal outcomes fixed. Paid also clips overkill.
        x=self.hp0 if hp=='high' else self.hpmin(True)
        high=self.peak(x)
        low=high*S
        d=self.d
        if mode!='hit':
            if self.kind=='kill':
                low=max(low,F(x))
                if mode=='paid':
                    return F(x),F(x),x
            else:
                high=min(high,F(x))
        assert low<high
        return low,high,d


ALL=[Shot(k,tuple(v['panel']),*r) for k,v in RUNS.items() for r in v['rows']]
KNOWN=[s for s in ALL if s.d is not None]
TAILS=[s for s in KNOWN if s.tail]


def details():
    result=[]
    for s in ALL:
        row=dict(part=s.key,video=s.v1,time=s.t1,kind=s.kind,hp0=s.hp0,hp1=s.hp1,
                 drop=s.hp0-s.hp1,raw=s.d,mask=s.mask,capAtHP0='',qLow='',qHigh='',
                 qHighLimit15='',hpMinLimit15='',effectiveAtHP0='')
        if s.d is not None:
            a,b=s.quantile()
            c,d=s.quantile(True)
            assert 0<=a==c<d<=b<=1
            row.update(capAtHP0=round(float(s.peak(s.hp0)),5),qLow=pct(a),qHigh=pct(b),
                       qHighLimit15=pct(d),hpMinLimit15=s.hpmin(True),
                       effectiveAtHP0=min(s.d,s.hp0))
        result.append(row)
    return result


def dist(groups):
    out=[]
    for name,shots in groups:
        for label,tail in [('前十段',False),('尾击',True)]:
            known=[s for s in shots if s.tail==tail and s.d is not None]
            missing=sum(s.tail==tail and s.d is None for s in shots)
            if not known:continue
            q=[s.quantile() for s in known]
            out.append(dict(run=name,part=label,n=len(q),missing=missing,raw=sum(s.d for s in known),
                meanLo=pct(mean(x[0] for x in q)),meanHi=pct(mean(x[1] for x in q)),
                meanHiLimit15=pct(mean(s.quantile(True)[1] for s in known)),
                above75Min=sum(x[0]>=F(3,4) for x in q),above75Max=sum(x[1]>F(3,4) for x in q)))
    return out


def floor_integral(x):
    m=int(x)
    return F(m*(m-1),2)+m*(x-m)


def expected(a,b):
    return a if a==b else (floor_integral(b)-floor_integral(a))/(b-a)


def cdf(widths,d):
    """Exact continuous CDF of a sum of independent uniforms [0,width).
    Scale to common integer units, use inclusion-exclusion and symmetry.
    """
    total=sum(widths)
    if d<=0:return F(0)
    if d>=total:return F(1)
    if d*2>total:return 1-cdf(widths,total-d)
    n=len(widths)
    scale=math.lcm(d.denominator,*(w.denominator for w in widths))
    steps=sorted(int(w*scale) for w in widths)
    def numerator(left,i=0):
        val=left**n
        for j in range(i,n):
            if steps[j]>=left:break
            val-=numerator(left-steps[j],j+1)
        return val
    return F(numerator(int(d*scale)),math.factorial(n)*math.prod(steps))


def test(shots,mode='hit',hp='high'):
    rolls=[s.roll(mode,hp) for s in shots]
    raw=sum(d for a,b,d in rolls)
    target=sum(b-d for a,b,d in rolls if b>a)
    widths=[b-a for a,b,d in rolls if b>a]
    n=len(widths)
    value=sum(expected(a,b) for a,b,d in rolls)
    # sum(floor X_i) <= sum X_i < sum(floor X_i)+n. A real sum >= T+n-1
    # guarantees an integer sum >= T. The two bounds agree for a single roll.
    low,high=cdf(widths,target-(n-1)),cdf(widths,target)
    assert 0<=low<=high<=1 and high-low<F(1,10000)
    return dict(n=len(shots),mode=mode,hp=hp,observed=raw,expected=round(float(value),3),
                excess=round(float(raw-value),3),pLo=pct(low),pHi=pct(high))


def groups():
    return ([(NAME[k],[s for s in ALL if s.run==k]) for k in RUNS]
          + [('两场六人面板',[s for s in ALL if s.run in ('hestia','otogi')]),
             ('全部',ALL),('只取飘字与血差吻合',[s for s in ALL if s.kind=='both']),
             ('排除击杀',[s for s in ALL if s.kind!='kill']),
             ('排除可拆与纯血差',[s for s in ALL if s.kind not in ('split','hp')])])


def trials():
    result=[]
    for name,raw in groups():
        shots=[s for s in raw if s.d is not None and s.tail]
        for mode in ('hit','kill','paid'):
            result.append(dict(run=name,**test(shots,mode)))
            if any(s.hp0>s.hpmin(True) for s in shots):
                result.append(dict(run=name,**test(shots,mode,'low15')))
    return result


def sensitivity():
    # All alternatives use the same event states and per-shot HP. An impossible
    # amount stays flagged even when testing a lower-bound ("at least") sum.
    panels={'field':[(5669,40,239,765),(5871,45,241,790)],
            'city':[(5971,45,244,840),(5971,45,244,871)],
            'snow':[(5657,40,239,790),(5519,40,239,790)],
            'yumi':[(5543,40,239,763),(5418,40,239,763)]}
    rows=[]
    def add(label,change,group):
        tails=[s for s in change if s.tail]
        bad=[s.key for s in change if not s.support()]
        row=dict(run=group,change=label,tested=len(change),compatible=len(change)-len(bad),
                 conflicts=' '.join(bad),tailSum='',tailExpected='',pLo='',pHi='')
        if not bad:
            q=test(tails)
            row.update(tailSum=q['observed'],tailExpected=q['expected'],pLo=q['pLo'],pHi=q['pHi'])
        rows.append(row)
    for run,options in panels.items():
        for p in [tuple(RUNS[run]['panel']),*options]:
            add('/'.join(map(str,p)),[replace(s,panel=p) for s in KNOWN if s.run==run],NAME[run])
    for offset in [-1000,1000]:
        # Only the three text/split tails are perturbed. Never treat the
        # full HP difference as a measured primary amount.
        for name,base in [('全部',KNOWN),('S39',[s for s in KNOWN if s.run=='field'])]:
            alt=[replace(s,d=min(s.hp0-s.hp1,s.d+offset))
                 if s.tail and s.kind in ('split','text') else s for s in base]
            add(f'叠字和拆分尾击 {offset:+}',alt,name)
    altpanel=(5871,45,241,790)
    add('仅 S39 改 T877',[replace(s,panel=altpanel) if s.run=='field' else s for s in KNOWN],'全部')
    return rows


def selection(ns=100000):
    """Counterfactual selection on the observable tail total within each run.
    Independent uniforms for readable, connected hits, with fixed kill flags.
    """
    seed=205239
    rng=random.Random(seed)
    groups=[[s for s in TAILS if s.run==run] for run in RUNS]
    out=[]
    for mode in ('hit','kill','paid'):
        ranges=[]
        observed=sum(s.roll(mode)[2] for s in TAILS)
        for group in groups:
            ranges.append([(float(a),float(b-a)) for a,b,d in (s.roll(mode) for s in group)])
        levels=(1,2,5)
        weights=[0]*3
        wins=[0]*3
        for _ in range(ns):
            results=[0]*3
            for interval in ranges:
                best=0
                for j in range(5):
                    value=0
                    for a,w in interval:
                        value+=int(a+w*rng.random())
                    best=max(best,value)
                    if j<2:results[j]+=best
                results[2]+=best
            for j,v in enumerate(results):
                wins[j]+=v>=observed
                weights[j]+=v
        for k,t,n in zip(levels,weights,wins):
            p=n/ns
            if k==1:
                expected_p=test(TAILS,mode)['pHi']/100
                assert abs(p-expected_p)<6*math.sqrt(expected_p*(1-expected_p)/ns)
            out.append(dict(mode=mode,drawsPerRun=k,seed=seed,trials=ns,
              mean=round(t/ns,1),observed=observed,exceedsOrEquals=n,
              pct=round(100*p,4),mcSEpct=round(100*math.sqrt(p*(1-p)/ns),4)))
    return out


def main():
    assert len(ALL)==209 and len(KNOWN)==182 and len(TAILS)==18
    assert all(s.support() and abs(float(s.peak(0))-s.historic)<1e-6 for s in KNOWN)
    assert all(s.d==s.hp0-s.hp1 for s in KNOWN if s.kind in ('both','hp'))
    assert all(s.d>s.hp0 and s.hp1==0 for s in KNOWN if s.kind=='kill')
    assert sum(s.d for s in TAILS)==15388156
    # Analytic validation with one and two U(0,1) draws.
    assert cdf([F(1)],F(1,3))==F(1,3)
    assert cdf([F(1),F(1)],F(1,2))==F(1,8)
    assert cdf([F(1),F(1)],F(3,2))==F(7,8)
    assert expected(F(1,3),F(7,3))==F(5,6)
    write('percentiles',details())
    write('summary',dist(groups()))
    sums=trials()
    write('totals',sums)
    write('sensitivity',sensitivity())
    write('selection',selection())
    for r in sums:
        if r['run']=='全部' and r['hp']=='high':
            print(r)


if __name__=='__main__':
    main()

