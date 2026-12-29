"""The trim of the cabin and the doors, built for the left side. Blender's space: x outwards, y backwards, z up, in metres, on the closed car."""
import sys, os, pickle, math; sys.path.insert(0,os.path.join(os.path.dirname(__file__),'..','engine'))
from kit import *; import kit, numpy as np
from mathutils.bvhtree import BVHTree
from collections import Counter, defaultdict
ALC,LEA,CPT,WEB,HOLE,SUEDE=9,10,11,12,13,14
alc=S(hexc('3b3c40'),0,.93,ALC); alc2=S(hexc('3a3b3f'),0,.93,ALC); lea=S(hexc('303134'),0,.48,LEA); pipe=S(hexc('8d9095'),0,.5,LEA); thread=S(hexc('d9dce0'),0,.55); carpet=S(hexc('3a3b3e'),0,.97,CPT); web=S(hexc('5a5c61'),0,.62,WEB); webe=S(hexc('9a9da2'),0,.6,WEB)
grid=S(hexc('8e9195'),.35,.42,HOLE); plate=S(hexc('c6c8cc'),1,.3,BRUSH); darkp=S(hexc('34363a'),1,.45,CAST); seal=S(hexc('1d1e20'),0,.62,RUBBER); ink=S(hexc('141517'),0,.4); redl=S(hexc('b01a1a'),0,.2)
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
def pad(f,quad,thick,surf,bev=.008,round=.22,step=.005,quilt=0,line=0,sink=.0015,lift=0):
    """A padded panel lying on a surface. quad: four corners in the coordinates of f. Gives back the place on it for u, v from -1 to 1."""
    A,B,C,D=[Vector((*c,0)) for c in quad]
    def ab(u,v):
        x=u*math.sqrt(1-round*v*v/2); y=v*math.sqrt(1-round*u*u/2); s,t=(x+1)/2,(y+1)/2; p=(A*(1-s)+B*s)*(1-t)+(D*(1-s)+C*s)*t; return p.x,p.y
    W=((B-A).length+(C-D).length)/4; H=((D-A).length+(C-B).length)/4
    def at(u,v,over=0):
        a,b=ab(u,v); h=smoothn(f,a,b)
        if h is None: return None
        d=min((1-abs(u))*W,(1-abs(v))*H); z=min(d/bev,1); y=thick*math.sqrt(max(0,1-(1-z)**2))-sink*(1-z)
        if quilt:
            k=quilt; s=min(abs(((a+b)/k)%1-.5),abs(((a-b)/k)%1-.5))*k*.7071; y+=.0024*(1-math.exp(-(s/.0045)**2))*z-.0012
        if line:
            s=abs((b/line)%1-.5)*line; y-=.0022*math.exp(-(s/.0025)**2)*z
        return h[0]+h[1]*(y+lift+over),h[1]
    st=step/max(.62 if quilt else .35,Q); nu=max(4,int(2*W/st)); nv=max(4,int(2*H/st)); bm=bmesh.new(); g=[]
    # closer rows near the edge, for its round shape
    ease=lambda i,n,L:(lambda t:math.copysign(1-(1-abs(t))**1.35,t))(2*i/n-1)
    for j in range(nv+1):
        r=[]
        for i in range(nu+1):
            h=at(ease(i,nu,W),ease(j,nv,H)); r.append(bm.verts.new(h[0]) if h else None)
        g.append(r)
    nrm=None
    for j in range(nv):
        for i in range(nu):
            q=(g[j][i],g[j][i+1],g[j+1][i+1],g[j+1][i])
            if None not in q: bm.faces.new(q)
    keep(bm,surf,at(0,0)[1])
    return at
def keep(bm,surf,n,angle=60):
    """Like add, for an open sheet that has to face n."""
    bm.normal_update(); s=sum((f.normal*f.calc_area() for f in bm.faces),Vector())
    if s.dot(n)<0: bmesh.ops.reverse_faces(bm,faces=bm.faces)
    bmesh.ops.triangulate(bm,faces=bm.faces); me=bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free(); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(angle)); kit.parts.append((me,surf))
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
def stitch(P,pitch=.0058,length=.0040,r=.00062,surf=thread,lift=.0002):
    """A seam sewn with thick thread."""
    P=[p for p in P if p]; bm=bmesh.new(); k=5 if Q>.7 else 3
    # the car for phones has fewer points, so its surfaces lie up to a millimetre higher
    if Q<.7: lift+=.0011; r*=1.15
    for p,n,t in evenly(P,pitch):
        s=n.cross(t).normalized(); t=(t+s*.16).normalized(); s=n.cross(t); R=[]
        for a,w,h in ((-.5,.35,-.3),(-.28,1,.75),(.28,1,.75),(.5,.35,-.3)) if Q>.7 else ((-.5,.8,.3),(.5,.8,.3)):
            R.append([bm.verts.new(p+t*(a*length)+n*(lift+r*h)+(s*math.cos(2*math.pi*i/k)+n*math.sin(2*math.pi*i/k))*r*w) for i in range(k)])
        for A,B in zip(R,R[1:]):
            for i in range(k): bm.faces.new((A[i],A[(i+1)%k],B[(i+1)%k],B[i]))
    add(bm,surf,80)
def around(at,inset,W,n=60,over=0):
    """A closed line on a pad, inset (0..1) from its edge."""
    e=1-inset; P=[]
    for i in range(n+1):
        t=i/n*4; s=int(t)%4; f=(t-int(t))*2-1; u,v=((f,-1),(1,f),(-f,1),(-1,-f))[s]; P.append(at(u*(1-inset*W[0]),v*(1-inset*W[1]),over))
    return P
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
def lay(b,pts,back,d,lift=0,m=6):
    """A smooth line through pts, dropped onto a surface along d from a little way back."""
    d=Vector(d); return [(h[0]+h[1]*lift,h[1]) if (h:=ray(b,p-d*back,d)) else None for p in spline(pts,m)]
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

def door():
    # a quilted Alcantara insert, a leather pad below it, and a grille for the speaker
    up=pad(onDoor,((-.085,.500),(.325,.532),(.360,.616),(-.085,.616)),.007,alc,.010,.14,.0042,quilt=.030)
    W=(.21,.06); cord(around(up,0,(1,1),96),.0026,pipe,True,8,.0012); stitch(around(up,1,(.009/.21,.009/.062),160))
    lo=pad(onDoor,((-.115,.318),(.070,.318),(.150,.420),(-.115,.448)),.007,lea,.011,.16,.005,line=.032)
    cord(around(lo,0,(1,1),96),.0024,pipe,True,8,.0012); stitch(around(lo,1,(.009/.12,.009/.062),160))
    c,n=smoothn(onDoor,-.205,.385); M=basis(c,n)
    lathe(c-n*.004,n,[(0,.058),(.009,.058),(.0115,.0555),(.0115,.0505),(.008,.049),(0,.049)],plate,48,angle=30); slab([(.0495*math.cos(t*math.pi/24),.0495*math.sin(t*math.pi/24)) for t in range(48)],basis(c-n*.002,n),.0085,grid,.001)
    for a in range(4): t=math.pi/4+a*math.pi/2; torx(M@v(.0535*math.cos(t),.0535*math.sin(t),.0078),n,.0021)
    # the strap to pull it shut
    a=onDoor(-.02,.476); b=onDoor(.155,.488); a=(a[0],v(-1,0,0)); b=(b[0],v(-1,0,0)); P=[]
    for i in range(n_(26)+1): t=i/n_(26); P.append((a[0].lerp(b[0],t)+v(-1,0,0)*(.005+.030*math.sin(math.pi*t)**.75),v(-1,0,0)))
    ribbon(P,.024,.0042,lea); 
    for s in (-1,1): stitch([(p+E3*s*.0088+v(-.0042,0,0),q) for p,q in P])
    for p,q in (P[0],P[-1]): lathe(p-q*.004,q,[(0,.014),(.010,.014),(.0118,.0122),(.0118,.007),(.008,.0062),(.008,0)],plate,28,angle=30)
    # double seam along the leather rail under the window
    for z in (.662,.670): stitch([onDoor(-.265+.66*i/90,z+.012*(i/90)) for i in range(91)])
    # screws round the carbon panel
    for y,z in ((-.335,.31),(-.335,.44),(-.335,.56),(-.02,.292),(.075,.300),(.215,.425),(.305,.505),(.395,.625),(-.11,.645)):
        h=smoothn(onDoor,y,z)
        if h: torx(h[0],h[1],.0042)
    # the seal along the edge
    e=[(-.362,.60),(-.362,.45),(-.360,.30),(-.33,.272),(-.15,.272),(.05,.272),(.105,.295),(.19,.375),(.27,.445),(.345,.515),(.415,.605),(.435,.645)]
    L=[h for p in spline([Vector((*q,0)) for q in e],8) if (h:=onDoor(p.x,p.y))]
    x=[h[0].x for h in L]; L=[h for i,h in enumerate(L) if abs(h[0].x-sorted(x[max(0,i-4):i+5])[len(x[max(0,i-4):i+5])//2])<.012]
    for _ in range(4): L=[L[0]]+[((L[i-1][0]+L[i][0]*2+L[i+1][0])/4,(L[i-1][1]+L[i][1]*2+L[i+1][1]).normalized()) for i in range(1,len(L)-1)]+[L[-1]]
    cord(L,.0062,seal,seg=12,lift=.003)
    # the lock at the back edge
    o=v(.735,.418,.585); R=Matrix.Rotation(math.radians(-32),3,'X')
    box(o,(.034,.012,.075),plate,.003,R); box(o+v(0,.0075,0),(.012,.006,.038),darkp,.002,R); rod(o+v(-.010,.006,-.028),o+v(-.010,.012,-.026),.005,bolt,14); rod(o+v(.010,.006,.028),o+v(.010,.012,.026),.005,bolt,14)
    # where the arm holds the door: a flange, a bevel gear, and its bracket
    J=v(.80,-.523,.378)
    lathe(J+v(.020,0,0),XO,[(0,0),(0,.034),(.012,.034),(.012,.058),(.020,.058),(.022,.056),(.022,0)],plate,48,angle=30)
    for a in range(8): t=a*math.pi/4; cap(J+v(.012+.020,.048*math.cos(t),.048*math.sin(t)),v(-1,0,0),.0045,boltb,washer=False)
    teeth(J+v(.006,0,0),XO,.040,.032,.012,28,steel)
    box(J+v(.050,.045,.0),(.018,.20,.072),darkp,.006); box(J+v(.050,.10,.0),(.024,.05,.10),darkp,.006)
    for y in (.09,.13): cap(J+v(.041,y,.02),v(-1,0,0),.0048,bolt); cap(J+v(.041,y,-.02),v(-1,0,0),.0048,bolt)
    # a small lamp that shows the open door to others
    p,q=smoothn(onDoor,-.265,.300); M=basis(p,q,YB); slab(rrect(.034,.011,.0045),M,.006,redl,.0015); slab(rrect(.039,.015,.006),M,.0035,plate,.001)
    # a welt where the panel ends
    cord([smoothn(onDoor,y/100,.6315) for y in range(-27,43,2)],.0062,lea,seg=10,lift=.001)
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

def frame_():
    """What stays on the body: sill, walls, floor, frame."""
    # a leather pad on the inner half of the sill and a plate on the outer one
    s=pad(onSill,((.662,-.415),(.662,.055),(.762,.030),(.762,-.475)),.010,lea,.012,.10,.006)
    cord(around(s,0,(1,1),96),.0026,pipe,True,8,.0012); stitch(around(s,1,(.010/.235,.010/.05),200)); stitch(around(s,1,(.0145/.235,.0145/.05),200))
    p=pad(onSill,((.786,-.500),(.786,-.095),(.868,-.150),(.886,-.555)),.0030,plate,.0025,.05,.008)
    for u,w in ((-.95,-.80),(.95,-.80),(.95,.80),(-.95,.80)): h=p(u,w); torx(h[0],h[1],.0050)
    cord(around(p,0,(1,1),80),.0016,ink,True,6,.0004)
    # seams in the Alcantara of the front wall and a frame round the opening for the arm
    H=[l for l in loops('Cockpit',1) if 20<len(l)<30 and l[0].x>0][0]; c=sum(H,Vector())/len(H); H=sorted(H,key=lambda q:math.atan2(q.z-c.z,q.x-c.x)); H=[onFront(c.x+(q.x-c.x)*1.10,c.z+(q.z-c.z)*1.08)[0] for q in H]; c=sum(H,Vector())/len(H); M=np.linalg.svd(np.array([tuple(q-c) for q in H]))[2][2]; nn=v(*M); nn=nn if nn.y>0 else -nn
    # it is closed with a grille in a milled frame
    M=basis(c,nn,E3); flat=lambda k:[((I:=M.inverted()@(c+(q-c)*k)).x,I.y) for q in H]; slab(flat(1.0),M@Matrix.Translation((0,0,-.003)),.004,grid,0)
    big=[(c+(q-c)*1.0+nn*.0005,nn) for q in H]; ribbon(big,.0125,.0040,plate,True); cord([(c+(q-c)*.90+nn*.0018,nn) for q in H],.0024,ink,True,8)
    for sx,sz in ((-1,-1),(1,-1),(1,1),(-1,1)):
        q=max(big,key=lambda b:(b[0].x-c.x)*sx+(b[0].z-c.z)*sz)[0]; torx(q+nn*.0036,nn,.0030)
    seam=lambda pts,f,m=10:stitch([f(q.x,q.y) for q in spline([Vector((*k,0)) for k in pts],m)])
    for o in (0,.0085): seam([(.905-o,.27),(.905-o,.35),(.905-o,.45),(.905-o,.55),(.90-o,.63)],onFront,14)
    for o in (0,.0085): seam([(.70,.285+o),(.76,.275+o),(.83,.268+o),(.90,.264+o)],onFront,14)
    seam([(.715,.50),(.76,.515),(.82,.52),(.88,.515)],onFront,14)
    # the slope behind the seat's side: quilted, with a rim
    r=pad(onRear,((.668,.330),(.835,.360),(.872,.610),(.672,.610)),.009,alc,.012,.12,.0045,quilt=.034)
    cord(around(r,0,(1,1),90),.0026,pipe,True,8,.0012); stitch(around(r,1,(.010/.09,.010/.14),170))
    # the bolt that the door's lock closes on
    h=onRear(.800,.655)
    if h:
        q,m=h; M=basis(q,m,E3); slab(rrect(.028,.019,.006),M,.004,plate,.001); a,b=M@v(-.013,.0,.004),M@v(.013,0,.004); tube(bend([a,a+m*.026,b+m*.026,b],.010),.0042,polish,14)
        for t in (-.021,.021): torx(M@v(t,.0,.0035),m,.0034)
    # the mat, its heel plate
    m=pad(onFloor,((.165,-.800),(.575,-.770),(.575,-.440),(.165,-.440)),.0075,carpet,.006,.10,.011)
    cord(around(m,0,(1,1),110),.0042,lea,True,8,.0022); stitch(around(m,1,(.011/.205,.011/.17),260))
    k=pad(lambda a,b:(lambda h:h and (h[0]+E3*.0070,h[1]))(onFloor(a,b)),((.265,-.700),(.480,-.700),(.480,-.560),(.265,-.560)),.0024,grid,.0025,.10,.012); cord(around(k,0,(1,1),70),.0020,plate,True,8,.0006)
    for u,w in ((-.9,-.85),(.9,-.85),(.9,.85),(-.9,.85)): h=k(u,w); torx(h[0],h[1],.0040)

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

def dash():
    b=tree(V,F,T,lambda q:q==('Cockpit',8) or q==('Cockpit',7)); full=BODY
    top=lambda a,c:ray(b,(a,c,.80),(0,0,-1)); face=lambda a,c:ray(b,(a,-.2,c),(0,-1,0))
    for o in (0,.0085):
        stitch([top(.165+.45*i/90,-.690-o) for i in range(91)]); stitch([face(.165+.45*i/90,.600+o) for i in range(91)])
    P=[top(.160+.46*i/60,-.640) for i in range(61)]; cord(P,.0020,pipe,False,8,.0006)

def seat():
    # piping along the edges of the cushions
    for q in (2,5,8,10):
        for l in loops('Seats',q)[:1]:
            if len(l)<14: continue
            path=[p for i,p in enumerate(l) if i==0 or (p-l[i-1]).length>.002]; cl=(path[0]-path[-1]).length<.05
            # only where somebody can see it
            good=[]; 
            for p in path+([path[0]] if cl else []):
                h=SEAT.find_nearest(p); n=h[1]; n=n if n.dot(v(.3,-.6,.8))>0 else -n; good.append((p,n))
            if len(good)>6: tube([p+n*.0008 for p,n in evenly_(good,.012)],.0030,pipe,8)
    C=.38; back=lambda a,b:ray(SEAT,(a,-.3,b),(0,1,0)); down=lambda a,b:ray(SEAT,(a,b,.62),(0,0,-1)) if b<.12 else None
    for s in (-1,1):
        for o in (.108,.116): stitch([back(C+s*o,.36+.26*i/60) for i in range(61)]); stitch([down(C+s*o,-.33+.42*i/70) for i in range(71)])
        # bolsters
        stitch([back(C+s*.185,.42+.20*i/50) for i in range(51)])
    # the belts: two over the shoulders through the slot, two over the lap, one between the legs, and the lock
    lock=v(C,.045,.318); lk=down(C,.045); lock=lk[0]+E3*.026
    for s in (-1,1):
        P=[]
        for a,z in ((.018,.835),(.026,.79),(.042,.74),(.060,.69),(.070,.64),(.074,.58),(.072,.52),(.064,.46),(.050,.40),(.034,.35)):
            h=back(C+s*a,z)
            if h: P.append((h[0]+h[1]*.006,h[1]))
        P.append((lock+v(s*.020,.012,.004),v(0,-.5,.8).normalized())); belt(P,.046)
        # its length can be set with a buckle
        i=int(len(P)*.55); q,m=P[i]; t=(P[i+1][0]-P[i-1][0]).normalized(); R=Matrix((m.cross(t),t,m)).transposed(); box(q+m*.004,(.056,.030,.004),plate,.0015,R); box(q+m*.007,(.044,.007,.004),darkp,.001,R); 
        L=[(v(C+s*.204,.082,.245),v(s*1,0,.15).normalized()),(v(C+s*.198,.080,.272),v(s*.9,0,.4).normalized())]
        for a,y in ((.178,.078),(.150,.074),(.115,.068),(.070,.058)):
            h=down(C+s*a,y); 
            if h: L.append((h[0]+h[1]*.006,h[1]))
        L.append((lock+v(s*.026,0,0),v(0,0,1))); belt(L,.046)
    P=[(h[0]+h[1]*.005,h[1]) for y in (-.13,-.09,-.05,-.01) if (h:=down(C,y))]+[(lock+v(0,-.022,0),E3)]; P=[(P[0][0]-E3*.012+v(0,-.004,0),P[0][1])]+P; belt(P,.046); box(P[1][0]+v(0,-.002,-.002),(.062,.016,.008),darkp,.003)
    nn=v(0,-.25,1).normalized(); lathe(lock-nn*.008,nn,[(0,0),(0,.031),(.004,.034),(.012,.034),(.015,.031),(.015,.024),(.017,.023),(.021,.021),(.021,0)],darkp,44,angle=30); M=basis(lock+nn*.013,nn,YB); 
    for a in range(3): t=math.pi/2+a*2*math.pi/3; box(lock+nn*.0145+M.to_3x3()@v(.011*math.cos(t),.011*math.sin(t),0),(.022,.0060,.004),plate,.0015,M.to_3x3()@Matrix.Rotation(t,3,'Z'))
    torx(lock+nn*.013,nn,.005,redl)
def evenly_(P,d):
    o=evenly(P,d); return [(p,n) for p,n,_ in o]+[(P[-1][0],P[-1][1])]
def belt(P,w):
    a=spline([p for p,_ in P],5); b=spline([n for _,n in P],5); L=[(p,q.normalized()) for p,q in zip(a,b)]; ribbon(L,w,.0016,web)
    for s in (-1,1):
        E=[]
        for i,(p,q) in enumerate(L): t=(L[min(len(L)-1,i+1)][0]-L[max(0,i-1)][0]).normalized(); E.append((p+q.cross(t).normalized()*s*w*.40,q))
        ribbon([(p+q*.0004,q) for p,q in E],.0030,.0018,webe)

def words(side):
    """What is written, once for each side of the car, so that it can be read on both."""
    s=side; h=onSill(.834,-.325); a,b=[onSill(.834,y)[0] for y in (-.42,-.23)]; right=(b-a).normalized(); up=onSill(.80,-.325)[0]-onSill(.865,-.325)[0]; n=right.cross(up).normalized(); n=n if n.z>0 else -n; right=v(right.x*s,right.y,right.z)*s; n=v(n.x*s,n.y,n.z); up=n.cross(right); M=Matrix(((right.x,up.x,n.x,h[0].x*s),(right.y,up.y,n.y,h[0].y),(right.z,up.z,n.z,h[0].z+.0040),(0,0,0,1)))
    text('ONE PRO',M,.034,.0009,ink,space=1.35)
    f=onFloor(.37,-.492)[0]; M=Matrix(((-1,0,0,f.x*s),(0,-1,0,f.y),(0,0,1,f.z+.0078),(0,0,0,1))); text('ONE PRO',M,.024,.0011,thread,space=1.25)

def build(name,q):
    kit.Q=q; g=globals(); g['Q']=q; kit.parts=[]
    {'Door':door,'Arm':arm,'Body':lambda:(frame_(),dash(),seat()),'Seal':rim,'WordsL':lambda:words(1),'WordsR':lambda:words(-1)}[name]()
    return kit.parts
