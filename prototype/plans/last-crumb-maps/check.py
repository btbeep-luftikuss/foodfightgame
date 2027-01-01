#!/usr/bin/env python3
"""Checks a map spec: python3 check.py specs/NN.json   (exit 1 if there are ERRORs)"""
import json, sys, math, heapq, random
FOODS='tomato banana carrot ice soda cheese blueberry grapes chili cookie watermelon pineapple cucumber jelly'.split()
TOYS='knife ice-cream-machine spoon blow-torch whisk blender rolling-pin grater spatula deep-fryer mortar-and-pestle toaster cotton-candy-machine popcorn-popper peeler mixer oven-mitt pan'.split()
import os,copy,subprocess,tempfile
STATE=os.environ.get('MAPSTATE')
M=json.load(open(sys.argv[1])); E=[];W=[];I=[]
err=E.append; warn=W.append; info=I.append
def need(k):
    if k not in M: err(f'missing field "{k}"'); return None
    return M[k]
for k in 'n id name setting tagline floors solids zones gimmick spawns4 spawns2 food foodWeights utensils ranges soap callouts links how_to_win bots build_notes'.split(): need(k)
if E: print('\n'.join('ERROR '+e for e in E)); sys.exit(1)
def inside(p,x,z,pad=0):
    if p['shape']=='cyl': return math.hypot(x-p['x'],z-p['z'])<=p['r']+pad
    return abs(x-p['x'])<=p['w']/2+pad and abs(z-p['z'])<=p['d']/2+pad
def ext(p):
    a,b=(p['r'],p['r']) if p['shape']=='cyl' else (p['w']/2,p['d']/2); return p['x']-a,p['x']+a,p['z']-b,p['z']+b
ids={}
for kind in ('floors','solids','zones'):
    for p in M[kind]:
        for k in ('id','label','shape','x','z','y'):
            if k not in p: err(f'{kind}: {p.get("id","?")} has no "{k}"')
        if p.get('shape') not in('box','cyl'): err(f'{p.get("id")}: shape must be box or cyl')
        elif p['shape']=='cyl' and 'r' not in p or p['shape']=='box' and ('w' not in p or 'd' not in p): err(f'{p.get("id")}: size missing')
        if kind=='solids' and 'h' not in p: err(f'{p.get("id")}: solid without h')
        if p.get('id') in ids: err(f'id {p.get("id")} used twice')
        ids[p.get('id')]=p
for f in M['food']:
    if f.get('id') in ids: err(f'id {f.get("id")} used twice')
    ids[f.get('id')]=f
if E: print('\n'.join('ERROR '+e for e in E)); sys.exit(1)
F=M['floors']; S=M['solids']
xs=[ext(f) for f in F]; x0=min(e[0] for e in xs);x1=max(e[1] for e in xs);z0=min(e[2] for e in xs);z1=max(e[3] for e in xs)
info(f'outer size {x1-x0:.0f} x {z1-z0:.0f} m')
if not 44<=max(x1-x0,z1-z0)<=72: err(f'longest side must be 44 to 72 m, is {max(x1-x0,z1-z0):.0f}')
if min(x1-x0,z1-z0)<30: err('shortest side must be at least 30 m')
if len(S)+len(F)>120: err(f'{len(S)+len(F)} solid shapes: keep to 120')
if len(S)+len(F)<35 and not STATE: err(f'only {len(S)+len(F)} shapes: too bare, the maps must be elaborate (35 at least)')
# --- where one can stand: 1 m cells, several heights each
def act(p): return not p.get('off_at_start')
fl=[f for f in F if act(f)]; so=[s for s in S if act(s)]
def clear(x,z,y):
    for s in so:
        if s['y']<y+1.95 and s['y']+s['h']>y+0.61 and inside(s,x,z,0.42): return False
    for f in fl:
        b=f['y']-f.get('thick',1)
        if b<y+1.95 and f['y']>y+0.61 and inside(f,x,z,0.42): return False
    return True
N={}
xi=range(math.floor(x0),math.ceil(x1)); zi=range(math.floor(z0),math.ceil(z1))
for i in xi:
    for k in zi:
        x,z=i+.5,k+.5; H=set()
        for f in fl:
            if inside(f,x,z): H.add(round(f['y'],2))
        for s in so:
            if inside(s,x,z,-0.1) and not s.get('no_stand'): H.add(round(s['y']+s['h'],2))
        L=sorted(h for h in H if clear(x,z,h)); out=[]
        for h in L:
            if not out or h-out[-1]>0.05: out.append(h)
        if out: N[i,k]=out
area=sum(len(v) for v in N.values()); info(f'standing room {area} m2')
if area<1100: err(f'only {area} m2 to stand on: at least 1100')
def node(x,z,y=None):
    i,k=math.floor(x),math.floor(z); best=None
    for a in(0,1,-1):
        for b in(0,1,-1):
            for h in N.get((i+a,k+b),()):
                d=abs(a)+abs(b)+(abs(h-y)*2 if y is not None else 0)
                if y is not None and abs(h-y)>1.2: continue
                if best is None or d<best[0]: best=(d,(i+a,k+b,h))
    return best and best[1]
J={}
for l in M['links']:
    if l.get('how') in('pad','portal','bounce','lift','rail'):
        a=l.get('from_xyz');b=l.get('to_xyz')
        if not a or not b: err(f'link {l.get("label")}: needs from_xyz and to_xyz [x,z,y]'); continue
        p=node(*a);q=node(*b)
        if not p or not q: err(f'link {l.get("label")}: one end is not on standing room'); continue
        J.setdefault(p,[]).append((q,l.get('seconds',1)*8.5)); 
        if l.get('both_ways'): J.setdefault(q,[]).append((p,l.get('seconds',1)*8.5))
def nb(n):
    i,k,h=n
    for a in(-1,0,1):
        for b in(-1,0,1):
            if not(a or b): continue
            if a and b and ((i+a,k) not in N or (i,k+b) not in N): continue
            for g in N.get((i+a,k+b),()):
                u=g-h; c=math.hypot(a,b)
                if u>8.4: continue
                if u>4.4: c+=9
                elif u>0.6: c+=4
                elif u<-0.6: c+=1
                yield (i+a,k+b,g),c
    # short gaps over the void: a 6 m running jump
    for a,b in((1,0),(-1,0),(0,1),(0,-1)):
        if (i+a,k+b) in N: continue
        for s in range(2,8):
            if (i+a*s,k+b*s) in N:
                for g in N[i+a*s,k+b*s]:
                    if g-h<=3: yield (i+a*s,k+b*s,g),s+3
                break
    for q,c in J.get(n,()): yield q,c
def dij(s):
    D={s:0};Q=[(0,s)]
    while Q:
        d,n=heapq.heappop(Q)
        if d>D[n]: continue
        for m,c in nb(n):
            if d+c<D.get(m,1e9): D[m]=d+c; heapq.heappush(Q,(d+c,m))
    return D
# --- sight
blk=[s for s in so if s.get('blocksSight',True)]+[{**f,'y':f['y']-f.get('thick',1),'h':f.get('thick',1)} for f in fl]
def ray(a,b):
    for s in blk:
        lo,hi=0.,1.; d=[b[q]-a[q] for q in range(3)]; ys=(s['y'],s['y']+s['h'])
        def slab(o,v,p,q):
            nonlocal lo,hi
            if abs(v)<1e-9: return p<=o<=q
            t1,t2=(p-o)/v,(q-o)/v
            if t1>t2:t1,t2=t2,t1
            lo=max(lo,t1);hi=min(hi,t2); return lo<=hi
        if not slab(a[2],d[2],*ys): continue
        if s['shape']=='box':
            if slab(a[0],d[0],s['x']-s['w']/2,s['x']+s['w']/2) and slab(a[1],d[1],s['z']-s['d']/2,s['z']+s['d']/2): return False
        else:
            ox,oz=a[0]-s['x'],a[1]-s['z'];A=d[0]**2+d[1]**2
            if A<1e-9:
                if math.hypot(ox,oz)<s['r']: return False
                continue
            B=ox*d[0]+oz*d[1];C=ox*ox+oz*oz-s['r']**2;q=B*B-A*C
            if q>0 and max(lo,(-B-q**.5)/A)<min(hi,(-B+q**.5)/A): return False
    return True
eye=lambda n:(n[0]+.5,n[1]+.5,n[2]+1.6)
# --- starts
res={}
for key,cnt in(('spawns4',4),('spawns2',2)):
    P=M[key]
    if len(P)!=cnt: err(f'{key}: {cnt} starts needed'); continue
    nn=[]
    for j,p in enumerate(P):
        n=node(p[0],p[1],p[2] if len(p)>2 else None)
        if not n or abs(n[0]+.5-p[0])+abs(n[1]+.5-p[1])>2.2: err(f'{key}[{j}] is not on standing room'); continue
        nn.append(n)
    if len(nn)<cnt: continue
    Ds=[dij(n) for n in nn]; res[key]=(nn,Ds)
    for a in range(cnt):
        for b in range(a+1,cnt):
            d=math.hypot(nn[a][0]-nn[b][0],nn[a][1]-nn[b][1])
            if d<20: err(f'{key}: starts {a+1} and {b+1} only {d:.0f} m apart (20 at least)')
            if nn[b] not in Ds[a]: err(f'{key}: no way from start {a+1} to start {b+1}')
            if nn[a] not in Ds[b]: err(f'{key}: no way from start {b+1} to start {a+1}')
            if ray(eye(nn[a]),eye(nn[b])): warn(f'{key}: starts {a+1} and {b+1} see each other at once ({d:.0f} m)')
    fd=[]
    for f in M['food']:
        q=node(f['x'],f['z'],f.get('y',0))
        if not q: err(f'food {f["id"]} is not on standing room'); continue
        row=[D.get(q) for D in Ds]
        if None in row: err(f'food {f["id"]} cannot be reached from every start ({key})'); continue
        fd.append((f,[r/8.5 for r in row]))
    def spread(name,v,lim):
        info(f'{key} {name}: '+' / '.join(f'{x:.1f}' for x in v)+' s')
        if max(v)-min(v)>lim: (err if max(v)-min(v)>2*lim else warn)(f'{key}: {name} is unfair: differs by {max(v)-min(v):.1f} s (aim under {lim})')
    if fd:
        spread('run to nearest food',[min(r[j] for _,r in fd) for j in range(cnt)],0.6)
        spread('run to 3rd nearest food',[sorted(r[j] for _,r in fd)[min(2,len(fd)-1)] for j in range(cnt)],1.0)
        best=[r for f,r in fd if f.get('tier') in('power','utensil')]
        if best: spread('run to nearest prize (power food or utensil)',[min(r[j] for r in best) for j in range(cnt)],0.8)
    so_=M['soap']; c=node(so_['x'],so_['z'])
    if not c: err('the middle of the soap ring is not on standing room')
    elif all(c in D for D in Ds): spread('run to the last ring',[D[c]/8.5 for D in Ds],1.0)
    else: err('last ring not reachable from every start')
    for q,c in zip(nn,P):
        if math.hypot(c[0]-so_['x'],c[1]-so_['z'])>so_['start']-1: err(f'{key}: a start stands in the soap')
# reachability of everything, both ways
if 'spawns4' in res:
    nn,Ds=res['spawns4']; al={(i,k,h) for (i,k),v in N.items() for h in v}; un=al-set(Ds[0]); 
    un={n for n in un if n[2]<9}
    info(f'not reachable by walking and jumping: {len(un)} of {area} m2')
    if len(un)>0.08*area: warn(f'{len(un)} m2 of standing room cannot be reached (walls too high, or no way): on purpose?')
# soap
so_=M['soap']
far=max(math.hypot(i+.5-so_['x'],k+.5-so_['z']) for i,k in N)
if so_['start']<far*0.8: warn(f'soap starts at {so_["start"]} m but the map reaches {far:.0f} m from its middle')
ok=sum(1 for a in range(24) for r in(1.5,3,4.3) if node(so_['x']+math.cos(a/24*6.283)*r,so_['z']+math.sin(a/24*6.283)*r))
if ok<62: err('the last ring (4.5 m) must lie on firm standing room')
# sight lengths between places people are
random.seed(7); cells=[(i,k,h) for (i,k),v in N.items() for h in v if h<9]; cnt=[0,0,0]; seen=tot=0; longest=0
for _ in range(9000):
    a,b=random.choice(cells),random.choice(cells); d=math.hypot(a[0]-b[0],a[1]-b[1])
    if d<2: continue
    tot+=1
    if ray(eye(a),eye(b)): seen+=1; cnt[0 if d<8 else 1 if d<=18 else 2]+=1; longest=max(longest,d)
p=[100*c/max(1,seen) for c in cnt]; 
info(f'two random places see each other {100*seen/max(1,tot):.0f}% of the time; of those short {p[0]:.0f}% mid {p[1]:.0f}% long {p[2]:.0f}%; longest sight {longest:.0f} m')
if not 22<=100*seen/tot<=72: warn('seeing each other should be 22 to 72% of pairs (too closed / too open)')
if p[0]<9: warn('little short-range space')
if p[1]<25: warn('little mid-range space')
if p[2]<12: err('no real long range: at least 12% of sights over 18 m')
if longest<26: err('longest sight under 26 m')
r=M['ranges']
for k,lo,hi in(('short',1,8),('mid',8,18),('long',18,80)):
    q=r.get(k)
    if not q or 'from' not in q or 'to' not in q or 'where' not in q: err(f'ranges.{k} needs where, from [x,z,y], to [x,z,y]'); continue
    d=math.hypot(q['from'][0]-q['to'][0],q['from'][1]-q['to'][1])
    if not lo<=d<=hi: err(f'ranges.{k}: example line is {d:.0f} m')
    a,b=node(*q['from']),node(*q['to'])
    if not a or not b: err(f'ranges.{k}: an end is not on standing room')
    elif not ray(eye(a),eye(b)): err(f'ranges.{k}: something blocks the example line')
# hide, run, snipe, jump
tops=[p for p in so+fl if 1<=(p['y']+p.get('h',0) if p in so else p['y'])<=9.5 and not p.get('no_stand') and min(ext(p)[1]-ext(p)[0],ext(p)[3]-ext(p)[2])>=1.5]
hs=sorted({round(p['y']+p.get('h',0),0) for p in tops}); info(f'{len(tops)} things to jump on, heights {hs}')
if len(tops)<12: err('at least 12 things to jump on (tops 1 to 9.5 m high, 1.5 m wide or more)')
if len(hs)<3: err('things to jump on need at least 3 different heights')
sp=M.get('spots') or {}
random.seed(3); sam=random.sample(cells,min(400,len(cells)))
def sees(q,y=1.6):
    a=(q[0],q[1],q[2]+y); v=[c for c in sam if ray(a,eye(c))]; return len(v)/len(sam),sum(1 for c in v if math.hypot(c[0]+.5-q[0],c[1]+.5-q[1])>18)/len(sam)
for k,lo in(('hide',4),('run',2),('snipe',2),('jump',2)):
    L=sp.get(k) or []
    if len(L)<lo: err(f'spots.{k}: at least {lo}')
    for q in L:
        P=[q.get('at')] if k in('hide','snipe') else q.get('path') or []
        if not P or None in P: err(f'spots.{k} "{q.get("label")}": needs '+('at [x,z,y]' if k in('hide','snipe') else 'path [[x,z,y],...]')); continue
        bad=[p for p in P if not node(*p)]
        if bad: err(f'spots.{k} "{q.get("label")}": {bad[0]} is not on standing room'); continue
        if k=='hide':
            v,_=sees(P[0]); info(f'hide "{q["label"]}": seen from {100*v:.0f}% of the map'+(' (soft: bushes, smoke..)' if q.get('soft') else ''))
            if v>0.3 and not q.get('soft'): err(f'hide "{q["label"]}" is seen from {100*v:.0f}% of the map: under 30%')
        if k=='snipe':
            v,l=sees(P[0]); info(f'snipe "{q["label"]}": sees {100*v:.0f}% of the map, {100*l:.0f}% over 18 m away')
            if l<0.08: err(f'snipe "{q["label"]}": too little to shoot at over 18 m')
            if v>0.7: warn(f'snipe "{q["label"]}" sees {100*v:.0f}% of the map: too strong')
        if k=='run':
            n=sum(math.hypot(a[0]-b[0],a[1]-b[1]) for a,b in zip(P,P[1:]))
            if n<30: err(f'run "{q["label"]}": {n:.0f} m, at least 30')
        if k=='jump':
            if len(P)<4: err(f'jump "{q["label"]}": at least 4 landings')
            for a,b in zip(P,P[1:]):
                g=math.hypot(a[0]-b[0],a[1]-b[1])
                if b[2]-a[2]>8.4 or g>9.5: err(f'jump "{q["label"]}": {a} to {b} is too far')
# cover: how far to something taller than you
tall=[s for s in so if s['h']>=2 and s.get('blocksSight',True)]
def dist(s,x,z):
    e=ext(s); 
    return max(0,math.hypot(x-s['x'],z-s['z'])-s['r']) if s['shape']=='cyl' else math.hypot(max(e[0]-x,0,x-e[1]),max(e[2]-z,0,z-e[3]))
if tall:
    v=sorted(min(dist(s,c[0]+.5,c[1]+.5) for s in tall) for c in cells); info(f'nearest cover: half the floor within {v[len(v)//2]:.1f} m, worst {v[-1]:.1f} m')
    if v[len(v)//2]>7: warn('cover is far away on average')
    if v[-1]>16: warn('some floor is over 16 m from any cover')
else: err('no cover')
def rim(x,z,y):
    return min([math.hypot(a,b) for a in range(-3,4) for b in range(-3,4) if (a or b) and not any(h>=y-2.9 for h in N.get((math.floor(x)+a,math.floor(z)+b),())) and not any(inside(s,x+a,z+b,.5) for s in so)] or [9])
for f in M['food']:
    if rim(f['x'],f['z'],f.get('y',0))<2: warn(f'food {f["id"]} is under 2 m from a drop: bots will not fetch it')
for j,p in enumerate(M['spawns4']):
    if rim(p[0],p[1],p[2] if len(p)>2 else 0)<2.5: err(f'start {j+1} is right on an edge')
# food
fw=M['foodWeights']
for k in fw:
    if k not in FOODS: err(f'unknown food {k}')
if abs(sum(fw.values())-100)>0.5: err(f'foodWeights add up to {sum(fw.values())}, not 100')
if sum(1 for v in fw.values() if v>0)<6: err('at least 6 foods')
if max(fw.values())>30: err('no food over 30%')
for g,n,need_ in((('grapes','blueberry','cheese','watermelon','pineapple','jelly'),'close-up food',10),(('tomato','banana','soda','ice','chili','cookie'),'mid-range food',20),(('carrot','cucumber'),'long-range food',8)):
    if sum(fw.get(k,0) for k in g)<need_: err(f'{n}: under {need_}% of the food')
t={}
for f in M['food']:
    t[f.get('tier')]=t.get(f.get('tier'),0)+1
    if f.get('tier') not in('common','power','heal','utensil'): err(f'food {f["id"]}: tier common, power, heal or utensil')
    for k in f.get('only',[]):
        if k not in FOODS: err(f'food {f["id"]}: unknown {k}')
info(f'food spots: {t}')
if not 8<=t.get('common',0)<=16: err('8 to 16 common food spots')
if not 1<=t.get('power',0)<=3: err('1 to 3 power spots')
if not 1<=t.get('utensil',0)<=2: err('1 or 2 utensil spots')
if not 1<=t.get('heal',0)<=2: err('1 or 2 heal spots')
for u in M['utensils']:
    if u not in TOYS: err(f'unknown utensil {u}')
if not 3<=len(M['utensils'])<=8: err('3 to 8 utensils')
g=M['gimmick']
for k in 'name what parts timetable telegraph advantage counter risk online fallback'.split():
    if not g.get(k) and k!='timetable': err(f'gimmick.{k} missing')
for q in g.get('parts',[]):
    if q not in ids: err(f'gimmick part {q} does not exist')
if len(g.get('advantage',[]))<3: err('gimmick.advantage: at least 3 clever uses')
T=g.get('timetable') or {}
if T and T.get('warn',0)<1: err('gimmick.timetable.warn: at least 1 s of warning')
if not 5<=len(M['callouts'])<=10: err('5 to 10 callouts')
for c in M['callouts']:
    if len(c.get('label',''))>18: err(f'callout "{c["label"]}" too long')
if len(M['tagline'])>70: err('tagline over 70 letters')
# the other states of the map (gimmick on): still whole?
if not STATE:
    if not M.get('states') : warn('no "states": list what the map looks like while the gimmick is on (hide/show/dy), or [] with the reason in gimmick.what') if 'states' not in M else None
    for st in M.get('states') or []:
        m=copy.deepcopy(M)
        for p in m['floors']+m['solids']:
            if p['id'] in st.get('hide',[]): p['off_at_start']=True
            if p['id'] in st.get('show',[]): p.pop('off_at_start',None)
            p['y']+=st.get('dy',{}).get(p['id'],0)
            mv=st.get('move',{}).get(p['id'])
            if mv: p['x']+=mv[0];p['z']+=mv[1]
        for q in st.get('hide',[])+st.get('show',[])+list(st.get('dy',{}))+list(st.get('move',{})):
            if q not in ids: err(f'state {st.get("name")}: unknown id {q}')
        with tempfile.NamedTemporaryFile('w',suffix='.json',delete=False) as t: json.dump(m,t)
        out=subprocess.run([sys.executable,__file__,t.name],capture_output=True,text=True,env={**os.environ,'MAPSTATE':'1'}).stdout; os.unlink(t.name)
        for l in out.split('\n'):
            if l.startswith('ERROR') and ('no way' in l or 'last ring' in l or 'not on standing' in l and 'spawn' in l): err(f'while "{st.get("name")}": {l[6:]}')
            if l.startswith('ERROR') and 'food' in l and 'reach' in l: warn(f'while "{st.get("name")}": {l[6:]}')
for l,tag in((E,'ERROR'),(W,'WARN '),(I,'info ')):
    for s in l: print(tag,s)
print('RESULT',f'{len(E)} errors, {len(W)} warnings'); sys.exit(1 if E else 0)
