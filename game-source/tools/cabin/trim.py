"""The trim of the cabin and the doors, built for the left side. Blender's space: x outwards, y backwards, z up, in metres, on the closed car."""
import sys, os, pickle, math; sys.path.insert(0,os.path.join(os.path.dirname(__file__),'..','engine'))
from kit import *; import skin as K; import kit, numpy as np
from mathutils.bvhtree import BVHTree
from collections import Counter, defaultdict
ALC,LEA,CPT,WEB,HOLE,STITCH,FLOCK=9,10,11,12,13,15,17
M_=lambda h,m,r,k=0:S(hexc(h),m,r,k)
alc=M_('34353a',0,.93,ALC); lea=M_('2b2c2f',0,.46,LEA); lea2=M_('27282b',0,.50,LEA); carpet=M_('26272a',0,.97,CPT); web=M_('5b5d62',0,.60,WEB); bind=M_('222326',0,.6,LEA); carb=M_('2b2d31',0,.3,CARBON)
grid=M_('4b4d51',1,.42,HOLE); plate=M_('b9bbbf',1,.30,BRUSH); satin=M_('85888d',1,.34); darkp=M_('2c2d31',1,.42,CAST); chrome=M_('d6d7da',1,.16); seal=M_('1d1e20',0,.62,RUBBER); ink=M_('0b0b0c',0,.55); joint=M_('070708',0,.95); redl=M_('b01a1a',0,.2); refl=M_('6e1013',0,.16); black_=M_('1a1b1d',1,.38,CAST); white=M_('b9bbc0',0,.6)
V,F,T,DV,DF,DT=pickle.load(open('/tmp/cab/geo.pkl','rb'))
def tree(v,f,t,want=None): return BVHTree.FromPolygons(v,[p for p,q in zip(f,t) if want is None or want(q)])
BODY=tree(V,F,T); TUB=tree(V,F,T,lambda q:q[0]=='Cockpit' and q[1] in(1,3)); FLOOR=tree(V,F,T,lambda q:q==('Cockpit',3)); SEAT=tree(V,F,T,lambda q:q[0]=='Seats'); DOOR=tree(DV,DF,DT,lambda q:q in(('InCarbonFiber',2),('InCarbonFiber',5),('Cockpit',13)))
def ray(b,o,d):
    d=Vector(d); h=b.ray_cast(Vector(o),d)
    if h[0] is None: return None
    n=h[1]; return h[0],(n if n.dot(d)<0 else -n)
onDoor=lambda a,b:ray(DOOR,(.3,a,b),(1,0,0)); onSill=lambda a,b:ray(TUB,(a,b,.6),(0,0,-1)); onFloor=lambda a,b:ray(FLOOR,(a,b,.6),(0,0,-1)); onFront=lambda a,b:ray(TUB,(a,-.33,b),(0,-1,0)); onRear=lambda a,b:ray(TUB,(a,.0,b),(0,1,0))
def smoothn(f,a,b,e=.012):
    """The place, with a normal that is averaged over the neighbourhood."""
    p=f(a,b)
    if p is None: return None
    q=[f(a+e,b),f(a-e,b),f(a,b+e),f(a,b-e)]; m=p[1].copy()
    for x in q:
        if x and x[1].dot(p[1])>.6: m+=x[1]
    return p[0],m.normalized()
def evenly(P,d):
    """The same line with points every d metres; P: list of (place, normal)."""
    out=[];left=0
    for (a,n),(b,m) in zip(P,P[1:]):
        L=(b-a).length
        if L<1e-6: continue
        t=left
        while t<L: k=t/L; out.append((a.lerp(b,k),n.lerp(m,k).normalized(),(b-a)/L)); t+=d
        left=t-L
    return out
def cord(P,r,surf,closed=False,seg=10,lift=0,shape=None):
    P=[p for p in P if p]; path=[p+n*lift for p,n in P]
    if closed and (path[0]-path[-1]).length<1e-4: path=path[:-1]
    tube(path,r,surf,seg,closed=closed,shape=shape)
def ribbon(P,w,th,surf,closed=False,edge=None,side=None):
    """A band: P is a list of (place, normal)."""
    P=[p for p in P if p]; bm=bmesh.new(); R=[]; N=len(P); e=min(th*.45,.0012)
    for i,(p,n) in enumerate(P):
        t=((P[(i+1)%N] if closed else P[min(N-1,i+1)])[0]-(P[i-1] if closed or i else P[0])[0]).normalized(); s=side if side else n.cross(t).normalized(); m=t.cross(s).normalized(); m=m if m.dot(n)>0 else -m
        R.append([bm.verts.new(p+s*a+m*b) for a,b in ((-w/2,0),(-w/2,th-e),(-w/2+e,th),(w/2-e,th),(w/2,th-e),(w/2,0))])
    for A,B in zip(R,R[1:]+([R[0]] if closed else [])):
        for i in range(6): j=(i+1)%6; bm.faces.new((A[i],A[j],B[j],B[i]))
    if not closed:
        for g in (R[0],R[-1]): bm.faces.new(g)
    add(bm,surf,40)
def torx(p,n,r=.0048,surf=bolt):
    lathe(p-n*.001,n,[(0,r*1.25),(.0012,r*1.25),(.0022,r),(.0026,r*.8),(.0026,r*.45),(.0008,r*.4),(.0008,0)],surf,14,angle=30)
def loops(name,q,door=False):
    v,f,t=(DV,DF,DT) if door else (V,F,T); E=Counter();P={}
    for p,u in zip(f,t):
        if u!=(name,q): continue
        k=[tuple(round(c*5000) for c in v[i]) for i in p]
        for i,a in zip(p,k): P[a]=Vector(v[i])
        for a,c in zip(k,k[1:]+k[:1]): E[tuple(sorted((a,c)))]+=1
    A=defaultdict(list)
    for (a,c),n in E.items():
        if n==1 and a!=c: A[a].append(c);A[c].append(a)
    seen=set();out=[]
    for s in A:
        if s in seen: continue
        L=[s];seen.add(s);cur=s
        while (nx:=[x for x in A[cur] if x not in seen]): cur=nx[0];seen.add(cur);L.append(cur)
        out.append([P[k] for k in L])
    return sorted(out,key=len,reverse=True)
E3=Vector((0,0,1)); XO=v(1,0,0); YB=v(0,1,0)

n_=kit.n
def teeth(p,d,R,r,h,k,surf):
    M=basis(p,d); poly=[]
    for i in range(k):
        for a,q in ((.0,r),(.28,r),(.40,R),(.72,R),(.88,r)): t=(i+a)*2*math.pi/k; poly.append((q*math.cos(t),q*math.sin(t)))
    slab(poly,M,h,surf,0)

def arm():
    """The arm that swings the door out. It turns in the body round an upright pin, and the door turns on its end."""
    B=v(.80,-.835,.378); J=v(.80,-.523,.378); L=.312
    out=[]
    for i in range(61):   # the outline, seen from the side
        t=i/60; out.append((-.002+L*t,.050-.020*math.sin(math.pi*t)**1.0-.012*t))
    top=[(a,b) for a,b in out]; poly=top+[(a,-b) for a,b in reversed(top)]
    M=Matrix(((0,0,1,B.x-.007),(1,0,0,B.y),(0,1,0,B.z),(0,0,0,1)))
    slab(poly[::2],M,.014,alu,.001)
    for s in (1,-1): ribbon([(v(B.x,B.y+a,B.z+s*(b-.004)),v(0,0,s)) for a,b in top[::3]],.050,.008,alu,side=XO)
    for a,b in ((.075,.135),(.135,.195),(.195,.250)):
        za,zb=(.036,-.036) if a in(.075,.195) else (-.034,.034)
        for s in (1,-1): p,q=v(B.x+s*.013,B.y+a,B.z+za),v(B.x+s*.013,B.y+b,B.z+zb); rod(p,q,.0062,alu,10,.001)
    lathe(B-E3*.078,E3,[(0,0),(0,.024),(.006,.030),(.150,.030),(.156,.024),(.156,.013),(.160,.013),(.160,0)],alu,40,angle=30); lathe(B-E3*.050,E3,[(0,.0302),(0,.036),(.100,.036),(.100,.0302)],plate,40,angle=30,close=True); teeth(B+E3*.052,E3,.044,.036,.010,30,steel)
    lathe(J-XO*.030,XO,[(0,0),(0,.030),(.003,.034),(.046,.034),(.046,0)],alu,44,angle=30); lathe(J-XO*.034,XO,[(0,0),(0,.013),(.006,.015),(.006,0)],bolt,24,angle=30)
    for a in range(6): t=a*math.pi/3; cap(J+v(-.030,.0235*math.cos(t),.0235*math.sin(t)),v(-1,0,0),.0036,boltb,washer=False)
    # the rod that keeps swinging and turning in step, with its joints
    a,b=v(.832,-.800,.424),v(.832,-.548,.408); rod(a,b,.0058,polish,16); 
    for p,q in ((a,1),(b,-1)): d=(b-a).normalized()*q; hexn(p+d*.018,d,.0095,.010,steel); lathe(p-XO*.007,XO,[(0,0),(0,.009),(.002,.0115),(.012,.0115),(.014,.009),(.014,0)],plate,22); rod(p-XO*.030,p,.0050,bolt,12)
    # the gas strut that carries the weight
    a,b=v(.768,-.812,.326),v(.768,-.550,.346); m=a.lerp(b,.60); rod(a,m,.0115,gloss,22,.003); rod(m,b,.0050,polish,14); lathe(a.lerp(b,.585),b-a,[(0,.0116),(0,.0126),(.006,.0126),(.006,.0116)],steel,22,close=True)
    for p in (a,b): lathe(p-XO*.006,XO,[(0,0),(0,.008),(.012,.008),(.012,0)],steel,18); rod(p,p+XO*.03,.0045,bolt,12)
    # the wires for window, lock and speaker run in a ribbed hose
    P=spline([v(.752,-.83,.405),v(.750,-.76,.418),v(.752,-.66,.412),v(.756,-.58,.420),v(.775,-.53,.43)],9)
    tube(P,lambda t:.0085+.0011*math.sin(t*math.pi*2*(46 if Q>.7 else 20)),rubber,12) if Q>.7 else tube(P,.0088,rubber,7)

def rim():
    """The seal round the opening. With the door shut it would be pressed flat."""
    # rubber round the whole opening
    big=[l for l in loops('Cockpit',1) if len(l)>200][0]; i=min(range(len(big)),key=lambda i:(big[i]-v(.72,.52,.78)).length); j=min(range(len(big)),key=lambda i:(big[i]-v(.84,-.69,.69)).length)
    run=lambda i,j:[big[k%len(big)] for k in range(i,j if j>i else j+len(big))]; low=min(run(i,j),run(j,i),key=lambda r:abs(len(r)-60)+(999 if all(q.z>.2 or q.z<.13 for q in r) else 0)); low=low if (low[0]-v(.72,.52,.78)).length<.1 else low[::-1]
    top=[v(*q) for q in ((.80,-.655,.705),(.775,-.56,.735),(.752,-.47,.752),(.742,-.405,.772),(.705,-.345,.838),(.665,-.308,.872),(.612,-.262,.928),(.572,-.215,.962),(.553,-.13,.982),(.552,0,.985),(.553,.15,.985),(.556,.30,.976),(.560,.42,.965),(.572,.49,.948),(.63,.515,.88))]
    P=[low[0]]+[q for p,q in zip(low,low[1:]) if (p-q).length>.004]+top; mid=v(.78,-.08,.52); out=lambda p:v(.75,(p.y-mid.y)*.5,(p.z-mid.z)*.8).normalized()
    ring=spline(P+[P[0]],4); L=[(q,m) for q,m,_ in evenly([(q,out(q)) for q in ring],.012)]; L=[(q+(mid-q).normalized()*.013,m) for q,m in L]
    L=[(h[0] if (h:=BODY.find_nearest(q))[3]<.02 else q,m) for q,m in L]
    for _ in range(4): L=[((L[i-1][0]+L[i][0]*2+L[(i+1)%len(L)][0])/4,(L[i-1][1]+L[i][1]*2+L[(i+1)%len(L)][1]).normalized()) for i in range(len(L))]
    cord(L+[L[0]],.0075,seal,True,12,.003)

A_=lambda *p:np.array(p,float)
def field(ray_,o,**k):
    o=A_(*[q[:2] for q in o]); lo,hi=o.min(0)-.012,o.max(0)+.012; ax,sg=k.pop('ax'); return K.Field(ray_,(lo[0],hi[0]),(lo[1],hi[1]),ax,sg,**k)
def out_(o):
    p=A_(*[q[:2] for q in o]); return lambda a,b:not K.inside(A_((a,b)),p)[0]
def button(p,n,r=.0036,surf=black_):
    """A small button-head screw."""
    k=n_(18) if Q>.7 else 9
    lathe(p-n*.0015,n,[(0,r*1.12),(.0018,r*1.12),(.0024,r),(.0033,r*.84),(.0038,r*.62),(.0038,r*.46),(.0020,r*.42),(.0020,0)],surf,k,angle=35)
def sheet(f,outline,surf,th=.0022,bev=.0010,r=.006,step=.006,holes=(),sew=0,lift=0):
    """A thin plate of metal with a rounded edge, on a surface."""
    P=K.panel(f,outline,surf,thick=th,roll=bev,deep=.0005,r=r,step=step,uneven=0,sew=sew,holes=holes,W=0,Q=max(Q,.6)); K.gap(P,joint,.0016); K.edges.pop(); return P
def vec(p): return Vector([float(x) for x in p])
def on(P,a,b,over=0): p,n=P.at(A_((a,b)),over); return vec(p[0]),vec(n[0])

def door():
    D=dict(ax=(0,-1),step=.004)
    # above the crease: quilted Alcantara. Below it, in the hollow: leather with a speaker
    up=[(-.338,.617,.02),(-.338,.572,.02),(-.24,.552),(-.14,.522,.05),(-.055,.503,.05),(.025,.474,.05),(.085,.440,.05),(.132,.406,.02),(.172,.392,.012),(.212,.420,.03),(.275,.478,.05),(.335,.540,.04),(.378,.603,.015),(.378,.619,.01)]
    f=field(onDoor,up,smooth=2,skip=out_(up),**D)
    strap=[(a,b) for a,b in ((-.045,.560),(.155,.560))]; hole=lambda c:[(c[0]+x,c[1]+y) for x,y in K.rounded([(-.017,-.017),(.017,-.017),(.017,.017),(-.017,.017)],.0165,.004)]
    p=K.panel(f,up,alc,thick=.0085,roll=.011,deep=.003,r=.02,quilt=.034,seams=(),seed=3,sew=.0085,Q=Q,W=.35); K.gap(p,joint,.0036,real=onDoor)
    lo=[(-.348,.488,.02),(-.348,.314,.02),(.055,.314,.02),(.142,.326,.02),(.118,.352,.03),(.055,.392,.05),(-.02,.424,.05),(-.12,.450,.05),(-.23,.472,.06)]
    g=field(onDoor,lo,smooth=2,skip=out_(lo),**D); c=A_((-.232,.384)); R=.0575; ring=lambda r,k=64:[(c[0,0]+r*math.cos(t),c[0,1]+r*math.sin(t)) for t in [2*math.pi*i/k for i in range(k)]]
    q=K.panel(g,lo,lea,thick=.0085,roll=.011,deep=.003,r=.02,seams=[([(-.150,.462),(-.152,.42),(-.150,.36),(-.152,.306)],'double')],holes=[ring(R)],seed=5,sew=.0085,uneven=.0011,Q=Q,W=.55); K.gap(q,joint,.0036,real=onDoor)
    c_,n=on(q,*c[0]) if False else (vec(g(c)[0][0]),vec(g(c)[1][0])); M=basis(c_,n)
    lathe(c_-n*.003,n,[(0,.0585),(.0095,.0585),(.0112,.0570),(.0112,.0535),(.0085,.0515),(.0045,.0505)],satin,96,angle=30)
    # the grille bulges a little
    lathe(c_+n*.0042,n,[(.0016+.0040*(1-(r/.0512)**2),r) for r in (.0512,.045,.036,.025,.012,0)],grid,64,angle=60)
    b_=[M@v(.0230*math.cos(t),.0230*math.sin(t),0) for t in ()]
    # the strap to pull it shut, screwed on with two caps
    a,b=[on(p,*q,.0004) for q in strap]; n=(a[1]+b[1]).normalized(); P=[]; N=n_(40)
    for i in range(N+1): t=i/N; h=.0025+.028*math.sin(math.pi*t)**.8; P.append((a[0].lerp(b[0],t)+n*h,n))
    band(P,.026,.0042,lea,sew=.0030,seed=2)
    for p_,q_ in (a,b): lathe(p_+n*.001,n,[(0,.0138),(.0075,.0138),(.0088,.0128),(.0090,.0070),(.0064,.0062),(.0064,0)],satin,36,angle=30)
    # double seam along the leather rail under the window
    for z in (.662,.6695): seamline([onDoor(-.265+.66*i/90,z+.012*(i/90)) for i in range(91)],lea)
    for y,z in ((-.352,.545),(-.02,.292),(.255,.425),(.418,.632)):
        h=smoothn(onDoor,y,z)
        if h: button(h[0],h[1],.0034)
    # the seal along the edge
    e=[(-.366,.60),(-.366,.45),(-.364,.30),(-.33,.272),(-.15,.272),(.05,.272),(.105,.295),(.19,.375),(.27,.445),(.345,.515),(.415,.605),(.435,.645)]
    L=[h for p in spline([Vector((*q,0)) for q in e],8) if (h:=onDoor(p.x,p.y))]
    x=[h[0].x for h in L]; L=[h for i,h in enumerate(L) if abs(h[0].x-sorted(x[max(0,i-4):i+5])[len(x[max(0,i-4):i+5])//2])<.012]
    for _ in range(6): L=[L[0]]+[((L[i-1][0]+L[i][0]*2+L[i+1][0])/4,(L[i-1][1]+L[i][1]*2+L[i+1][1]).normalized()) for i in range(1,len(L)-1)]+[L[-1]]
    cord(L,.0058,seal,seg=14,lift=.0028)
    # the lock at the back edge
    o=v(.735,.418,.585); R=Matrix.Rotation(math.radians(-32),3,'X')
    box(o,(.034,.012,.075),satin,.003,R); box(o+v(0,.0075,0),(.012,.006,.038),darkp,.002,R)
    for s in (-1,1): button(o+R@v(s*.010,.006,s*.029),R@v(0,1,0),.0042)
    # where the arm holds the door: a flange, a bevel gear, and its bracket
    J=v(.80,-.523,.378)
    lathe(J+v(.020,0,0),XO,[(0,0),(0,.034),(.012,.034),(.012,.058),(.020,.058),(.022,.056),(.022,0)],plate,64,angle=30)
    for a in range(8): t=a*math.pi/4; cap(J+v(.012+.020,.048*math.cos(t),.048*math.sin(t)),v(-1,0,0),.0045,boltb,washer=False)
    teeth(J+v(.006,0,0),XO,.040,.032,.012,28,steel)
    box(J+v(.050,.045,.0),(.018,.20,.072),darkp,.006); box(J+v(.050,.10,.0),(.024,.05,.10),darkp,.006)
    for y in (.09,.13): cap(J+v(.041,y,.02),v(-1,0,0),.0048,bolt); cap(J+v(.041,y,-.02),v(-1,0,0),.0048,bolt)
    q_=smoothn(onDoor,-.14,.283); led(q_[0]+q_[1]*.001,q_[1],YB,.017,.0045)
    # a small lamp that shows the open door to others, and one that lights the ground below
    p,q=smoothn(onDoor,-.265,.293); M=basis(p,q,YB); slab(rrect(.022,.0062,.003),M,.0045,refl,.0014); slab(rrect(.0245,.0085,.0042),M,.0030,black_,.001)
    # a welt where the panel ends
    cord([smoothn(onDoor,y/100,.6335) for y in range(-27,43,2)],.0052,lea,seg=12,lift=.0006)
def seamline(P,surf,step=.004,lift=.0004):
    """Stitches along a line of (place, normal)."""
    P=[p for p in P if p]
    if len(P)<4: return
    L=evenly(P,step if Q>.7 else .009); w=.0021; R=np.array([[p+n.cross(t).normalized()*s*w+n*(lift+(.00012 if s==0 else 0)) for s in (-1,0,1)] for p,n,t in L]); K.strip(R,np.array([n for _,n,_ in L]),surf,w)
def band(P,w,th,surf,sew=0,seed=0,cup=0,ends=True,W=.3,twist=0,lines=None):
    """A band of leather or webbing with soft edges. P: list of (place, normal). Its texture runs along it."""
    P=[p for p in P if p]; X=np.array([p for p,_ in P]); N=K.unit(np.array([n for _,n in P],float)); T=K.unit(np.gradient(X,axis=0)); S_=K.unit(np.cross(N,T)); N=K.unit(np.cross(T,S_)); N*=np.sign((N*np.array([n for _,n in P])).sum(1))[:,None]
    d=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(X,axis=0),axis=1))]); h=w/2; e=min(th/2,.0022)
    side=[(-h,th*.5),(-h+e*.3,th-e*.3),(-h+e,th),(-h*.55,th),(0,th),(h*.55,th),(h-e,th),(h-e*.3,th-e*.3),(h,th*.5),(h-e*.3,e*.3),(h-e,0),(-h+e,0),(-h+e*.3,e*.3)]
    if Q<.7: side=[(-h,th*.5),(-h+e,th),(0,th),(h-e,th),(h,th*.5),(h-e,0),(-h+e,0)]
    k=len(side); wob=K.waves(np.stack([d,d*0+seed],1),seed+11,.11); V=[];UV=[]
    for a,b in side: q=(a/h)**2; V.append(X+S_*a+N*(b+(cup*wob*q)[:,None])); UV.append(np.stack([d,np.full_like(d,a)],1))
    V=np.stack(V,1).reshape(-1,3); UV=np.stack(UV,1).reshape(-1,2); n=len(X); F=[]
    for i in range(n-1):
        for j in range(k): q=(j+1)%k; F+=[(i*k+j,i*k+q,i*k+k+q),(i*k+j,i*k+k+q,i*k+k+j)]
    if ends:
        for i in (0,n-1): F+=[(i*k,i*k+j,i*k+j+1) for j in range(1,k-1)]
    mid=np.repeat(X+N*th/2,k,0); K.put(V,F,surf,UV,face=V-mid,W=W)
    for a in ([-h+sew,h-sew] if sew else [])+list(lines or []):
        q=(a/h)**2; R=np.stack([X+S_*(a+s*.0021)+N*(th+(cup*wob*q)[:,None]+.00025+(.0001 if s==0 else 0)) for s in (-1,0,1)],1); K.strip(R,N,surf,.0021)
    return X,N,S_,d

SK=pickle.load(open('/tmp/cab/skins.pkl','rb'))
def shell(key,surf,L,cut=(),pick=None,W=0,mv=None,right=False,fine=None):
    """A surface of the model itself, in finer pieces, so that light and shade can be noted on it."""
    V,N,F=SK[key]
    if not right: V,N,F,_=K.split(V,N,F,L/max(.5,Q),[lambda p:p[:,0]-1e-4,*cut],fine); c=V[F].mean(1); F=F[c[:,0]>0]
    else: V,N,F,_=K.split(V,N,F,L/max(.5,Q),cut)
    if mv is not None: V=V+N*mv(V,N)[:,None]
    if pick is None: S_=surf
    else: S_=[pick(V[F].mean(1),K.unit(N[F].mean(1))),surf]
    n=np.zeros_like(V)+N if mv is None else None
    K.put(V,F,S_,None,N=n,face=N,W=W)
    return V,N,F
def frame_():
    """What stays on the body: sill, walls, floor, frame."""
    # the tub itself: carbon where people step over it, carpet in the footwell, the rest Alcantara
    def what(c,n):
        o=np.zeros(len(c),int); o[(c[:,1]<-.655)&(c[:,0]<.665)&(c[:,2]<.52)]=2; o[(c[:,0]>.768)&(c[:,2]<.25)&(c[:,1]<.115)&(c[:,1]>-.66)]=1; o[(c[:,0]<.640)&(c[:,2]<.235)]=2; return o
    # the sill: one leather bolster from the front wall to the seat
    o=[(.6455,-.588,.016),(.768,-.588,.016),(.768,.088,.016),(.6455,.088,.016)]; f=field(onSill,o,ax=(2,1),step=.004,smooth=2,jump=(.215,.27))
    s=K.panel(f,o,lea,thick=.013,roll=.017,deep=.003,seams=[([(.7055,-.60),(.7055,-.25),(.7055,.10)],'double')],seed=9,sew=0,uneven=.0011,Q=Q,W=.55); K.gap(s,joint,.0035,real=onSill)
    # the step plate, let into the carbon
    o=[(.796,-.500),(.796,-.120),(.862,-.170),(.876,-.540)]; f=field(onSill,o,ax=(2,1),step=.004,poly=2); p=sheet(f,o,plate,.0026,.0011,.007)
    for a,b in ((.8035,-.4925),(.8035,-.139),(.8565,-.182),(.8675,-.527)): h=on(p,a,b); button(h[0],h[1],.0031)
    i=K.inset(p.o,.0048); t=K.unit(np.roll(i,-1,0)-np.roll(i,1,0)); m=np.stack([-t[:,1],t[:,0]],1)*.00035; a,n=p.at(i-m,.0002); b,_=p.at(i+m,.0002); k=len(i); K.put(np.vstack([a,b]),[q for j in range(k) for q in ((j,(j+1)%k,k+(j+1)%k),(j,k+(j+1)%k,k+j))],ink,None,face=np.vstack([n,n]))
    # the wall in front of the door: one padded panel that leaves the opening for the arm free
    H=[l for l in loops('Cockpit',1) if 20<len(l)<30 and l[0].x>0][0]; c=sum(H,Vector())/len(H); H=sorted(H,key=lambda q:math.atan2(q.z-c.z,q.x-c.x)); hx=[(q.x,q.z) for q in H]; grow=[(c.x+(a-c.x)*1.18,c.z+(b-c.z)*1.13) for a,b in hx]
    o=[(.690,.268,.02),(.902,.268,.02),(.902,.45,.05),(.896,.602,.02),(.800,.602,.02),(.783,.540,.03),(.742,.508,.03),(.704,.462,.04),(.690,.36,.05)]
    f=field(onFront,o,ax=(1,1),step=.004,poly=4,skip=lambda a,b:out_(o)(a,b) or K.inside(A_((a,b)),A_(*grow))[0])
    w=K.panel(f,o,alc,thick=.0095,roll=.012,deep=.004,seams=[([(.783,.533),(.83,.540),(.905,.536)],'double')],holes=[grow],seed=21,sew=.0085,uneven=.0009,Q=Q,W=.4); K.gap(w,joint,.0036,real=onFront)
    # the opening is closed with a grille in a dark frame
    P_=[f(A_(q)) for q in hx]; big=[(vec(p[0]),vec(n[0])) for p,n in P_]; c=sum((p for p,_ in big),Vector())/len(big); nn=sum((n for _,n in big),Vector()).normalized(); M=basis(c,nn,E3); Mi=M.inverted()
    g=A_(*hx); g=g.mean(0)+(g-g.mean(0))*1.06; K.panel(f,[tuple(q) for q in g],grid,thick=-.0010,roll=.002,deep=.0010,r=.004,step=.006,uneven=0,sew=0,Q=Q,W=0); K.edges.pop(); ribbon([(c+(p-c)*1.09-nn*.002,nn) for p,_ in big],.0085,.0062,black_,True)
    for sx,sz in ((-1,-1),(1,-1),(1,1),(-1,1)): q=max(big,key=lambda b:(b[0].x-c.x)*sx+(b[0].z-c.z)*sz)[0]; button(c+(q-c)*1.075+nn*.0040,nn,.0022,bolt)
    # the slope behind the seat's side: quilted, as wide as the slope
    o=[(.682,.285,.02),(.835,.285,.02),(.865,.345,.05),(.893,.430,.08),(.908,.530,.08),(.900,.640,.06),(.868,.742,.02),(.690,.742,.02)]
    f=field(onRear,o,ax=(1,-1),step=.004,smooth=2); hh=[(.772,.631),(.830,.631),(.830,.681),(.772,.681)]
    r=K.panel(f,o,alc,thick=.0095,roll=.012,deep=.003,quilt=.036,holes=[hh],seed=31,sew=.0085,Q=Q,W=.35); K.gap(r,joint,.0038,real=onRear)
    # the bolt that the door's lock closes on
    q,m=[vec(x[0]) for x in f(A_((.801,.656)))]; M=basis(q,m,E3); slab(rrect(.0275,.0215,.004),M@Matrix.Translation((0,0,-.002)),.0065,satin,.001); a,b=M@v(-.012,.0,.004),M@v(.012,0,.004); tube(bend([a,a+m*.024,b+m*.024,b],.009),.0038,chrome,16)
    for t in (-.021,.021): button(M@v(t,.0,.0045),m,.0036)
    # the mat, its bound edge, and a heel plate with raised studs
    o=[(.165,-.795,.03),(.575,-.765,.03),(.575,-.440,.03),(.165,-.440,.03)]; f=field(onFloor,o,ax=(2,1),step=.006,smooth=2,jump=(.09,.135)); m=K.panel(f,o,carpet,thick=.0085,roll=.004,deep=.002,step=.012,uneven=.0010,seed=41,sew=0,Q=Q,W=0)
    e=K.resample(m.o,.004,True); P,N=m.at(K.inset(e,.0025),0); cord([(vec(p),vec(n)) for p,n in zip(P,N)]+[(vec(P[0]),vec(N[0]))],.0040,bind,True,10,-.0010); K.stitches(m.at,np.vstack([(z:=K.inset(m.o,.0095)),z[:1]]),lea,Q,over=.0008)
    o=[(.262,-.702),(.482,-.702),(.482,-.558),(.262,-.558)]; g=lambda q:(lambda P,N:(P+N*.0082,N))(*f(q)); k=sheet(g,o,plate,.0026,.0012,.010,.010)
    for u in (.272,.472):
        for w_ in (-.692,-.568): h=on(k,u,w_); button(h[0],h[1],.0034)
    for i in range(9):
        for j in range(5):
            a,b=.288+i*.0210,-.676+j*.0230+(.0 if i%2 else .0)
            h=on(k,a,b); t=math.pi/4*(1 if (i+j)%2 else -1); M=Matrix(((math.cos(t),-math.sin(t),0,h[0].x),(math.sin(t),math.cos(t),0,h[0].y),(0,0,1,h[0].z-.0002),(0,0,0,1))); slab(rrect(.0068,.0022,.0021,3),M,.0014,chrome,.0006)
    shell(('Cockpit',1),[alc,carb,carpet],.018,[lambda p:p[:,0]-.768,lambda p:p[:,2]-.25,lambda p:p[:,1]-.115],what,W=.10,fine=K.edges); shell(('Cockpit',3),carpet,.030); shell(('Cockpit',2),alc,.024); shell(('Cockpit',36),alc,.018,right=True) 

GLOW=18; lens=M_('5c5a56',0,.3,GLOW)
def led(p,n,up,a=.011,b=.0035):
    """A small lamp behind a frosted lens."""
    M=basis(p,n,up); slab(rrect(a+.003,b+.003,b*.9+.002),M,.0030,black_,.0010); slab(rrect(a,b,b*.95),M,.0038,lens,.0008)
def lights():
    # over the seats, on the sill towards the footwell, and under the door
    h=BODY.ray_cast(v(.055,.10,.80),E3)
    print('roof',h[0]); led((h[0] if h[0] else v(.055,.10,.965))-E3*.0005,-E3,YB,.016,.006)
def pane():
    """The ground edge of the side window."""
    l=loops('Cockpit',61,True)[0]; X=K.resample(K.rounded([(p.y,p.z) for p in l],.012,.008),.008,True); P=np.array([tuple(p) for p in l]); from scipy.interpolate import LinearNDInterpolator as I_,NearestNDInterpolator as N_
    dv=np.array(DV); q=np.unique(np.array([k for p_,t_ in zip(DF,DT) if t_==('Cockpit',61) for k in p_])); a=I_(dv[q][:,1:],dv[q][:,0])(X); b=N_(dv[q][:,1:],dv[q][:,0])(X); x=np.where(np.isnan(a),b,a); L=[(v(x[i],*X[i]),XO) for i in range(len(X))]; cord(L+[L[0]],.0019,M_('a9c4b6',0,.12),True,6)
def dash():
    lights()
    b=tree(V,F,T,lambda q:q==('Cockpit',8) or q==('Cockpit',7)); top=lambda a,c:ray(b,(a,c,.80),(0,0,-1)); face=lambda a,c:ray(b,(a,-.2,c),(0,-1,0))
    for o in (0,.0078): seamline([top(.165+.45*i/90,-.690-o) for i in range(91)],lea,lift=.0014); seamline([face(.165+.45*i/90,.600+o) for i in range(91)],lea,lift=.0014)

C=.38
def sheets():
    """Everything that is upholstered so far, to lay other things on."""
    vs=[];fs=[];n=0
    for r in K.raw:
        if isinstance(r['S'],S) and r['S'].kind>=STITCH: continue
        vs.append(r['V']); fs.append(r['F']+n); n+=len(r['V'])
    return BVHTree.FromPolygons(np.vstack(vs).tolist(),np.vstack(fs).tolist())
def seat():
    c1=lambda V,N:K.waves(V[:,[0,2]],5,.09)*.0010+K.waves(V[:,[1,2]],6,.035)*.0004
    def back_kind(c,n): return ((np.abs(c[:,0]-C)<.080)&(c[:,2]>.705)&(c[:,2]<.90)&(n[:,1]<-.35)).astype(int)
    shell(('Seats',1),[lea,alc],.013,[lambda p:p[:,2]-.705,lambda p:np.abs(p[:,0]-C)-.080],back_kind,W=.6,mv=c1); shell(('Seats',2),lea2,.02,W=.3); shell(('Seats',5),lea2,.024,W=.4); shell(('Seats',13),joint,.02); shell(('Seats',11),alc,.01)
    side=lambda V,N:K.waves(V[:,[0,1]],8,.075)*.0013+K.waves(V[:,[1,2]],9,.030)*.0005
    for q in (8,10): shell(('Seats',q),lea,.010,W=.75,mv=side)
    R=[]   # what the belts lie on
    def on_seat(want): return tree(V,F,T,want)
    B5=on_seat(lambda q:q==('Seats',5)); B2=on_seat(lambda q:q in(('Seats',2),('Seats',1))); B1=on_seat(lambda q:q==('Seats',1)); BS=on_seat(lambda q:q in(('Seats',8),('Seats',10)))
    dn=lambda a,b:ray(B5,(a,b,.62),(0,0,-1)); bk=lambda a,b:ray(B2,(a,-.3,b),(0,1,0)); b1=lambda a,b:ray(B1,(a,-.3,b),(0,1,0)); ds=lambda a,b:ray(BS,(a,b,.62),(0,0,-1))
    SKIN=sheets()
    sb=lambda a,b:ray(SKIN,(a,-.3,b),(0,1,0)); sd=lambda a,b:ray(SKIN,(a,b,.62),(0,0,-1))
    # seams on the leather of the back and the sides
    for s in (-1,1):
        for off in (0,.0075): seamline([sb(C+s*(.142+off+.030*math.sin(i/70*2.2)),.40+.27*i/70) for i in range(71)],lea)
        for off in (0,.0075): seamline([sd(C+s*(.206+off-.030*max(0,(i-25)/55)),-.335+.40*i/80) for i in range(81)],lea)
        seamline([sb(C+s*(.083),.712+.165*i/40) for i in range(41)],lea)
    for off in (-.004,.004): seamline([sb(C-.079+.158*i/40,.705+off) for i in range(41)],lea)
    # the cushion: Alcantara with four channels across, narrower towards the back
    o=[(.236,-.372,.03),(.524,-.372,.03),(.480,-.12,.10),(.470,.110,.012),(.290,.110,.012),(.280,-.12,.10)]; f=field(dn,o,ax=(2,1),step=.004,smooth=2)
    seams=[([(C-.16,y),(C,y-.004),(C+.16,y)],'single') for y in (-.300,-.225,-.150,-.075,.0)]; slot=[(C-.029,-.121),(C+.029,-.121),(C+.029,-.107),(C-.029,-.107)]
    cu=K.panel(f,o,alc,thick=.011,roll=.013,deep=.003,seams=seams,holes=[slot],puff=.0055,seed=51,sew=.0085,uneven=.0012,Q=Q,W=.55); K.gap(cu,joint,.0030,real=dn)
    # the back: quilted, with its three openings
    o=[(.2825,.3475,.012),(.4775,.3475,.012),(.4745,.48,.05),(.4735,.606,.022),(.2865,.606,.022),(.2855,.48,.05)]; hs=[[(C-.0375,z-d),(C+.0375,z-d),(C+.0375,z+u),(C-.0375,z+u)] for z,d,u in ((.584,.0175,.014),(.500,.0130,.0135),(.418,.0155,.0135))]
    f2=field(bk,o,ax=(1,-1),step=.003,smooth=2,skip=lambda a,b:any(abs(a-C)<.040 and h[0][1]-.002<b<h[2][1]+.002 for h in hs))
    ba=K.panel(f2,o,alc,thick=.0085,roll=.010,deep=.002,holes=hs,quilt=.032,seed=61,sew=.0075,Q=Q,W=.35); K.gap(ba,joint,.0030,real=bk)
    for h in hs:
        P,N=f2(K.resample(K.rounded(h,.009,.003),.004,True)); cord([(vec(p),vec(n)) for p,n in zip(P,N)]+[(vec(P[0]),vec(N[0]))],.0034,black_,True,10,.0040)
    # the slot for the shoulder belts, with its frame
    f3=K.Field(b1,(.27,.49),(.625,.70),1,-1,.004,2,skip=lambda a,b:.636<b<.688); z0=.6625; o=[(C-.092,z0-.0125),(C+.092,z0-.0125),(C+.092,z0+.0125),(C-.092,z0+.0125)]
    ring=K.rounded(o,.0122,.003); P,N=f3(ring); K.put(np.vstack([P+N*.0035,P[:1]*0+P.mean(0)-N.mean(0)*.004]),[(i,(i+1)%len(P),len(P)) for i in range(len(P))],joint,None,face=np.vstack([N,N[:1]])); L=[(vec(p),vec(n)) for p,n in zip(P,N)]; cord(L+[L[0]],.0050,black_,True,12,.0038)
    P,N=cu.f(K.rounded(slot,.006,.003)); L=[(vec(p),vec(n)) for p,n in zip(P,N)]; cord(L+[L[0]],.0036,black_,True,10,.0075)
    # what the belts lie on
    REST=sheets()
    def drape(P,slack=70,clear=.0006,w=.046,ends=(1,1),free=0):
        """A belt pulled along P: straight where it can be, and never inside what it lies on."""
        X=K.resample(K.curve([tuple(p) for p,_ in P],10),.006); Nn=[]
        G=np.array([tuple(n) for _,n in P]); 
        def pushed(X):
            Y=X.copy(); N=np.zeros_like(X)
            T=K.unit(np.gradient(X,axis=0))
            for i,x in enumerate(X):
                h=REST.find_nearest(vec(x)); n0=G[min(len(G)-1,int(i/len(X)*len(G)))]; n=np.array(h[1]); n=n if n@n0>0 else -n; N[i]=n; s=np.cross(n,T[i]); m=0
                for a in (-.42,0,.42):
                    q=x+s*a*w; g=REST.ray_cast(vec(q+n*.05),vec(-n))
                    if g[0] is not None: m=max(m,(np.array(g[0])-q)@n+clear)
                if m>0 and m<.04 and max(3,free/.006)<i<len(X)-ends[1]*2: Y[i]=x+n*m
            return Y,N
        for _ in range(slack//10):
            X,N=pushed(X)
            for _ in range(6): X[1:-1]=X[1:-1]*.4+(X[:-2]+X[2:])*.3
        X,N=pushed(X)
        from scipy.ndimage import gaussian_filter1d as gf; X[2:-2]=gf(X,1.2,axis=0)[2:-2]; N=K.unit(gf(N,4,axis=0)); return [(vec(x),vec(n)) for x,n in zip(X,N)]
    lk,ln=on(cu,C,.036); lock=lk+ln*.0125
    for s in (-1,1):
        P=[(v(C+s*.052,.392,.6635),v(0,-1,0)),(v(C+s*.0525,.350,.6635),v(0,-.9,.3))]
        for a,z in ((.054,.625),(.055,.57),(.053,.51),(.050,.45),(.045,.395),(.039,.355)): h=bk(C+s*a,z); P.append((h[0]+h[1]*.012,h[1]))
        P.append((lock+v(s*.026,.052,.002),ln)); L=drape(P); band(L,.046,.0022,web,cup=.0012,seed=int(3+s))
        d=0; at_=[]
        for i in range(1,len(L)): d+=(L[i][0]-L[i-1][0]).length; at_.append(d)
        cut_=lambda a,b:[l for l,q in zip(L[1:],at_) if a<=q<=b]
        # a soft sleeve for the shoulder
        T_=cut_(.055,.205); band([(p+n*(-.0012),n) for p,n in T_],.060,.0088,alc,sew=.0050,seed=int(13+s),cup=.0014,W=.5)
        # the buckle that sets the length, and the loose end behind it
        T_=cut_(.232,.262); slide(T_[len(T_)//2],T_[-1][0]-T_[0][0])
        T_=cut_(.225,.330); band([(p+n*(.0026+.0022*math.sin(i/len(T_)*3)),(n+v(0,0,0)).normalized()) for i,(p,n) in enumerate(T_)],.045,.0020,web,seed=int(23+s),lines=[-.012,.012],cup=.0016)
        tongue(lock,(L[-1][0]-L[-3][0]).normalized(),L[-1][0],ln)
        # over the lap
        P=[(v(C+s*.168,.168,.262),v(s*.2,-.3,.9).normalized()),(v(C+s*.146,.128,.285),v(s*.2,-.3,.9).normalized())]
        for a,y in ((.122,.092),): h=sd(C+s*a,y); P.append((h[0]+h[1]*.010,h[1]))
        for a,y in ((.092,.066),): h=dn(C+s*a,y); P.append((h[0]+h[1]*.016,h[1]))
        P.append((lock+v(s*.060,.018,.001),ln)); L=drape(P,free=.05); band(L,.046,.0022,web,cup=.0010,seed=int(33+s)); tongue(lock,(L[-1][0]-L[-3][0]).normalized(),L[-1][0],ln)
    P=[(v(C,-.112,.262),v(0,-.3,1).normalized()),(v(C,-.111,.290),v(0,-.6,.8).normalized())]+[((h:=dn(C,y))[0]+h[1]*.016,h[1]) for y in (-.090,-.060)]+[(lock+v(0,-.056,.001),ln)]; L=drape(P); band(L,.046,.0022,web,cup=.0008,seed=77); tongue(lock,(L[-1][0]-L[-3][0]).normalized(),L[-1][0],ln)
    # the lock where all five meet
    lathe(lock-ln*.0030,ln,[(-.010,0),(-.010,.0265),(0,.0270),(.0015,.0290),(.0085,.0290),(.0100,.0278),(.0100,.0262),(.0125,.0262),(.0140,.0248),(.0146,.0225),(.0146,.0150),(.0138,.0140),(.0138,0)],black_,72,angle=30)
    M=basis(lock+ln*.0111,ln,YB)
    for a in range(3): t=math.pi/2+a*2*math.pi/3; box(lock+ln*.0121+M.to_3x3()@v(.0165*math.cos(t),.0165*math.sin(t),0),(.0135,.0052,.0030),satin,.0012,M.to_3x3()@Matrix.Rotation(t,3,'Z'))
    lathe(lock+ln*.0105,ln,[(0,.0085),(.0020,.0085),(.0030,.0075),(.0030,0)],redl,32,angle=30); lathe(lock+ln*.0070,ln,[(0,.0263),(.0009,.0268),(.0018,.0263)],satin,72,angle=60)
def slide(at_,along,surf=black_):
    """A three-bar buckle on a belt."""
    p,n=at_; n=n.normalized(); t=(along-n*along.dot(n)).normalized(); s=n.cross(t); R=Matrix((s,t,n)).transposed(); p=p+n*.0030
    for k in (-1,1): box(p+s*k*.0270,(.0050,.036,.0030),surf,.0012,R)
    for k in (-1,0,1): box(p+t*k*.0155+n*(.0012 if k==0 else 0),(.054,.0052,.0032),surf if k else satin,.0013,R)
def tongue(lock,d,end,n):
    """The metal end of a belt, which clicks into the lock."""
    d=(lock-end); d=(d-n*d.dot(n)); l=max(.012,d.length); d=d.normalized(); s=n.cross(d); M=Matrix(((s.x,d.x,n.x,end.x),(s.y,d.y,n.y,end.y),(s.z,d.z,n.z,end.z),(0,0,0,1))); w=.0262; P0=end
    poly=[(-w,-.007),(w,-.007),(w,.0045),(.0125,.0165),(.0115,l),(-.0115,l),(-.0125,.0165),(-w,.0045)]; slab(poly,M@Matrix.Translation((0,0,.0016)),.0028,satin,.0009)
    rod(end-s*w+n*.0030-d*.004,end+s*w+n*.0030-d*.004,.0026,satin,12,.0006)

def words(side):
    """What is written, once for each side of the car, so that it can be read on both."""
    s=side; h=onSill(.831,-.325); a,b=[onSill(.831,y)[0] for y in (-.42,-.23)]; right=(b-a).normalized(); up=onSill(.80,-.325)[0]-onSill(.865,-.325)[0]; n=right.cross(up).normalized(); n=n if n.z>0 else -n; right=v(right.x*s,right.y,right.z)*s; n=v(n.x*s,n.y,n.z); up=n.cross(right); M=Matrix(((right.x,up.x,n.x,h[0].x*s),(right.y,up.y,n.y,h[0].y),(right.z,up.z,n.z,h[0].z+.0031),(0,0,0,1)))
    text('ONE PRO',M,.027,.0006,ink,space=1.5)
    f=onFloor(.37,-.492)[0]; M=Matrix(((-1,0,0,f.x*s),(0,-1,0,f.y),(0,0,1,f.z+.0092),(0,0,0,1))); text('ONE PRO',M,.020,.0011,white,space=1.3)

def build(name,q):
    """-> the parts from the workshop (mesh, surface) and the sheets of cloth and leather."""
    kit.Q=q; g=globals(); g['Q']=q; kit.parts=[]; K.raw=[]; K.edges=[]
    {'Door':door,'Arm':arm,'Body':frame_,'Seat':lambda:(seat(),dash()),'Seal':rim,'Pane':pane,'WordsL':lambda:words(1),'WordsR':lambda:words(-1)}[name]()
    return kit.parts,K.raw
