"""Python 3.10+ offline audit for the first part of BV1VF411S7ZT. No damage labels in fitting."""
from pathlib import Path
from itertools import permutations,product,accumulate
from bisect import bisect_right
from collections import Counter
import csv,json

root=Path(__file__).resolve().parent
def load(name):
    with (root/(name+'.csv')).open(encoding='utf-8-sig',newline='') as f:
        out=list(csv.DictReader(f))
        assert not any(None in x or None in x.values() for x in out)
        return out
def emit(name,head,rows):
    with (root/(name+'.csv')).open('w',encoding='utf-8',newline='') as f:
        w=csv.writer(f)
        w.writerow(head)
        w.writerows(rows)
def save(name,obj):
    (root/(name+'.json')).write_text(json.dumps(obj,ensure_ascii=False,indent=1)+'\n',encoding='utf-8')
def k(t):return round(float(t)*30)
def tr(k):return round(k/30,3)
def amount(n,offset=60):return max(0,(n-offset)*5052//300000)
def tree(hand,q,go='',history=(),used=()):
    if len(go)==11:
        yield go,history+(hand,),used
        return
    for i,x in enumerate(hand):
        if int('332533'[int(x)])!=cost[len(go)]:continue
        h=hand[:i]+q[0]+hand[i+1:]
        yield from tree(h,q[1:]+x,go+x,history+(hand,),used+(i+1,))
def unique_seq(pool,mask):
    return [(q,o,h,u) for q,o,h,u in pool if all(h[n]==st for n,st in mask.items())]
def visual(cell):
    if cell=='空':return '','空槽'
    if cell=='残影':return '','残影'
    if cell.startswith('补影'):return '','补影'
    for x in names:
        if cell.startswith(x):
            return x,{'举':'瞄准','选':'选中','灰':'变灰','淡':'淡出'}.get(cell[-1],'可见')
    raise ValueError(cell)
names=['忧','未花','茜','真纪','亚子','日鞠']
slot=['left','middle','right']
key='yeming'
raw=load('slots')
windows=load('windows')
p=load('panels')
frame={k(r['t']):r for r in raw}
assert len(frame)==len(raw)
assert list(frame)==sorted(frame)
assert all(float(a['video'])<float(b['video']) for a,b in zip(raw,raw[1:]))
# No prior use of an actor label or user-written step number when inferring costs.
# Every fee drop is treated as a separate step, and recharge is allowed between frames.
def drop_trace(offset):
    spent=[amount(t,offset)-int(d['cost']) for t,d in frame.items()]
    return [b-a for a,b in zip([0]+spent,spent) if b!=a]
ok={i:drop_trace(i) for i in range(91) if len(drop_trace(i))==11 and set(drop_trace(i))<=set((2,3,5,6))}
assert list(ok)==[60],ok
cost=ok[60]
prices=list(accumulate(cost,initial=0))
observed={n:prices.index(amount(n)-int(d['cost'])) for n,d in frame.items()}
assert all(i==int(frame[n]['step']) for n,i in observed.items())
stable={}
for n,d in frame.items():
    if not d['stable']:continue
    h=''.join(str(names.index(visual(d[x])[0])) for x in slot)
    assert h==d['stable'] and stable.setdefault(observed[n],h)==h
first=stable[0]
pool=[]
for order in permutations(sorted(set('012345')-set(first))):
    q=''.join(order)
    pool.extend((q,*row) for row in tree(first,q))
seq=pool
idlog=[]
for i,h in stable.items():
    seq=unique_seq(seq,{i:h})
    idlog.append([i,h,len(seq),len({q for q,*_ in seq}),'/'.join(sorted({o[7:9] for _,o,*_ in seq}))])
assert len(seq)==1
q,order,hands,used=seq[0]
emit('identity',['已支付笔数','可辨整手','剩余组合','备牌次序数','第8及9步角色仍有可能'],idlog)
emit('omit',['去除第几笔后的整手','备牌','出手顺序'],[[i,a,b] for i in stable if i for a,b,*_ in unique_seq(pool,{j:s for j,s in stable.items() if i!=j})])
swaps=[]
focus={}
actors={}
for i,d in enumerate(windows):
    a,b,c,e,f,g=[k(d[x]) for x in ['p0','p1','old','empty0','empty1','new']]
    z=used[i]-1
    x,y=names[int(order[i])],names[int(hands[i+1][z])]
    assert [str(i+1),str(z+1),x,y]==[d[u] for u in ['step','slot','before','after']]
    assert c<e<=f<g and a<b
    assert observed[a]==i and observed[b]==i+1
    assert max(n for n in frame if observed[n]==i)==a and min(n for n in frame if observed[n]==i+1)==b
    for n,r in [(c,x),(e,''),(f,''),(g,y)]:
        v=frame[n][slot[z]]
        assert visual(v)[0]==r and (r or v=='空'),(i,n,r,v)
    swaps.append([i+1,z+1,x,y,d['evidence'],float(frame[a]['video']),float(frame[b]['video']),float(frame[a]['t']),float(frame[b]['t']),
                  int(frame[a]['cost']),int(frame[b]['cost']),*[float(frame[n]['t']) for n in (c,e,f,g)],f+1-b,g-a-1,d['note']])
    for n in (a,b,c,e,f,g):focus.setdefault(n,set()).add(z)
    actors[b]=z
# Enumerate all integral schedules without fitting against damage or skill hits.
pairs=[]
for s in range(1,4):
    a=[i for i,v in enumerate(used) if v==s]
    pairs.extend(zip(a,a[1:]))
feasible=[]
for ticks in product(*(range(k(w['p0'])+1,k(w['p1'])+1) for w in windows)):
    if any(a>=b for a,b in zip(ticks,ticks[1:])):continue
    if any(amount(t)<s or (t-60)*5052>(10+r)*300000 for t,s,r in zip(ticks,prices[1:],prices)):continue
    if any(amount(n)-prices[bisect_right(ticks,n)]!=int(d['cost']) for n,d in frame.items()):continue
    feasible.append((min(ticks[j]-ticks[i] for i,j in pairs),ticks))
assert feasible
emit('timings',['max_same_slot_wait']+[f'{i+1}_{names[int(a)]}' for i,a in enumerate(order)],[(d,*ticks) for d,ticks in feasible])
emit('waits',['同槽最短等待刻','相容时序数'],[[d,sum(x>=d for x,t in feasible)] for d in range(16)])
emit('pairs',['同槽','前一步','后一步','前牌','后牌','最少间隔刻','最多间隔刻','后笔最迟刻','前步最晚空槽刻','前步首次见新牌刻'],
     [[used[i],i+1,j+1,names[int(order[i])],names[int(order[j])],min(t[j]-t[i] for _,t in feasible),max(t[j]-t[i] for _,t in feasible),
       max(t[j] for _,t in feasible),k(windows[i]['empty1']),k(windows[i]['new'])] for i,j in sorted(pairs)])
emit('visual',['每笔支付立即置空的固定时长刻','空槽数量吻合最多窗数','空槽数量吻合最少窗数','有空槽数观测的窗口'],
     [[l,max(hits),min(hits),sum(r['blank']!='' for r in raw)] for l in range(46)
      if (hits:=[sum(len({used[i] for i,t in enumerate(tt) if t<=n<t+l})==int(r['blank']) for n,r in frame.items() if r['blank']!='') for _,tt in feasible])])
trace=[];hand=[];refill=[];caption=[]
for n,r in frame.items():
    tm=float(r['t']);v=float(r['video']);fee=int(r['cost']);h=r['stable'] or None
    tag=r['note']
    # Emit one row per visibly different slot, including all endpoint witnesses.
    ss=focus.get(n,set())|{i for i,m in enumerate(slot) if visual(r[m])[1] not in ('可见','变灰')}
    if not ss:ss={0}
    for i in sorted(ss):
        x,state=visual(r[slot[i]])
        if actors.get(n)==i and x==names[int(order[observed[n]-1])]:state='扣费'
        trace.append([v,tm,fee,i+1,x,state,tag])
    a=price=None
    if h:
        j=next((j for j,s in enumerate(h) if s=='1'),0)
        a=int(h[j]);price=int(r[slot[j]][len(names[a])])
    hand.append([v,tm,fee,h,a,price,tag])
    if r['blank']!='':
        assert int(r['blank'])==sum(r[m]=='空' for m in slot)
        refill.append([v,tm,int(r['blank']),tag])
    caption.append([v,tm,n,fee,*(r[x] for x in slot),observed[n],tag,'https://www.bilibili.com/video/BV1VF411S7ZT/?t='+r['video']])
emit('readings',['视频秒','经过秒','刻','费用','左槽','中槽','右槽','已付步数','观察','定位'],caption)
eng=['Ui','Mika','Akane','Maki','Ako','Himari']
pt={s['学生']:s for s in p}
P=[];totals=[]
for i,x in enumerate(names):
    r=pt[x];nm=lambda a:int(r[a]) if r[a] else None
    skills=r['技能EX普通强化子技能']
    P.append([eng[i],nm('等级'),nm('星级'),nm('专武等级'),nm('羁绊'),r['装备阶'][1:] or None,nm('攻击'),('M'+skills[1:] if skills.startswith('5') else skills) or None,
              float(r['播放器秒']) if i!=1 else None])
    totals.append(nm('结算伤害'))
assert sum(totals)==7000000 and P[4][6]//10+P[5][6]//10==758
save('records',{'swaps':{key:swaps},'traces':{key:trace},'panels':{key:P}})
o={'video':'BV1VF411S7ZT','label':'夜明绘师 · 五张个人面板','duration':67.633,'score':26031743,'totals':totals,
   'checkpoints':[[89,66.167,750838,'尾击前的余血'],[90.4,67.534,720068,'最后可见余血'],[90.43,67.600,0,'血条消失。末击飘字724715']], 'hand':hand,'refill':refill,
   'note':'国际服野外 INS，P1。未花借入，羁绊50来自简介，面板未知。两轮左槽未花后接日鞠。日鞠扣费时左槽都还是 EMPTY。'}
save('observations',{key:o})
pick=min(t for d,t in feasible)
save('replay',dict(id=key,video=o['video'],deck=list(map(int,first+q)),order=order,logicalHands=hands,rate=.5052,open=2,draw=.133,gap=.033,
                   plan=' '.join(names[int(u)]+':'+format(t/30,'.3f') for u,t in zip(order,pick)),support=758,atk=[r[6] for r in P],duration=67.633,score=26031743,
                   windows=[[k(w['p0'])+1,k(w['p1'])] for w in windows],note='采用各笔较早的费用相容解，同槽4刻，不按伤害选取。未花攻击未提供。'))
print('frames',len(raw),'stable',sum(bool(x[3]) for x in hand),'refill',len(refill),'trace',len(trace),'cost',cost,'open',list(ok))
print('unique',q,order,hands,used,'schedules',Counter(d for d,t in feasible))
