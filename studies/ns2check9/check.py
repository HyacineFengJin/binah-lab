"""BV1pF411S7v1. Replay four isolated damage windows without fitting attack.
Run with Python 3.9+ and only the CSVs next to this script. No network."""
import csv
from fractions import Fraction as F
from pathlib import Path
from itertools import product

ROOT = Path(__file__).resolve().parent
D=10_000


def read(path):
    with (ROOT/path).open(encoding='utf-8-sig',newline='') as f:
        return list(csv.DictReader(f))


def save(path,rows):
    with (ROOT/path).open('w',encoding='utf-8',newline='') as f:
        w=csv.DictWriter(f,fieldnames=rows[0])
        w.writeheader()
        w.writerows(rows)


def tick(t):
    return round(30*F(t))


def nearest(x):
    return (x+D//2)//D


def extent(row,mask):
    # Supports transfer 10% per student. 40% T7 attack on Mika is already in 5565.
    pre=5565*100//140+2547//10+4407//10
    atk=nearest(pre*(D+4000+2660+10503*('H' in mask)+1613*('U' in mask)))
    defense=nearest(5000*(D-3775*('A' in mask)-3489*('M' in mask)))
    crit=nearest(23900*(D+1732+7336*('C' in mask)))-8000
    if row['label']=='EX3-11':
        # Third EX's last projectile reads the actual pre-hit HP.
        scale=77018*(1+F(int(row['hp0']),7_000_000))
    else:
        i=int(row['label'][-1])-1
        scale=F(16995*[3333,3333,3334][i],D)
    top=F(atk*11000*12426*24940*scale*crit,D**4*(D+6*defense))
    bottom=top*(F(1376,2376)+F(1,10))
    return int(bottom),int(top)


def main():
    rows=read('frames.csv')
    assert len({r['video'] for r in rows})==len(rows)
    for row in rows:
        m,s=row['timer'].split(':')
        assert 180-int(m)*60-F(s)==F(row['t'])
        assert abs(30*F(row['t'])-tick(row['t']))<=F(2,100)
    at={r['video']:r for r in rows}
    pairs=[]
    for label,v0,v1 in [
        ('M1','36.378','36.418'),('A1','40.366','40.433'),
        ('F1','53.195','53.203'),('C1','54.579','54.658'),
        ('M2','65.637','65.704'),('F2','82.871','82.883')]:
        a,b=at[v0],at[v1]
        pairs.append(dict(label=label,v0=v0,v1=v1,t0=a['t'],t1=b['t'],
                          start_excl=tick(a['t']),end_incl=tick(b['t']),
                          hp0=a['hp'],hp1=b['hp'],shield0=a['shield'],
                          shield1=b['shield'],other0=a['boss_other'],other1=b['boss_other']))
    save('edges.csv',pairs)
    p={r['label']:r for r in pairs}
    def possibilities(k):
        return set(range(p[k]['start_excl']+1,p[k]['end_incl']+1))
    common=[]
    for i in '12':
        m=possibilities('M'+i)
        e=possibilities('F'+i)
        offsets=sorted(y-x-450 for x,y in product(m,e))
        common.append(set(offsets))
        print('M'+i,sorted(m),'F'+i,sorted(e),'expiry - onset - 450:',offsets)
    assert set.intersection(*common)=={1,2}
    print('Compatible HUD lengths for both rounds:',sorted(x+450 for x in set.intersection(*common)))
    assert possibilities('M1') & {x-450 for x in possibilities('F1')}=={817}
    assert possibilities('M2')=={1605} and possibilities('F2')=={2056,2057}
    hits=read('hits.csv')
    out=[]
    masks=[a+h+c for a,h,c in product(['','A','M','AM'],['','H','U'],['','C'])]
    for row in hits:
        observed=int(row['amount'])
        assert int(row['hp0'])-int(row['hp1'])==observed
        for mask in masks:
            lo,hi=extent(row,mask)
            out.append(dict(label=row['label'],mask=mask or '-',observed=observed,
                            lower=lo,upper=hi,possible=int(lo<=observed<=hi)))
    save('ranges.csv',out)
    for row in hits:
        print(row['label'],row['amount'],'compatible masks:',
              ', '.join(r['mask'] for r in out if r['label']==row['label'] and r['possible']))
        for r in out:
            if r['label']==row['label'] and r['mask'] in ('AHC','AMHC'):
                print(' ',r['mask'],r['lower'],r['upper'])
    # Hold A,H,C fixed, change only the start of mark 1 and mark 2.
    # All damage times allowed by (t0,t1] must agree, including coarse NS2-3.
    scenarios=[]
    for m1,m2 in [(855,1605),(817,1567),(817,1605),(817,1606),(816,1605),(818,1605)]:
        r={'m1':m1,'m2':m2,'m1end':m1+450,'m2end':m2+450}
        for x in hits:
            ok=[]
            for fr in range(tick(x['t0'])+1,tick(x['t1'])+1):
                marked=any(k<=fr<k+450 for k in (m1,m2))
                lo,hi=extent(x,'AMHC' if marked else 'AHC')
                ok.append(lo<=int(x['amount'])<=hi)
            assert ok and len(set(ok))==1
            r[x['label']]=int(all(ok))
        r['n']=sum(r[x['label']] for x in hits)
        scenarios.append(r)
    save('scenarios.csv',scenarios)
    assert [r['n'] for r in scenarios]==[2,3,4,4,4,3]
    print('OK', len(rows), 'HUD reads,',len(out),'damage ranges')


if __name__=='__main__':
    main()
