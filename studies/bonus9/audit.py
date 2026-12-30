"""Enumerate hypotheses against visible hands and cost ticks. No HP labels or game engine."""
import sys
sys.dont_write_bytecode = True
from itertools import permutations, product, accumulate
from collections import Counter
from bisect import bisect_right
from prepare import ROOT, ORDER, CARDS, COST, PICK, ROSTER, tick, read_csv, generate, csv

def csvout(name, fields, rows):
    with (ROOT/(name+'.csv')).open('w',encoding='utf-8',newline='') as f:
        w=csv.writer(f)
        w.writerow(fields)
        w.writerows(rows)

def active_cost(k,offset=60,q=5052):
    return max(0,(k-offset)*q//300000)

def orders(start):
    """Relax all Mika activations to cost 3. Real discounts could only remove candidates."""
    price='332533'
    def walk(hand,queue,played,hands):
        if len(played)==len(COST):
            yield played,hands
            return
        for i,actor in enumerate(hand):
            if int(price[int(actor)]) != COST[len(played)]: continue
            h=hand[:i]+queue[0]+hand[i+1:]
            yield from walk(h,queue[1:]+actor,played+actor,hands+[h])
    for deck in permutations(sorted(set('012345')-set(start))):
        q=''.join(deck)
        for played,hands in walk(start,q,'',[start]):
            yield start+q,played,hands

def run():
    records,obs=generate()
    windows=read_csv('windows')
    prices=list(accumulate(COST,initial=0))
    show={tick(t):[fee,hand] for _,t,fee,hand,*_ in obs['hand']}
    # Compute cumulative costs at stable hands rather than using the annotator's step label.
    stable={}
    for k,(n,visible) in show.items():
        if not visible: continue
        step=prices.index(active_cost(k)-n)
        assert stable.get(step,visible)==visible
        stable[step]=visible
    candidates=list(orders(stable[0]))
    stage=[(0,stable[0],len(candidates),len(set(a for a,_,_ in candidates)))]
    for step,visible in sorted(stable.items()):
        if not step: continue
        candidates=[x for x in candidates if x[2][step]==visible]
        stage.append((step,visible,len(candidates),len(set(a for a,_,_ in candidates))))
    assert len(candidates)==1 and candidates[0][:2]==(CARDS,ORDER)
    csvout('identity',['paid_steps','visible_hand','orders_remaining','decks_remaining'],stage)
    print('candidate deck/order pairs:',stage)
    # Timing hypotheses must satisfy every reading, affordability, and positive spacing.
    by_step=[range(tick(x['p0'])+1,tick(x['p1'])+1) for x in windows]
    slots=[int(x['slot']) for x in windows]
    actor=[int(x) for x in ORDER]
    checks=[]
    for slot in range(1,4):
        where=[i for i,n in enumerate(slots) if n==slot]
        checks.extend(zip(where,where[1:]))
    choices=[]
    for a in product(*by_step):
        if any(x>=y for x,y in zip(a,a[1:])):continue
        if any(active_cost(k)<paid for k,paid in zip(a,prices[1:])):continue
        if any((k-60)*5052>(10+spent)*300000 for k,spent in zip(a,prices)):continue
        if any(active_cost(k)-prices[bisect_right(a,k)]!=row[0] for k,row in show.items()):continue
        D=min(a[j]-a[i] for i,j in checks)
        choices.append((D,a))
    assert any(a==tuple(map(tick,PICK)) for _,a in choices)
    assert max(D for D,_ in choices)==5
    print('feasible timings, grouped by largest common lower bound:',Counter(D for D,_ in choices))
    rows=[]
    for d in range(0,7):
        ok=[a for D,a in choices if D>=d]
        rows.append((d,len(ok),*[','.join(str(x) for x in sorted(set(a[i] for a in ok))) for i in range(len(COST))]))
    csvout('waits',['min_same_slot_ticks','feasible_timings']+[str(i+1)+'_'+ROSTER[x] for i,x in enumerate(actor)],rows)
    csvout('timings',['max_min_same_slot_ticks']+[str(i+1)+'_'+ROSTER[x] for i,x in enumerate(actor)],[(d,*a) for d,a in choices])
    detail=[]
    for i,j in checks:
        x=[a[j]-a[i] for _,a in choices]
        detail.append((slots[i],i+1,j+1,ROSTER[actor[i]],ROSTER[actor[j]],min(x),max(x)))
    csvout('pairs',['slot','step0','step1','card0','card1','min_ticks','max_ticks'],sorted(detail,key=lambda x:x[1]))
    # Logical lock cannot be equated to the length of the display transition.
    name=lambda i:ROSTER[actor[i]]
    visual=[]
    for i,x in enumerate(windows):
        paid=[a[i] for _,a in choices]
        early,late=min(paid),max(paid)
        z0,z1,new,old=[tick(x[k]) for k in ['empty0','empty1','new','old']]
        visual.append((i+1,slots[i],name(i),x['after'],early,late,old+1-late,z0-early,z1+1-late,new-early))
    csvout('visual',['step','slot','old','new','pay_first','pay_last','to_blank_min','to_blank_max','to_new_min','to_new_max'],visual)
    # Written fragments must reference visible events for each annotated slot.
    for step,slot,before,after,_,_,_,_,_,_,_,old,empty0,empty1,new,*_ in records['swaps']['otogi']:
        for time,student in [(old,before),(empty0,''),(empty1,''),(new,after)]:
            m=[row for row in records['traces']['otogi'] if row[3]==slot and row[4]==student and tick(row[1])==tick(time)]
            assert m,(step,slot,time,student)
    print('all transitions linked to the stated old / blank / replacement slots')
if __name__=='__main__':
    run()
