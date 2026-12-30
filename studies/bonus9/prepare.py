"""Read transcribed UI values, verify them, and emit isolated v09-compatible fragments."""
import csv
import json
from pathlib import Path
ROOT = Path(__file__).resolve().parent
ID = 'otogi'
ROSTER = ['忧','未花','茜','真纪','亚子','日鞠']
ENG = ['Ui','Mika','Akane','Maki','Ako','Himari']
CARDS = '104532'
ORDER = '041520145213'
COST = [3,3,3,3,2,3,3,3,3,2,3,5]
PICK = [13.633,26.567,29.867,29.900,30.067,45.767,53.600,53.700,53.767,57.467,63.967,73.467]
def tick(t):
    return round(float(t)*30)
def read_csv(name):
    with (ROOT/(name+'.csv')).open(encoding='utf-8',newline='') as f:
        a=list(csv.DictReader(f))
        assert all(None not in x and None not in x.values() for x in a)
        return a
def write(name,x):
    (ROOT/name).write_text(json.dumps(x,ensure_ascii=False,indent=1)+'\n',encoding='utf-8')
def norm_num(x):
    return int(x) if x else None
def generate():
    r=sorted(read_csv('readings'),key=lambda x:(float(x['t']),float(x['video']),x['slot']))
    report=sorted(read_csv('report'),key=lambda x:float(x['video']))
    panels=read_csv('panels')
    windows=read_csv('windows')
    assert len(windows)==len(PICK)==len(ORDER)==len(COST)==12
    assert len(panels)==len(ROSTER)==6
    assert {x['student'] for x in panels}==set(ROSTER)
    assert 6767871+12449600+6800000==26017471
    assert 20021-14142==5879 and 7369-5879==1490
    assert 1850776-1567106==283670
    p={x['student']:x for x in panels}
    P=[[ENG[i],int(p[s]['level']),int(p[s]['stars']),int(p[s]['weapon_lv'] or 0),int(p[s]['bond']),p[s]['gear'],int(p[s]['atk']),p[s]['skills'],float(p[s]['v_sec'])] for i,s in enumerate(ROSTER)]
    assert P[4][6]//10+P[5][6]//10==694
    cont={}
    traces=[]
    hand=[]
    empty=[]
    for d in r:
        t=float(d['t'])
        k=tick(t)
        v=float(d['video'])
        price=norm_num(d['price'])
        slot=int(d['slot'])
        student=d['student']
        tag=d['state']
        note=d['note']
        fee=int(d['cost'])
        visible=d['hand'] or None
        step=int(d['step'])
        a=ROSTER.index(student) if price is not None else None
        b=norm_num(d['empty'])
        traces.append([v,t,fee,slot,student,tag,note])
        if k in cont:
            assert fee==int(cont[k]['cost']) and step==int(cont[k]['step'])
            continue
        cont[k]=d
        assert sum(tick(s)<=k for s in PICK)==step,(t,step)
        hand.append([v,t,fee,visible,a,price,note or tag])
        if b is not None and (b>0 or tag in ['出现','淡出','扣费','合扣','变灰']):
            empty.append([v,t,b,note or tag])
    swaps=[]
    queue=list(CARDS[3:])
    cards=list(CARDS[:3])
    histories=[''.join(cards)]
    for i,d in enumerate(windows):
        a,b,c,e,f,g=(float(d[x]) for x in ['p0','p1','old','empty0','empty1','new'])
        step=i+1
        assert int(d['step'])==step
        j=int(d['slot'])-1
        assert CARDS.index(ORDER[i])>=0
        assert cards[j]==ORDER[i] and ROSTER[int(cards[j])]==d['before'],(i,cards)
        queue.append(cards[j])
        cards[j]=queue.pop(0)
        assert ROSTER[int(cards[j])]==d['after']
        histories.append(''.join(cards))
        assert a<b and c<e<=f<g
        assert tick(a)<tick(PICK[i])<=tick(b)
        assert all(tick(t) in cont for t in [a,b,c,e,f,g])
        m,n=cont[tick(a)],cont[tick(b)]
        z0=tick(f)+1-tick(b)
        z1=tick(g)-tick(a)-1
        swaps.append([step,j+1,d['before'],d['after'],d['evidence'],float(m['video']),float(n['video']),a,b,int(m['cost']),int(n['cost']),c,e,f,g,z0,z1,d['note']])
    for k,d in cont.items():
        if d['hand']:
            assert histories[int(d['step'])]==d['hand'],(k,d)
    offsets=[o for o in range(91) if all(max(0,(k-o)*5052//300000)-sum(COST[:int(d['step'])])==int(d['cost']) for k,d in cont.items())]
    assert offsets==[60],offsets
    snapshots=[]
    hp_data={}
    for d in report:
        if d['hp']:
            k=tick(d['t'])
            assert int(d['hp'])==hp_data.get(k,int(d['hp']))
            if k not in hp_data:
                snapshots.append([float(d['video']),float(d['t']),int(d['hp']),d['note']])
            hp_data[k]=int(d['hp'])
    snapshots.sort(key=lambda row:row[1])
    assert all(x[2]>=y[2] for x,y in zip(snapshots,snapshots[1:]))
    snapshots.append([94.551,75.067,0,'终点按胜利判定。血条消失，画面出现 7,369，结算用时 75.066 秒。'])
    obs={'video':'BV1pF411S7v1','label':'专三 · 六张面板','duration':75.066,'score':26017471,'totals':None,'checkpoints':snapshots,'hand':hand,'refill':empty,
         'note':'恋结御伽。国际服野外 INS 模拟战。前两轮用过 AUTO。第一轮 29.834→29.900 只见 8→2，第二轮已分出 9→6→3→0。转场后手动真纪收尾。结算 01:15.066，倒计时末帧换算 75.067 秒。未见个人分伤表。'}
    records={'swaps':{ID:swaps},'traces':{ID:traces},'panels':{ID:P}}
    write('records.json',records)
    write('observations.json',{ID:obs})
    write('replay.json',{'id':ID,'video':obs['video'],'deck':[int(x) for x in CARDS],'plan':' '.join(ROSTER[int(x)]+':'+format(t,'.3f') for x,t in zip(ORDER,PICK)),
        'rate':0.5052,'open':2,'gap':0.033,'draw':0.133,'support':694,'atk':[x[6] for x in P],'duration':75.066,'score':26017471,'order':ORDER,'logicalHands':histories,
        'observations':{'traces':len(traces),'distinctTicks':len(cont),'visibleHands':sum(bool(x[3]) for x in hand),'blankChecks':len(empty),'offsets':offsets}})
    print(len(traces),'rows',len(cont),'distinct fee ticks,',len(empty),'visual slot checks,',len(swaps),'transitions, offset ticks:',offsets)
    return records,obs
if __name__=='__main__':
    generate()
