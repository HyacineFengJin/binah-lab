from pathlib import Path
import json
root=Path(__file__).resolve().parent
cast=json.loads((root/'cast.json').read_text())
hits=json.loads((root/'b3.json').read_text())
assert len(hits)==11 and cast[0]<cast[2]<=hits[0][0] and cast[1]<cast[3]<=hits[0][1]
gaps=[]
for i,row in enumerate(hits):
    v0,t0,h0,v1,t1,h1,main,kind,note=row
    assert v0<v1 and t0<t1 and h0>h1
    if i:
        assert hits[i-1][3]<=v0 and hits[i-1][4]<=t0 and hits[i-1][5]>=h0
        gaps.append(hits[i-1][5]-h0)
    if kind=='both':assert main==h0-h1
    elif kind=='mix':assert main is None
    elif kind=='kill':assert i==10 and h1==0 and main-h0==4647
    else:raise ValueError(kind)
assert gaps==[2064,0,0,2710,0,6984,3372,1666,0,30770]
clear=sum(row[6] or 0 for row in hits[:-1])
mixed=sum(row[2]-row[5] for row in hits if row[7]=='mix')
assert clear==397026 and mixed==303372
assert clear+mixed+hits[-1][2]+sum(gaps)==hits[0][2]
print(len(hits),clear,mixed,sum(gaps),hits[0][2]-sum(gaps))
