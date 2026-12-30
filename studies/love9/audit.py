#!/usr/bin/env python3
"""Independent checks for BV1pF411S7v1. Python >=3.10, no network or simulator."""
import csv
import json
from fractions import Fraction as Q
from itertools import product
from pathlib import Path

HERE = Path(__file__).resolve().parent
DB = json.loads((HERE/'stats.json').read_text(encoding='utf8'))
ORDER = dict(Ui='忧',Mika='未花',Akane='茜',Maki='真纪',Ako='亚子',Himari='日鞠')
with (HERE/'panels.csv').open(encoding='utf-8-sig') as fp:
    raw = {r['student']:r for r in csv.DictReader(fp)}
R = {n:raw[cn] for n,cn in ORDER.items()}
STUDENT = DB['students']
D = 10000
HP = 7_000_000
BOND = [1,5,10,15,20,30,40,50]
STARS = [[0,500,700,900,1400],[0,1000,1200,1400,1700],[0]*5,[0,750,1000,1200,1500]]
FREQ = [0,1400,1470,1540,1820,1890,1960,2240,2310,2380,2660]
MAKI_SS = [0,1490,1572,1644,1942,2014,2086,2384,2466,2538,2836]
SUPPORT = sum(int(R[n]['atk'])//10 for n in ('Ako','Himari'))


def save(name,data):
    with (HERE/name).open('w',encoding='utf-8-sig',newline='') as fp:
        writer=csv.DictWriter(fp,fieldnames=list(data[0]))
        writer.writeheader()
        writer.writerows(data)


def level(name,i):
    x=R[name]['skills'][i]
    return (5 if i==0 else 10) if x=='M' else int(x)


def ceil(a,b):
    return -(-a//b)


def near(x):
    return (x+D//2)//D


def grow(bounds,lv):
    a,b=bounds
    return a + near((b-a)*(((lv-1)*D+49)//99)) if lv else 0


def gear(n,k):
    return sum(DB['gearT7'][c].get(k,0) for c in STUDENT[n]['Equipment'])


def panel(n):
    x,r=STUDENT[n],R[n]
    assert r['gear']=='777' and int(r['level'])==85
    bond,stars=int(r['bond']),int(r['stars'])
    out={'student':r['student'],'videoSec':r['v_sec']}
    for i,(key,field) in enumerate(zip(DB['stats'],['hp','atk','def','heal'])):
        base=ceil(grow(x['base'][i],int(r['level']))*(D+sum(STARS[i][:stars])),D)
        weapon=grow(x['weapon'][i],int(r['weapon_lv'] or 0))
        favor=sum(max(0,min(hi,bond)-lo)*a for lo,hi,a in
                  zip(BOND,BOND[1:],x['favor'].get(key,[])))
        flat=base+weapon+favor+gear(n,key+'_Base')
        rate=gear(n,key+'_Coefficient')
        observed=int(r[field])
        measured=near(flat*(D+rate))
        if field=='atk':
            out.update(base=base,weapon=weapon,bond=favor,preGear=flat,gearBP=rate)
        out.update({field:observed,field+'Calc':measured,field+'Diff':measured-observed})
    return out


P={n:panel(n) for n in ORDER}


def preset():
    # The baseline's period[3] and extra reload are fixed. Keep the proposed
    # independent cadence values separate to prevent accidental double counting.
    return dict(atk=[int(r['atk']) for r in R.values()],
                gear=[x['gearBP']//100 for x in P.values()],
                support=SUPPORT,tier=7,critBase=239,ue2=True,himari2=True,
                markLv=level('Maki',1),makiEx=level('Maki',0),akaneNs=level('Akane',1),
                panelStats=dict(uiGlove=7,uiCharm=7,uiPS=level('Ui',2),
                   uiNS=level('Ui',1),makiGlove=7,makiWatch=7,himariWatch=7,
                   himariNS=level('Himari',1),makiPS=level('Maki',2),
                   makiSS=level('Maki',3),uiSS=level('Ui',3),akaneSS=level('Akane',3)))


def cycles():
    rows=[]
    for n,desc,base,percent,old,penalty in [
            ('Maki','PS8',2310,2310,39,52),('Maki','PS10',2660,2660,39,52),
            ('Ui','无SS',0,0,92,74),('Ui','SS10全覆盖',0,4597,92,74),
            ('Akane','PS7',0,0,47,56),('Mika','PS10',0,0,72,66)]:
        speed=near((D+base)*(D+percent))
        stats=STUDENT[n]
        s,a,g,e,r=[ceil(v*D,speed) for v in stats['frames']]
        rounds=stats['AmmoCount']//stats['AmmoCost']
        total=s+a*rounds+g*(rounds-1)+e+r
        rows.append(dict(name=ORDER[n],case=desc,speed=speed,start=s,attack=a,
           delay=g,end=e,reload=r,rounds=rounds,interval=a+g,extra=s+e+r-g,
           clip=total,seconds=f'{total/30:.3f}',legacyInterval=old,legacyExtra=penalty,
           legacyClip=old*rounds+penalty,delta=total-(old*rounds+penalty)))
    return rows


# Four channels A, M, H, C. U may be present only when H is absent.
MASKS=[a+b+c for a,b,c in product(['','A','M','AM'],['','H','U'],['','C'])]
assert len(set(MASKS))==24 and sum('U' not in s for s in MASKS)==16


def damage(n,mask,scale,crit,*,hp=None):
    """Exact rational output with half-up working stats, no mean/RNG fitting."""
    stats=STUDENT[n]
    flat=P[n]['preGear']+(SUPPORT if n not in ('Himari','Ako') else 0)
    atkRate=D+P[n]['gearBP']+(2660 if n in ('Mika','Himari') else 0)
    if n=='Mika':
        atkRate+=10503 if 'H' in mask else 1613 if 'U' in mask else 0
    atk=near(flat*atkRate)
    defense=near(5000*(D-3775*('A' in mask)-3489*('M' in mask)))
    ss=stats['StabilityPoint']
    low=Q(ss,ss+1000)+Q(1,10)
    critStat=stats['CriticalDamageRate']+gear(n,'CriticalDamageRate_Base')
    multiplier=near(critStat*(D+1732+7336*('C' in mask and n=='Mika')))-8000 if crit else D
    rank=stats['OutdoorBattleAdaptation']+int(stats['weaponTerrain']=='Outdoor' and int(R[n]['weapon_stars'])>=3)
    terrain=(8+rank)*1000
    effectiveness=24940 if n=='Mika' else D if n=='Ui' else 2*D
    amp=12426 if n=='Mika' else D
    high=Q(atk*terrain*amp*effectiveness*scale*multiplier,D**4*(D+6*defense))
    if hp is not None:
        high*=Q(HP+hp,HP)
    return high*low,high


def bounds(*args,**kw):
    return tuple(map(int,damage(*args,**kw)))


def mika(mask,j,hp):
    return damage('Mika',mask,77018 if j==11 else Q(154036,20),True,hp=hp)


def limits(r,j,mask):
    _,_,before,_,_,after,amount,kind,_=r
    amount_known=amount is not None
    if kind=='both':
        assert amount==before-after
    if amount_known:
        hpLo=after+amount if after>0 else 1
        hpHi=before
        assert hpLo<=hpHi
        lo=int(mika(mask,j,hpLo)[0])
        hi=int(mika(mask,j,hpHi)[1])
        return lo,hi,int(lo<=amount<=hi)
    if not after:
        return None,None,None
    # If mixed and it landed, d must satisfy d >= floor(low(after+d)).
    # Iterating this monotone lower bound from zero yields its least fixed point.
    lo=0
    for _ in range(64):
        new=int(mika(mask,j,after+lo)[0])
        if new==lo:
            break
        assert new>lo
        lo=new
    else:
        raise AssertionError('Mixed-hit bound did not converge')
    independent=2640 if '另有 2,640' in r[8] else 0
    hi=min(before-after-independent,int(mika(mask,j,before)[1]))
    return lo,hi,None


def analyze(hits):
    packets,candidates=[],[]
    for v,rows in enumerate(hits,1):
        assert len(rows)==11
        for j,r in enumerate(rows,1):
            v0,t0,h0,v1,t1,h1,amount,kind,note=r
            assert 0<=h1<=h0<=HP and t1>t0 and v1>=v0
            tests={m:limits(r,j,m) for m in MASKS}
            for m,(lo,hi,ok) in tests.items():
                candidates.append(dict(volley=v,part=j,mask=m or '-',low=lo,high=hi,
                    amount=amount,compatible=ok,hitPossibleIfMixed=int(lo<=hi)
                    if amount is None and lo is not None else ''))
            same='MHC' if v==1 and j<4 else 'AMU' if v==2 and j==1 else 'AMHC'
            lo,hi,ok=tests[same]
            packets.append(dict(volley=v,part=j,video0=v0,video1=v1,t0=t0,t1=t1,
                hp0=h0,hp1=h1,delta=h0-h1,amount=amount,kind=kind,
                four='|'.join((m or '-') for m,(_,_,q) in tests.items() if q and 'U' not in m),
                withUi='|'.join(m for m,(_,_,q) in tests.items() if q and 'U' in m),
                example=same,low=lo,high=hi,compatible=ok,note=note))
    return packets,candidates


def neighbors():
    result=[]
    for mark in ['','M','A','AM']:
        for n,description,scale in [('Akane','EX5',87679),('Himari','NS8',22309),
                ('Ui','普攻',D),('Akane','普攻',D),('Maki','普攻单段',2000),
                ('Maki','附伤7',MAKI_SS[7]),('Maki','附伤10对照',MAKI_SS[10])]:
            if description.startswith('附伤') and 'M' not in mark:
                continue
            a,b=bounds(n,mark,scale,False)
            c,d=bounds(n,mark,scale,True)
            result.append(dict(defenses=mark or '-',student=ORDER[n],skill=description,
                nonCritLo=a,nonCritHi=b,critLo=c,critHi=d,
                possible='|'.join(str(v) for v in [27358,19521,1385,4526,2778] if a<=v<=b or c<=v<=d)))
    return result


CADENCE=[34,38,42,46,57,61,66,70,75,79,126]


def tick(t):
    return int(30*float(t)+0.5)


def timing(data):
    costs={(float(row['t']),int(row['cost'])) for row in data['payments']}
    assert set([(29.8,8),(29.9,2),(30.067,0),(53.567,9),(53.667,6),
                (53.8,0),(63.934,3),(63.967,0)])<=costs
    samples=[]
    hits=data['volleys']
    for v,(a,b) in enumerate([(29.8,29.9),(53.567,53.667),(63.934,63.967)],1):
        for cast in range(tick(a)+1,tick(b)+1):
            for tail in [126,125]:
                offset=[cast+t for t in CADENCE[:-1]+[tail]]
                errors=[max(0,tick(r[1])+1-x,x-tick(r[4])) for r,x in zip(hits[v-1],offset)]
                samples.append(dict(volley=v,castTick=cast,castTime=f'{cast/30:.3f}',tail=tail,
                    inside=errors.count(0),distance=sum(errors),gapByHit=' '.join(map(str,errors)),
                    predictedTimes=' '.join(f'{x/30:.3f}' for x in offset)))
    assert [r['castTick'] for r in samples if r['tail']==126 and r['inside']==11]==[896,1608]
    assert [r['castTick'] for r in samples if r['tail']==125 and r['inside']==11]==[896,1608,1919]
    switches=[]
    # Isolated drop between the first volley's third and fourth hit.
    c,d=hits[0][2],hits[0][3]
    assert c[5]-d[2]==27358
    for cFee in range(tick(29.9)+1,tick(30.067)+1):
        for land in range(tick(c[4])+1,tick(d[1])+1):
            switches.append(dict(channel='A',delay=land-cFee,
                firstFee=f'{cFee/30:.3f}',secondFee='',firstApply=f'{land/30:.3f}',
                secondApply='',allHitWindows=''))
    # Assume A and M during EX2. Either support order gives the same
    # constraints if C and H have an equal delay and distinct payments.
    inactive,active=hits[1][:2]
    x,y=tick(inactive[1])+1,tick(inactive[4])
    a,b=tick(active[1])+1,tick(active[4])
    for i in range(tick(53.667)+1,tick(53.8)+1):
        for j in range(i+1,tick(53.8)+1):
            for k in range(x+1-i,b-j+1):
                switches.append(dict(channel='HC',delay=k,
                    firstFee=f'{i/30:.3f}',secondFee=f'{j/30:.3f}',
                    firstApply=f'{(i+k)/30:.3f}',secondApply=f'{(j+k)/30:.3f}',
                    allHitWindows=int(y<i+k and j+k<=a)))
    return samples,switches


def ns(data):
    table=[]
    windows=[]
    for j,(v0,t0,hp0,v1,t1,hp1,d) in enumerate(data['ns'],1):
        windows.append(range(tick(t0)+1,tick(t1)+1))
        for mask in MASKS:
            lo,hi=bounds('Mika',mask,5665 if j<4 else 33984,True)
            table.append(dict(part=j,video0=v0,video1=v1,t0=t0,t1=t1,delta=hp0-hp1,
                amount=d,mask=mask or '-',low=lo,high=hi,
                compatible=int(lo<=d<=hi) if d is not None else '',
                landedHi=min(hi,hp0-hp1) if d is None and lo<=hp0-hp1 else ''))
    assert [r['mask'] for r in table if r['compatible']==1]==['AMHC']*3
    grids=[]
    for a,b,c,m in product(*windows):
        if b-a!=c-b:
            continue
        start=a-36
        grids.append(dict(spacing=b-a,hit1=a,hit2=b,hit3=c,meteor=m,
                 conditionalStart=start,ns1=a-start,ns2=b-start,ns3=c-start,
                 meteorOffset=m-start,lastGap=m-c))
    assert sorted({r['spacing'] for r in grids})==[4,5]
    return table,grids


def main():
    assert SUPPORT==694
    assert all(row[k+'Diff']==0 for row in P.values() for k in ['hp','atk','def','heal'])
    assert P['Mika']['preGear']+SUPPORT==4669
    assert [level('Maki',j) for j in (2,3)]==[8,7]
    assert [r['clip'] for r in cycles()]==[657,610,639,444,312,422]
    data=json.loads((HERE/'snapshot.json').read_text(encoding='utf8'))
    packets,candidates=analyze(data['volleys'])
    assert len(candidates)==24*len(packets)
    assert all(r['compatible']!=0 for r in packets)
    assert all(r['four']=='AMHC' and not r['withUi'] for r in packets
        if r['amount'] is not None and r['part']>={1:4,2:2,3:1}[r['volley']])
    assert (packets[16]['low'],packets[16]['high'])==(70779,88549)
    samples,switches=timing(data)
    skill,grids=ns(data)
    (HERE/'inputs.json').write_text(json.dumps(preset(),indent=2)+'\n',encoding='utf8')
    for label,rows in [('panel-check',list(P.values())),('cycle',cycles()),
        ('hits',packets),('masks',candidates),('nearby',neighbors()),('ns',skill),
        ('cadence',samples),('timing',switches),('ns-timing',grids)]:
        save(label+'.csv',rows)
    print('24/24 panel values reproduced; support',SUPPORT)
    for v in range(1,len(data['volleys'])+1):
        rows=[r for r in packets if r['volley']==v and r['amount'] is not None]
        print('EX',v,'readable',len(rows),'example passes',sum(r['compatible'] for r in rows),
              'only AMHC',sum(r['four']=='AMHC' and not r['withUi'] for r in rows))
    print('NS: all 3 readable hits only AMHC. Meteor upper bound only.')


if __name__=='__main__':
    main()

