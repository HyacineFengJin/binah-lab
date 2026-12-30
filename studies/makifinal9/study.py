"""复算 Hestia 片尾跳血、倍率区间与候选节奏。Python 3.10+，标准库。"""
from pathlib import Path
import csv, math, itertools
P=Path(__file__).resolve().parent
def save(name,rows):
    with (P/name).open('w',encoding='utf-8-sig',newline='') as f:
        csv.writer(f).writerows(rows)
def rnd(n):return math.floor(n+.5+1e-8)
def tick(s):return rnd(30*float(s))
def atk(panel,gear,buff=0,support=765):return rnd((rnd(panel/(1+gear))+support)*(1+gear+buff))
def crit(eq):return rnd(eq*(1+.1732)*10000)/10000-.8

# v09 的六人面板、双降防、风沙及攻击状态。未花此前日鞠、亚子 EX 已过期。
defense=rnd(5000*(1-.3775-.3489))
A=atk(4883,.35,.5452)
C=crit(2.21)
stable=lambda n:n/(n+1000)+.1
L=stable(1424)
B=A*1.3*2/(1+defense*.0006)
assert (defense,A,rnd(10000*C))==(1368,8305,17928)
def limits(b,c,l,always=False):
    return [(math.floor(b*m*l),math.floor(b*m)) for m in ([c] if always else [1,c])]
def stat(label,s,att,ground,kind,cm,st,always=False,amp=1):
    base=att*ground*kind*amp/(1+defense*.0006)
    spans=limits(base*s,cm,stable(st),always)
    bands[label]=spans
    table.append([label,att,round(s,8),round(cm,4),round(stable(st),6),*([None,None] if always else []),*sum((list(v) for v in spans),[])])
bands={}
table=[['来源','战斗攻击','每次对攻击力倍率','暴击乘数','浮动下限','非暴最小','非暴最大','暴击最小','暴击最大']]
for k,s in [('十一等分',10.8189/11),('一成',10.8189/10),('附伤',.2836)]:
    stat(k,s,A,1.3,2,C,1424)
for k,s in [('未花',.2),('未花NS',1.6995*.3333),('未花NS末弹',1.6995*.3334),('未花陨石',3.3984)]:
    stat(k,s,atk(5418,.40,.266),1.1,2.494,crit(2.39),1376,True,1.2426)
stat('茜',1,atk(1959,.30),1.1,2,crit(2),980)
stat('忧',1,atk(3588,.25),1.2,1,crit(2),1908)
stat('茜NS',3.968,atk(1959,.30),1.1,2,crit(2),980)
stat('日鞠NS',2.4164,atk(4453,.30,.266,0),1,2,crit(2),1201)
stat('日鞠后一成',10.8189/10,atk(4883,.35,.5452+1.0503),1.3,2,C,1424)
stat('日鞠后十一等分',10.8189/11,atk(4883,.35,.5452+1.0503),1.3,2,C,1424)
save('ranges.csv',table)
def match(k,x):return any(a<=x<=b for a,b in bands[k])
def fits_sum(keys,x):
    return any(sum(a for a,b in pair)<=x<=sum(b for a,b in pair) for pair in itertools.product(*(bands[k] for k in keys)))

# 每行以紧邻的上个样本为开端，包括血量不变的平段。
with (P/'hestia-end.csv').open(encoding='utf-8-sig') as f:
    rows=list(csv.DictReader(f))
ev=[]
for old,new in zip(rows,rows[1:]):
    d=int(old['hp'])-int(new['hp'])
    if not d: continue
    cuts=[int(a) for a in new['read'].split('+')] if new['read'] else []
    if cuts:assert min(sum(cuts),int(old['hp']))==d
    u,v=tick(old['battle']),tick(new['battle'])
    assert u<v and d>0
    ev.append((u,v,d,cuts,old,new))
assert len(ev)==17 and sum(e[2] for e in ev)==187563
readbig=[n for e in ev for n in e[3] if n>6000]
assert readbig==[20522,22197,22180,18230,12581,12088]
# 可变但逐段相同的权重 w。对每个整数飘字 n 求 n <= K*w*roll < n+1，
# 暴击和非暴击先取并集，再对所有观测求交。
W=[(0,1)]
for n in readbig:
    W=[(max(x,n/(B*10.8189*m)),min(y,(n+1)/(B*10.8189*m*L)))
       for x,y in W for m in [1,C] if max(x,n/(B*10.8189*m))<min(y,(n+1)/(B*10.8189*m*L))]
assert len(W)==1 and 1/11<W[0][0]<.1<W[0][1]
print('六个主字允许的共同权重',W)
print('等分模型说明 22197 所需最低攻击',math.ceil(22197*11*A/(B*10.8189*C)),'或最高防御',math.floor((A*1.3*2*10.8189*C/(11*22197)-1)/.0006))

# 单段下限排除不够容纳主段的窗。只要大字可读，先假设它归真纪。
# 先允许 21,394 和 12,488 两个混合窗各 0 或 1 段，枚举所有等间隔方案。
main=[i for i,(_,_,d,cuts,_,_) in enumerate(ev) if (max(cuts) if cuts else d)>=bands['一成'][0][0]]
hard=[i for i in main if ev[i][3]]
assert main==[0,2,4,8,10,12,14,16] and hard==[0,2,4,12,14,16]
def ticks(i):
    a,b=ev[i][:2]
    return range(a+1,b+1)
def consistent(times,jitter=0):
    if any(not any(min(abs(t-s) for s in ticks(i))<=jitter for t in times) for i in hard):return False
    for ix in itertools.combinations(main,len(times)):
        if set(hard)<=set(ix) and all(min(abs(t-s) for s in ticks(i))<=jitter for i,t in zip(ix,times)):return True
    return False
def clocks(jitter):
    return [(a,gap,count) for a in range(min(ticks(0))-jitter,max(ticks(0))+1+jitter)
            for gap in range(1,43+2*jitter) for count in range(len(hard),len(main)+1)
            if consistent([a+j*gap for j in range(count)],jitter)]
exact=clocks(0)
assert exact==[(2391,6,8)]
a,step,count=exact[0]
times=[a+j*step for j in range(count)]
print('等间隔方案 (首拍, 间隔, 段数)',exact,'每个观测窗允许左右一刻',clocks(1))
print('按首发扣费窗口换算的首击延迟',[(t,a-t) for t in (2350,2351)])
print('第9至11拍外推',[(a+j*step)/30 for j in range(8,11)])
# 旧排程与精确六刻方案。假设所有主段命中，最大可辨帧由窗口约束。
fit=[['序号','旧版t','旧版是否落在任一可容主段的窗','候选t','候选窗序号','候选状态']]
for j in range(11):
    t=2350+39+rnd(45*j/10)
    new=a+j*step
    fit.append([j+1,round(t/30,3),int(any(t in ticks(i) for i in main)),round(new/30,3),main[j]+1 if j<count else None,
                '可读主字' if j<count and main[j] in hard else '与窗口兼容' if j<count else '击杀后外推'])
save('cadence.csv',fit)

# 给一个可复算的可行解。对首七拍，允许附伤在主拍后两至三刻落地。
# 这些窗口中的小字可互换归属。允许所有混合窗是逐笔下取整后的整数和。
proc=[1,3,5,9,11,13,15]
assert all(any(t-t0 in [2,3] for t in ticks(i)) for t0,i in zip(times,proc))
delays=[sorted(set(t-t0 for t in ticks(i))) for t0,i in zip(times,proc)]
print('紧随主字的小字窗允许的各拍延迟',delays)
assert not set.intersection(*(set(x) for x in delays))
examples=[
 [('一成',20522)], [('附伤',5075)], [('一成',22197),('未花',4582)], [('附伤',5119)],
 [('一成',22180),('未花',4136)], [('附伤',4179)], [('未花',4500),('茜',3284)],
 [('忧',2386)], [('一成',21394)], [('附伤',4311)], [('一成',12488)],
 [('附伤',4908)], [('一成',18230)], [('附伤',2694)], [('一成',12581)],
 [('附伤',4275)], [('一成',12088)]]
short=['十一等分','一成','附伤','未花','茜','忧','未花NS','茜NS','日鞠NS']
output=[['窗号','v起','v止','t起不含','t止含','净掉血','实读跳字','单字数值兼容来源，未筛时序','假设分配，非实读','候选主拍时刻','提示']]
for i,((u,v,d,cuts,old,new),sample) in enumerate(zip(ev,examples)):
    assert all(match(k,n) for k,n in sample)
    assert min(int(old['hp']),sum(n for _,n in sample))==d
    assert not cuts or cuts==[n for _,n in sample]
    opts=['%d='%n+'/'.join(k for k in short if match(k,n)) for n in cuts]
    output.append([i+1,old['video'],new['video'],old['battle'],new['battle'],d,new['read'],' | '.join(opts),
                   '+'.join(k+str(n) for k,n in sample),times[main.index(i)]/30 if i in main else '',new['notes']])
save('decomposition.csv',output)
print('一组自洽分配的有效伤害',[(label,sum(min(n,int(ev[i][4]['hp'])) for i,row in enumerate(examples) for k,n in row if label==k)) for label in ['一成','附伤','未花','茜','忧']])

# 在每拍后 2–3 刻有一笔 SS，且每窗每位队友至多一笔普攻时，
# 穷举所有数字兼容的归属。只限制次数，不假设每发普攻的准确偏移。
actors=['未花','茜','忧']
def patterns(i):
    _,_,d,cuts,*_=ev[i]
    need=['一成'] if i in main else ['附伤'] if i in proc else []
    for bit in itertools.product([0,1],repeat=3):
        keys=need+[k for k,b in zip(actors,bit) if b]
        if not keys:continue
        if cuts:
            ok=(len(keys)==len(cuts) and any(all(match(k,n) for k,n in zip(keys,p)) for p in itertools.permutations(cuts)))
        else:ok=fits_sum(keys,d)
        if ok:yield bit,keys
assign=[((0,0,0),[])]
for i in range(len(ev)):
    nxt=[]
    for old,vals in assign:
        for bit,keys in patterns(i):
            new=tuple(x+y for x,y in zip(old,bit))
            if all(x<=y for x,y in zip(new,[5,1,1])):nxt.append((new,vals+[keys]))
    assign=nxt
assert assign
print('仅按区间、次数约束允许的普攻笔数 (未花、茜、忧)',sorted(set(v for v,w in assign)))
save('assignments.csv',[['未花','茜','忧',*range(1,18)]]+[[*v,*['+'.join(e) for e in w]] for v,w in assign])


# 两窗若只看血差，11 等分的主段与 SS 仍能同时解释。
for i in [2,4]:
    d=ev[i][2]
    assert fits_sum(['十一等分','附伤'],d) and not match('十一等分',ev[i][3][0])
    print('仅看血差',d,'等分主段允许',max(d-bands['附伤'][1][1],bands['十一等分'][1][0]),min(d-bands['附伤'][1][0],bands['十一等分'][1][1]))
# 不要求所有主拍等间隔，只要求相邻拍的间隔在指定范围内，逐窗对照。
for lower,upper in [(5,7),(4,8),(3,9),(3,12)]:
    fits=[]
    for n in range(len(hard),len(main)+1):
        total=0
        for ix in itertools.combinations(main,n):
            if not set(hard)<=set(ix):continue
            total+=sum(all(lower<=b-a<=upper for a,b in zip(vals,vals[1:]))
                       for vals in itertools.product(*(ticks(i) for i in ix)))
        if total:fits.append((n,total))
    print('间距可变',lower,upper,'兼容的拍数与绝对时刻方案数',fits)
# 旧、新节奏在击杀刻以前的无截断均值，仅作时序诊断。
pc=1-1/(1+(955-20)*.0015)
for d in (11,10):
    factor=B*(1+pc*(C-1))*(1+L)/2
    print('除数',d,'前八拍与七次附伤的连续期望',factor*(10.8189*8/d+.2836*7),'在该面板未吃日鞠的完整十一拍期望',factor*(10.8189*11/d+.2836*11))
