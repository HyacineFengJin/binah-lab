"""Timing and HP stress tests against the frozen six-video sample.
Python >=3.10, standard library. The optional JS exporter is not required.
"""
from collections import Counter, defaultdict
from functools import lru_cache
from itertools import product
from math import floor, ceil
from compare import SAMPLE, V, NAME, csvfile, S, TOTAL, hp_mult

ORDER='AMHUCFWN'
def tick(s):
    return int(30*s+.5)


def fmt(keys):
    return ' '.join(str(i) for i in keys)


def key(v,h):
    return f'{v.id}.{h.i:02d}'


@lru_cache(None)
def hp_band(v,h,state):
    c=h.weight*v.base(state)
    # d=floor(c*r*(1+HP/total)), S<=r<=1. Inclusive integer HP bounds.
    return (max(1,ceil(TOTAL*(h.amount/c-1))),
            min(TOTAL,ceil(TOTAL*((h.amount+1)/(S*c)-1))-1))


def support(v,h,state):
    a,b=h.hp
    l,r=hp_band(v,h,state)
    return max(a,l)<=min(b,r)


def hp_stress():
    rows=[]
    for v in V:
        for h in v.sample:
            a,b=h.hp
            l,r=hp_band(v,h,h.state)
            assert max(a,l)<=min(b,r)
            # Maximum damage from other sources within +/- 15 ticks of the
            # kill interval, conditional on the nominal event calendar.
            other=v.cfg['policyFacts']['windows'][v.serial-1]['other']
            cap=sum(x[2] for x in other) if h.quality=='kill' else None
            cap_min=max(a,b-cap) if cap is not None else a
            lo,hi=v.bounds(h)
            k=v.coeff(h)
            margin=min(a-l,r-b)
            upper_slack=int(k*hp_mult(a))-h.amount
            lower_slack=h.amount-int(S*k*hp_mult(b))
            rows.append(dict(packet=key(v,h),kind=h.quality,amount=h.amount,
                hp0=h.hp0,hp1=h.hp1,drop=h.hp0-h.hp1,preLo=a,preHi=b,
                allowedLo=l,allowedHi=r,allOrders=int(a>=l and b<=r),
                unitLo=lo,unitHi=hi,slack=margin,
                otherMax15=cap,calendarPreLo=cap_min,calendarAll=int(cap_min>=l and b<=r),
                nearDamageEdge=min(upper_slack,lower_slack),upperSlack=upper_slack,lowerSlack=lower_slack,
                scaleDeltaMin=round(float(100*(h.amount/(k*hp_mult(a))-1)),5),
                scaleDeltaMaxExcl=round(float(100*((h.amount+1)/(S*k*hp_mult(b))-1)),5)))
    rows.sort(key=lambda r:r['slack'])
    assert len(rows)==182 and sum(r['allOrders'] for r in rows)==179
    assert all(r['calendarAll'] for r in rows)
    return rows


class Calendar:
    """All cost windows at fixed loadout, operation order, opening and rate."""
    def __init__(self,r):
        self.r=r
        self.id=r['run']
        self.name=NAME[self.id]
        self.v=[v for v in V if v.run==self.id]
        self.p=p=r['policyFacts']
        self.steps=t=p['steps']
        self.ex=[i for i,x in enumerate(t) if x['x']==1]
        self.ref=tuple(q['ref'] for q in t)
        self.ev=p['ledgers']
        self.st=[(next(y['lag'] for y in self.ev if y['k']==k) if k!='C' or self.id!='city' else 31)
                 for k in 'HCA']
        self.schedule=list((v,h,i) for v,i in zip(self.v,self.ex) for h in v.shots)
        self.issue=[(v,h,i) for v,h,i in self.schedule if h.amount is not None]
        assert len(self.issue)==sum(x['compared'] for x in p['windows'])
        assert all(self.mask_at(h.tick,self.ref,self.st)==h.state for v,h,i in self.schedule)
        self.domains,self.dep=self.choices()
        self.free=self.variables()
        self.paths=self.collapsed()
        assert sum(self.paths.values())==p['recorded']==p['legal']

    def choices(self):
        p=self.p
        req=[]
        domains=[]
        paid=0
        for i,s in enumerate(self.steps):
            x=s['x']
            # No overcap anywhere between payments, even at latest readings.
            gross=lambda t:max(t-p['open'],0)*p['rate']/30
            assert gross(s['hi'])-paid<10
            options=[]
            for t in range(s['lo'],s['hi']+1):
                if x in (1,2,3) and any(a<=t<b for a,b,_ in p['moves']):
                    continue
                if gross(t)+1e-8>=paid+max(s['cost'],s['wait']):
                    options.append(t)
            # Only earlier instances of this card and its draw can lock it.
            constraints=[(i-1,p['minGap'])] if i else []
            for j,u in enumerate(self.steps[:i]):
                if u['x']==x:
                    constraints.append((j,p['lock'][x]))
                if u['next']==x:
                    constraints.append((j,p['refill']))
            req.append(constraints)
            domains.append(options)
            paid+=s['cost']
        # Trace costs identify a unique count of already paid cards, since
        # cumulative spending is strictly increasing and the bar never capped.
        total=[0]
        for s in self.steps:
            total.append(total[-1]+s['cost'])
        for t,n in p['traces']:
            plausible=[i for i,u in enumerate(total) if floor(min(10,gross(t)-u)+1e-8)==n]
            assert len(plausible)==1
            for i,values in enumerate(domains):
                domains[i]=[u for u in values if (u<=t)==(i<plausible[0])]
        # All discounts mature strictly before the next target EX; no timing
        # tested here can change the paid amount or which card gets the sale.
        assert all(s['ref'] in options for s,options in zip(self.steps,domains))
        q=p['deck'].copy()
        sale=0
        for i,s in enumerate(self.steps):
            x=s['x']
            assert x in q[:3] and q[3]==s['next']
            q[q.index(x)]=q.pop(3)
            q.append(x)
            price=p['baseCosts'][x]
            if x==1 and sale:
                price=(price+1)//2
                sale-=1
            if (x==0 and self.id!='city') or (x==4 and self.id=='city'):
                sale=2 if x==0 else 1
                lag=77 if sale==2 else 60
                next_ex=next((j for j in self.ex if j>i),None)
                if next_ex is not None:
                    assert max(domains[i])+lag+1<min(domains[next_ex])
            assert price==s['cost']
        return domains,req

    def variables(self):
        # Only source fees able to move an onset or expiry over a tested
        # hit are retained. The range covers every later stress test.
        keep=set(self.ex)
        for e in self.ev:
            k,i=e['k'],e['fee']
            if i<0: continue
            lo,hi={'H':(29,35),'C':(29,35),'A':(35,48)}.get(k,(e['lag']-1,e['lag']+1))
            a,b=min(self.domains[i])+lo,max(self.domains[i])+hi
            for v,h,j in self.schedule:
                t0=min(tick(h.t0)+1,min(self.domains[j])+h.tick-v.cost-1)
                t1=max(tick(h.t1),max(self.domains[j])+h.tick-v.cost+1)
                if any(a+off<=t1 and b+off>=t0 for off in (int(k=='A'),e['len'])):
                    keep.add(i)
        return keep

    def collapsed(self):
        # Exact weighted enumeration. Equal projected fee vectors produce
        # identical Mika states, but remain counted as distinct fee paths.
        cur=list(self.ref)
        hist=Counter()
        checks={i:[(j,n) for j,n in self.dep[i] if min(self.domains[i])<max(self.domains[j])+n]
                for i in range(len(cur))}
        used=self.free|{i for i,z in checks.items() if z}|{j for z in checks.values() for j,n in z}
        def recurse(i,weight):
            if i==len(cur):
                hist[tuple(cur)]+=weight
                return
            if i not in used:
                return recurse(i+1,weight*len(self.domains[i]))
            for value in self.domains[i]:
                if all(value>=cur[j]+n for j,n in checks[i]):
                    cur[i]=value
                    recurse(i+1,weight)
        recurse(0,1)
        return hist

    def mask_at(self,t,path,lags,mark=0):
        active={}
        for e in self.ev:
            k=e['k']
            if k=='M':
                start=e['ref']+mark
            else:
                lag=lags['HCA'.index(k)] if k in 'HCA' else e['lag']
                start=path[e['fee']]+lag
            if t<start+(k=='A'): continue
            channel='attack' if k in 'HU' else k
            if channel not in active or active[channel][0]<=start:
                active[channel]=(start,k,start+e['len'])
        return ''.join(sorted((k for s,k,z in active.values() if t<z),key=ORDER.index))

    def ontime(self,path,tail,pad):
        for v,h,i in self.schedule:
            t=path[i]+(tail if h.i==11 else h.tick-v.cost)
            if not tick(h.t0)+1-pad<=t<=tick(h.t1)+pad:
                return False
        return True

    def filtered(self,tail=126,pad=None):
        return {path:n for path,n in self.paths.items() if pad is None or self.ontime(path,tail,pad)}


GRID=list(product(range(30,35),range(30,35),range(36,48)))
FULL=(1<<len(GRID))-1
LAGIDX={q:1<<i for i,q in enumerate(GRID)}
BITS={k:{lag:sum(LAGIDX[g] for g in GRID if g[i]==lag) for lag in set(q[i] for q in GRID)}
      for i,k in enumerate('HCA')}
COMMON=sum(LAGIDX[g] for g in GRID if g[2]>=37)


def channel_vectors(c,path,t):
    """Disjoint bit sets group all 300 lag assignments by active state."""
    def active(e,lag):
        if e['k']=='M':
            start=e['ref']
        else:
            start=path[e['fee']]+lag
        return start,start+(e['k']=='A')<=t<start+e['len']
    fixed=''
    axes=[]
    for k in 'HCA':
        group=[e for e in c.ev if e['k']==k or k=='H' and e['k']=='U']
        states=defaultdict(int)
        for lag,subset in BITS[k].items():
            # Last effective spell wins even if the later one subsequently
            # expired. In particular, Ui's old EX must not return after Himari.
            latest=-1
            mask=''
            for e in group:
                start,inside=active(e,e['lag'] if e['k']=='U' else lag)
                if t>=start+(k=='A') and start>=latest:
                    latest=start
                    mask=e['k'] if inside else ''
            states[mask]|=subset
        axes.append(states)
    for e in c.ev:
        k=e['k']
        if k in 'MWFN' and active(e,e['lag'])[1] and k not in fixed:
            fixed+=k
    result={}
    for h,a in axes[0].items():
        for cc,b in axes[1].items():
            for ak,z in axes[2].items():
                mask=''.join(sorted(fixed+h+cc+ak,key=ORDER.index))
                result[mask]=a&b&z
    assert sum(result.values())==FULL
    return result


def fees(c):
    rows=[]
    for tail,pad in [(126,None),(126,0),(125,0),(126,1)]:
        paths=c.filtered(tail,pad)
        failures=Counter()
        n_ok=0
        for path,n in paths.items():
            bad=set()
            for v,h,i in c.issue:
                t=path[i]+(tail if h.i==11 else h.tick-v.cost)
                m=c.mask_at(t,path,c.st)
                if not support(v,h,m):
                    bad.add(key(v,h))
            if not bad:n_ok+=n
            failures.update({k:n for k in bad})
        rows.append(dict(run=c.name,paths=c.p['legal'],feeReads=len(c.p['traces']),
            eligible=sum(paths.values()),tail=tail,pad=pad if pad is not None else '不限制',
            canExplainAll=n_ok,affected=fmt(k+'×'+str(n) for k,n in failures.items())))
    return rows


def scan(c,observed):
    paths=c.filtered(126,1)
    ref=LAGIDX[tuple(c.st)]
    jitter=sum(LAGIDX[g] for g in GRID if all(abs(x-y)<=1 for x,y in zip(g,c.st)))
    rows=[]
    # Discrete possibilities are counted, never given probabilistic weights.
    # 'possible' chooses one hit time per window, 'always' takes every time.
    all_legs=0
    some_legs=0
    at_ref=0
    robust_ref=0
    aggregate={}
    witness={}
    stable_total=FULL
    possible_total=0
    for path,n in paths.items():
        good=FULL
        robust=FULL
        for v,h,i in c.issue:
            center=path[i]+h.tick-v.cost
            times=[center] if not observed else range(max(tick(h.t0)+1,center-1),
                                                      min(tick(h.t1),center+1)+1)
            assert times
            some=0
            every=FULL
            for t in times:
                states=channel_vectors(c,path,t)
                assert states[c.mask_at(t,path,c.st)]&ref
                valid=0
                for mask,bits in states.items():
                    if support(v,h,mask):
                        valid|=bits
                    elif bits&jitter:
                        tag=key(v,h)
                        delta=tuple((j+1,x) for j,x in enumerate(path) if x!=c.ref[j])
                        rank=(not bool(bits&ref),len(delta),abs(t-center),t)
                        if (tag,mask) not in witness or rank<witness[tag,mask][0]:
                            g=min((g for g in GRID if LAGIDX[g]&jitter&bits),
                                key=lambda g:sum(abs(x-y) for x,y in zip(g,c.st)))
                            l,r=h.hp
                            cap=h.weight*v.base(mask)
                            witness[tag,mask]=(rank,dict(run=c.name,part=tag,kind=h.quality,
                                 observed=int(observed),amount=h.amount,refMask=h.state,
                                 wrongMask=mask,low=int(S*cap*hp_mult(l)),high=int(cap*hp_mult(r)),
                                 fees=' '.join(f'{j}@{x}' for j,x in delta) or '推荐',
                                 hitTick=t,H=g[0],C=g[1],A=g[2]))
                some|=valid
                every&=valid
            good&=some
            robust&=every
            tag=key(v,h)
            if tag not in aggregate:aggregate[tag]=[0,FULL,0,0]
            a=aggregate[tag]
            a[0]|=some
            a[1]&=every
            a[2]+=n*bool(some&ref)
            a[3]+=n*bool(every&ref)
        possible_total|=good
        stable_total&=robust
        at_ref+=n*bool(good&ref)
        robust_ref+=n*bool(robust&ref)
        some_legs+=n*(good&jitter).bit_count()
        all_legs+=n*(robust&jitter).bit_count()
    n_all=sum(paths.values())
    for subset,code in [(ref,'推荐延迟'),(jitter,'各延迟±1'),(COMMON,'共用候选')]:
        risk=[tag for tag,v in aggregate.items() if v[1]&subset!=subset]
        rows.append(dict(run=c.name,observed=int(observed),test=code,
            eligiblePaths=n_all,lagChoices=subset.bit_count(),
            possibleCombos=at_ref if subset==ref else some_legs if subset==jitter else '',
            alwaysCombos=robust_ref if subset==ref else all_legs if subset==jitter else '',
            someLagSets=(possible_total&subset).bit_count(),
            everyLagSets=(stable_total&subset).bit_count(),nAmounts=len(c.issue),
            guaranteed=len(c.issue)-len(risk),sensitive=fmt(risk)))
    return rows,[z[1] for z in witness.values()],possible_total,stable_total


def unified(calendars,observed):
    rows=[]; scenarios=[]; examples=[]
    for c in calendars:
        stats,pairs,possible,robust=scan(c,observed)
        rows+=stats
        examples+=pairs
        scenarios.append((c.name,possible,robust))
    common=[]
    for lag,bit in LAGIDX.items():
        if not bit&COMMON:continue
        failed=[name for name,u,v in scenarios if not u&bit]
        fragile=[name for name,u,v in scenarios if not v&bit]
        common.append(dict(observed=int(observed),H=lag[0],C=lag[1],A=lag[2],
               passingRuns=len(scenarios)-len(failed),failed=fmt(failed),
               robustRuns=len(scenarios)-len(fragile),fragile=fmt(fragile)))
    return rows,examples,common


def residual_stress():
    rows=[]
    for v in V:
        for h in v.sample:
            if h.quality not in ('hp','split'):
                continue
            factor=v.coeff(h)
            small=h.hp0-h.hp1-h.amount
            # Keep other visible digits fixed; recompute the residual from
            # two independently uncertain endpoints. Since factor/TOTAL < 1,
            # opposite corners give the two worst possible inequalities.
            assert 0<factor<TOTAL
            def compatible(error):
                lo=int(factor*S*hp_mult(h.hp0-error))
                hi=int(factor*hp_mult(h.hp0+error-small))
                return lo<=h.amount-2*error and h.amount+2*error<=hi
            left,right=0,(h.amount+1)//2
            assert compatible(left) and not compatible(right)
            while left+1<right:
                e=(left+right)//2
                if compatible(e):left=e
                else:right=e
            # If the HP-only amount conceals an unassigned extra drop, how
            # much can be removed with no violation for any same-window order?
            spare=h.amount-int(factor*S*hp_mult(h.hp0))
            rows.append(dict(part=key(v,h),kind=h.quality,amount=h.amount,other=small,
                firstError=right,allowForeignIfHP=spare if h.quality=='hp' else ''))
    return sorted(rows,key=lambda r:r['firstError'])


def noncore(c):
    # For unexamined lag dimensions prove no independent crossing within the
    # one-tick stress. W, F and N re-applications with equal values can overlap.
    # For U we also check order versus H. No mark is moved to another cycle.
    for k in 'UMFWN':
        spans=[]
        for e in c.ev:
            if e['k']!=k:continue
            if k=='M':
                lo,hi=e['observed'] or [e['ref']-1,e['ref']+1]
            else:
                dom=c.domains[e['fee']]
                lo,hi=min(dom)+e['lag']-1,max(dom)+e['lag']+1
            if k=='U':
                for x in c.ev:
                    if x['k']!='H':continue
                    hdom=c.domains[x['fee']]
                    assert hi<min(hdom)+30 or lo>max(hdom)+34
            spans.append((lo,hi,e['len']))
        for v,h,i in c.schedule:
            a=min(c.domains[i])+h.tick-v.cost-1
            b=max(c.domains[i])+h.tick-v.cost+1
            for t in range(a,b+1):
                certain=any(hi<=t<lo+d for lo,hi,d in spans)
                possible=any(lo<=t<hi+d for lo,hi,d in spans)
                assert certain==possible,(key(v,h),k,t,spans)


def direct_lags(calendars):
    # Shared lag checks using the original fee times. Also scan one variable
    # at a time, retaining the other two recommended inputs in each run.
    rows=[]
    for name,axis,domain in [('H',0,range(30,35)),('C',1,range(30,35)),('A',2,range(37,48))]:
        for a in domain:
            bad=[]
            for c in calendars:
                q=c.st.copy()
                q[axis]=a
                bad.extend(key(v,h) for v,h,i in c.issue
                           if not support(v,h,c.mask_at(h.tick,c.ref,q)))
            rows.append(dict(channel=name,lag=a,count=182-len(bad),failed=fmt(bad)))
    for lag in [(31,31,40),(31,32,39),(32,32,39),(30,30,37)]:
        for c in calendars:
            bad=[key(v,h) for v,h,i in c.issue if not support(v,h,c.mask_at(h.tick,c.ref,lag))]
            rows.append(dict(channel=c.name,lag=fmt(lag),count=len(c.issue)-len(bad),failed=fmt(bad)))
    return rows


def main():
    import compare
    compare.main()
    calendars=[Calendar(r) for r in SAMPLE['runs']]
    recompiled={(h,c,a):n for h,c,a,n,count in SAMPLE['recompiled'] if count==206}
    assert len(recompiled)==275
    for c in calendars:noncore(c)
    X=[];Y=[];Z=[]
    for observed in (False,True):
        x,y,z=unified(calendars,observed)
        for r in z:
            q=(r['H'],r['C'],r['A'])
            if not observed:
                total=sum(support(v,h,c.mask_at(h.tick,c.ref,q))
                          for c in calendars for v,h,i in c.issue)
                assert total==recompiled[q]
                r.update(fixedFeeAll=int(total==182),fixedFeeCount=total)
            else:r.update(fixedFeeAll='',fixedFeeCount='')
        X+=x
        Y+=y
        Z+=z
    rows=[r for c in calendars for r in fees(c)]
    assert all(r['eligible']>0 for r in rows if r['pad']==1)
    assert sum(r['passingRuns']==6 for r in Z if not r['observed'])==6
    assert sum(r['passingRuns']==6 for r in Z if r['observed'])==9
    assert not any(r['robustRuns']==6 for r in Z)
    assert sum(r['fixedFeeAll']==1 for r in Z)==6
    for r in Y:
        v,h=next((v,h) for v in V for h in v.sample if key(v,h)==r['part'])
        r.update(video0=h.video1,video1=h.video2)
    table={'fees':rows,'sweep':X,'counterexamples':Y,'common':Z,
           'one-at-a-time':direct_lags(calendars),
           'hp-margin':hp_stress(),'residual':residual_stress()}
    for name,entries in table.items():csvfile(name,entries)
    print('Six runs, 19 EXs; 182 readable amounts, 27 unassigned mixtures.')
    print(sum(len(c.p['traces']) for c in calendars),'distinct fee observations')
    for r in (0,1):
        for t in ('推荐延迟','各延迟±1','共用候选'):
            print(r,t,sum(x['guaranteed'] for x in X if x['observed']==r and x['test']==t))


if __name__=='__main__':
    main()

