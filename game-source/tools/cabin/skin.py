"""Upholstery: padded panels that follow a surface, with rolled edges, seams and stitches, and the skins of the seats. Blender's space, in metres. Many points at once, in numpy."""
import numpy as np, math
from scipy.spatial import Delaunay, cKDTree
from mathutils import Vector
from mathutils.bvhtree import BVHTree
edges=[] # places where panels end, in space
raw=[]   # finished sheets: dict(V,N,F,S: one surface or one for each triangle,UV,W: how creased)
def put(V,F,surf,UV=None,N=None,W=0,face=None):
    """Keeps a sheet. face: (n,3) directions that its normals have to agree with."""
    V=np.asarray(V,float); F=np.asarray(F,int); ok=(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2]); F=F[ok]
    if isinstance(surf,list): surf=[np.asarray(surf[0])[ok],surf[1]]
    fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])
    if face is not None:
        f=np.broadcast_to(face,V.shape); bad=(fn*(f[F].sum(1))).sum(1)<0; F=F.copy(); F[bad]=F[bad][:,[0,2,1]]; fn[bad]*=-1
    if N is None:
        N=np.zeros_like(V)
        for k in range(3): np.add.at(N,F[:,k],fn)
        N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
    raw.append(dict(V=V,N=N,F=F,S=surf,UV=np.zeros((len(V),2)) if UV is None else np.asarray(UV,float),W=np.broadcast_to(np.asarray(W,float),len(V)).copy())); return raw[-1]
unit=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12)

class Field:
    """A surface seen along one direction, as a grid of depths. ray(a,b)->(place, normal) or None. ax: which coordinate of the place is the depth; a, b are the two others, in order."""
    def __init__(s,ray,A,B,ax,sign,step=.004,smooth=1,skip=None,jump=None,poly=0):
        s.ax=ax; s.sign=sign; s.a0,s.b0,s.st=A[0],B[0],step; na=int(math.ceil((A[1]-A[0])/step))+1; nb=int(math.ceil((B[1]-B[0])/step))+1; Z=np.full((nb,na),np.nan)
        for j in range(nb):
            for i in range(na):
                a,b=A[0]+i*step,B[0]+j*step
                if skip is not None and skip(a,b): continue
                h=ray(a,b)
                if h: Z[j,i]=h[0][ax]
        if jump is not None: Z[(Z<jump[0])|(Z>jump[1])]=np.nan
        if poly:
            # one gentle shape through everything
            aa,bb=np.meshgrid(np.linspace(-1,1,na),np.linspace(-1,1,nb)); T=np.stack([aa**i*bb**j for i in range(poly+1) for j in range(poly+1-i)],-1); ok=~np.isnan(Z); w=ok.copy()
            for _ in range(6):
                c=np.linalg.lstsq(T[w],Z[w],rcond=None)[0]; r=np.abs(T@c-Z); w=ok&(r<max(.0015,np.nanmedian(r[ok])*2.5))
            print('fit within',np.nanpercentile(r[ok],[50,80,95]).round(4)); Z=T@c
        hole=np.isnan(Z)
        if hole.any():
            from scipy.ndimage import distance_transform_edt as edt
            ix=edt(hole,return_distances=False,return_indices=True); Z=Z[tuple(ix)]
            for _ in range(600):
                P=np.pad(Z,1,mode='reflect',reflect_type='odd'); Z=np.where(hole,(P[1:-1,:-2]+P[1:-1,2:]+P[:-2,1:-1]+P[2:,1:-1])/4,Z)
        if smooth:
            from scipy.ndimage import gaussian_filter; Z=gaussian_filter(Z,smooth,mode='nearest')
        s.Z=Z; s.gb,s.ga=np.gradient(Z,step)
    def __call__(s,p):
        p=np.asarray(p,float); from scipy.ndimage import map_coordinates as mc
        c=np.stack([(p[...,1]-s.b0)/s.st,(p[...,0]-s.a0)/s.st]); z=mc(s.Z,c,order=1,mode='nearest'); ga=mc(s.ga,c,order=1,mode='nearest'); gb=mc(s.gb,c,order=1,mode='nearest')
        o=[i for i in range(3) if i!=s.ax]; P=np.empty(p.shape[:-1]+(3,)); P[...,o[0]]=p[...,0]; P[...,o[1]]=p[...,1]; P[...,s.ax]=z; N=np.empty_like(P); N[...,o[0]]=-ga; N[...,o[1]]=-gb; N[...,s.ax]=1; return P,unit(N)*s.sign

def rounded(pts,r,step=.003):
    """A closed outline with round corners, as evenly spaced points. pts: (a,b[,r])."""
    P=[np.array(p[:2],float) for p in pts]; R=[p[2] if len(p)>2 else r for p in pts]; out=[]; n=len(P)
    for i in range(n):
        a,b,c=P[i-1],P[i],P[(i+1)%n]; u=unit(a-b); w=unit(c-b); g=math.acos(np.clip(u@w,-1,1))
        if g>math.pi-.05: out.append(b); continue
        t=min(R[i]/math.tan(g/2),np.linalg.norm(a-b)*.49,np.linalg.norm(c-b)*.49); A,C=b+u*t,b+w*t
        for k in range(13): q=k/12; out.append(A*(1-q)**2+b*2*q*(1-q)+C*q*q)
    return resample(np.array(out),step,True)
def resample(P,step,closed=False):
    P=np.asarray(P,float)
    if closed: P=np.vstack([P,P[:1]])
    d=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]); n=max(2,int(round(d[-1]/step))); t=np.linspace(0,d[-1],n+1); Q=np.stack([np.interp(t,d,P[:,k]) for k in range(P.shape[1])],1); return Q[:-1] if closed else Q
def curve(pts,m=12):
    P=[np.array(p,float) for p in pts]; o=[]
    for i in range(len(P)-1):
        a,b,c,d=P[max(0,i-1)],P[i],P[i+1],P[min(len(P)-1,i+2)]
        for j in range(m): t=j/m; o.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return np.array(o+[P[-1]])
def inside(p,poly):
    a=poly; b=np.roll(poly,-1,0); x,y=p[:,0,None],p[:,1,None]; c=((a[:,1]>y)!=(b[:,1]>y)); 
    with np.errstate(divide='ignore',invalid='ignore'): X=(b[:,0]-a[:,0])*(y-a[:,1])/(b[:,1]-a[:,1])+a[:,0]
    return ((c&(x<X)).sum(1)%2)==1
def dist(p,L,closed=False):
    """How far from a line."""
    if len(p)==0: return np.zeros(0)
    L=np.vstack([L,L[:1]]) if closed else L; T=cKDTree(resample(L,.0006)); return T.query(p)[0]
def inset(poly,d):
    """An outline moved inwards."""
    p=poly
    for k in range(max(1,int(math.ceil(d/.003)))):
        t=unit(np.roll(p,-1,0)-np.roll(p,1,0)); n=np.stack([-t[:,1],t[:,0]],1); area=np.sum(p[:,0]*np.roll(p[:,1],-1)-np.roll(p[:,0],-1)*p[:,1]); p=p+n*(1 if area>0 else -1)*d/max(1,int(math.ceil(d/.003)))
    return resample(p,.003,True)
def waves(p,seed,size,k=5):
    """Soft unevenness, about -1 to 1."""
    r=np.random.default_rng(seed); o=0
    for i in range(k): a=r.uniform(0,2*np.pi); f=2*np.pi/(size*r.uniform(.7,1.5)); o=o+np.sin((p[:,0]*np.cos(a)+p[:,1]*np.sin(a))*f+r.uniform(0,6.3))
    return o/math.sqrt(k)
class Panel: pass
def panel(f,outline,surf,thick=.008,roll=.010,deep=.003,r=.018,seams=(),holes=(),quilt=0,flutes=None,step=.005,uneven=.0006,seed=1,puff=.0,W=.5,sew=.009,Q=1,two=None,lean=0):
    """A padded panel on the surface f. outline: corners in f's coordinates. seams: lines where it is sewn down: (points, 'double'|'single'|''). holes: outlines that stay open. quilt: size of the diamonds.
    flutes: (direction, spacing). two: a function that gives the surface for places (n,2). sew: how far from the edge a line of stitches runs, 0 for none."""
    step=step/max(.4,Q); o=rounded(outline,r); H=[rounded(h,.004,.002) for h in holes]; E=[(curve(s[0]) if len(s[0])>2 else np.array(s[0],float)) for s in seams]; kinds=[s[1] for s in seams]
    lo,hi=o.min(0),o.max(0)
    # seams end where the edge begins to turn down
    for i,e in enumerate(E): e=resample(e,.0015); g=inside(e,o)&(dist(e,o,True)>roll*.25); ix=np.nonzero(g)[0]; E[i]=e[ix[0]:ix[-1]+1]
    if quilt:
        c=(lo+hi)/2; k=int(np.linalg.norm(hi-lo)/quilt)+2
        for sgn in (1,-1):
            n=unit(np.array([1.0,sgn*.78])); t=np.array([-n[1],n[0]])
            for i in range(-k,k+1):
                l=np.array([c+n*i*quilt*.80-t*1.0,c+n*i*quilt*.80+t*1.0]); l=resample(l,.002); g=inside(l,o)&(dist(l,o,True)>roll*.9)
                for h in H: g&=~inside(l,h)&(dist(l,h,True)>.006)
                # the runs that are inside
                ix=np.nonzero(g)[0]
                for run in np.split(ix,np.nonzero(np.diff(ix)>1)[0]+1):
                    if len(run)>6: E.append(l[run]); kinds.append('quilt')
    S=np.vstack(E) if E else None
    height=lambda p:shape(p)
    allE=np.vstack([resample(e,.0008) for e in E]) if E else None; TS=cKDTree(allE) if E else None; TO=cKDTree(resample(np.vstack([o,o[:1]]),.0008)); TH=cKDTree(np.vstack([resample(np.vstack([h,h[:1]]),.0008) for h in H])) if H else None
    soft=cKDTree(np.vstack([resample(e,.0008) for e,k in zip(E,kinds) if k!='quilt'])) if any(k!='quilt' for k in kinds) else None
    def shape(p):
        e=TO.query(p)[0]; x=np.clip(e/roll,0,1); y=-deep+(thick+deep)*np.sqrt(np.clip(1-(1-x)**2.2,0,1)); m=np.clip(e/(roll*2.5),0,1)
        if TH is not None: q=np.clip(TH.query(p)[0]/.006,0,1); y=-deep+(y+deep)*np.sqrt(1-(1-q)**2)
        if TS is not None:
            s=TS.query(p)[0]
            if quilt: y=y-(.0016*np.exp(-(s/.0028)**2)+.0030*np.exp(-s/(quilt*.22)))*np.clip(x,0,1)+.0012*x
            else: y=y-.0017*np.exp(-(s/.0024)**2)*x
        if soft is not None: s=soft.query(p)[0]; y=y+puff*(1-np.exp(-(s/.016)))*m-(.0012*np.exp(-(s/.009)**2)*x if quilt else 0)
        if flutes is not None: c=(p@np.array(flutes[0]))/flutes[1]; y=y+(np.sqrt(np.abs(np.sin(np.pi*c))+.002)-.8)*flutes[2]*m
        # leather is never quite flat, and it gathers a little next to a seam
        y=y+waves(p,seed,.07)*uneven*m+waves(p,seed+7,.018)*uneven*.30*np.exp(-np.minimum(e,s if TS is not None and not quilt else 9)/.012)*m
        return y
    G=[o]; n=6 if Q>.7 else 4
    # rows that follow the edge, point beside point, so that its round shape has no facets
    e0=resample(o,.0035/max(.45,Q),True); t=unit(np.roll(e0,-1,0)-np.roll(e0,1,0)); m=np.stack([-t[:,1],t[:,0]],1); m*=np.sign(((e0.mean(0)-e0)*m).sum(1).mean()); rows=[e0+m*roll*(1-math.cos(math.pi/2*i/n)) for i in range(n+1)]; ko=len(e0); G=[rows[-1]]
    for h in H:
        c=h.mean(0); G.append(h); 
        for i in (.0012,.003,.006): t=unit(np.roll(h,-1,0)-np.roll(h,1,0)); m=np.stack([t[:,1],-t[:,0]],1); m*=np.sign(((h-c)*m).sum(1).mean()); G.append(h+m*i)
    for e in E:
        l=resample(e,.0045/max(.45,Q)); t=unit(np.gradient(l,axis=0)); m=np.stack([-t[:,1],t[:,0]],1)
        for q in ((0,.0014,.003,.0055) if Q>.7 else (0,.0035)):
            for s in ((1,-1) if q else (1,)): G.append(l+m*q*s)
    fine=np.vstack(G); core=rows[-1]; ok=np.r_[np.ones(ko,bool),inside(fine[ko:],core)&(dist(fine[ko:],core,True)>.0009)]; fine=fine[ok]; xs=np.arange(lo[0],hi[0],step); ys=np.arange(lo[1],hi[1],step*.866); X,Y=np.meshgrid(xs,ys); X=X+(np.arange(len(ys))%2)[:,None]*step/2; g=np.stack([X.ravel(),Y.ravel()],1); g=g[inside(g,core)]; g=g[cKDTree(fine).query(g)[0]>step*.55]; p=np.vstack([fine,g])
    # what lies too close together goes
    q_=np.unique(np.round(p[ko:]/.0007).astype(int),axis=0,return_index=True)[1]; p=np.vstack([p[:ko],p[ko:][np.sort(q_)]]); ok=np.ones(len(p),bool)
    for h in H: ok&=~(inside(p,h)&(dist(p,h,True)>.0004))
    ok[:ko]=True; p=p[ok]; T=Delaunay(p).simplices; c=p[T].mean(1); ok=inside(c,core)
    for h in H: ok&=~inside(c,h)
    a=p[T]; u_=a[:,1]-a[:,0]; w_=a[:,2]-a[:,0]; ar=np.abs(u_[:,0]*w_[:,1]-u_[:,1]*w_[:,0]); T=T[ok&(ar>1e-9)]
    base=len(p); p=np.vstack([p]+rows[:-1]); ix=[base+np.arange(ko)+ko*i for i in range(n)]+[np.arange(ko)]; nx=lambda a:np.roll(a,-1)
    for a_,b_ in zip(ix,ix[1:]): T=np.vstack([T,np.stack([a_,nx(a_),nx(b_)],1),np.stack([a_,nx(b_),b_],1)])
    def at(q,over=0):
        P,N=f(q); return P+N*(shape(q)[:,None]+over),N
    V,N=at(p); s=surf
    if two is not None: s=[two(p[T].mean(1)),surf]
    P=Panel(); P.at=at; P.o=o; P.f=f
    put(V,T,s,p,face=N,W=W)
    # the dark gap round it
    b=inset(o,-.0002) if False else o; t=unit(np.roll(b,-1,0)-np.roll(b,1,0)); m=np.stack([t[:,1],-t[:,0]],1); m*=np.sign(((b-b.mean(0))*m).sum(1).mean()); P.out=m
    edges.append(at(resample(o,.004,True))[0])
    B=BVHTree.FromPolygons(V.tolist(),T.tolist())
    def lying(q,over=0):
        X,M=at(q)
        for i,(x,m_) in enumerate(zip(X,M)):
            h=B.ray_cast(Vector(x+m_*.004),Vector(-m_),.009)
            if h[0] is not None: X[i]=h[0]
        return X+M*over,M
    P.lying=lying; sl=lambda line,k:stitches(lying,line,k,Q)
    def clear(e):
        g=np.nonzero(dist(e,o,True)>(sew+.0035 if sew else roll*.6))[0]; return e[g[0]:g[-1]+1] if len(g)>4 else e[:0]
    if sew: sl(np.vstack([(z:=inset(o,sew)),z[:1]]),surf)
    for e,k in zip(E,kinds):
        if k=='quilt': sl(e,surf)
        elif k=='single': sl(clear(e),surf)
        elif k=='double':
            e=clear(e)
            if len(e)<4: continue
            t=unit(np.gradient(e,axis=0)); m=np.stack([-t[:,1],t[:,0]],1)
            for z in (.0042,-.0042): sl(resample(e+m*z,.003),surf)
    return P
STITCH=15
def stitches(at,line,surf,Q=1,w=.0021,over=.00030):
    """A strip that lies on the surface; the threads on it are drawn by the shader."""
    if len(line)<3: return
    step=.003 if Q>.7 else .008; l=resample(line,step); 
    if len(l)<2: return
    t=unit(np.gradient(l,axis=0)); m=np.stack([-t[:,1],t[:,0]],1); a,n=at(l-m*w,over); b,_=at(l,over+.00012); c,_=at(l+m*w,over); strip(np.stack([a,b,c],1),n,surf,w)
def strip(R,n,surf,w):
    k=len(R); d=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(R[:,1],axis=0),axis=1))]); V=R.reshape(-1,3); UV=np.stack([np.repeat(d,3),np.tile([-w,0,w],k)],1); F=[]
    for i in range(k-1):
        for j in (0,1): q=i*3+j; F+=[(q,q+1,q+4),(q,q+4,q+3)]
    import copy; s=copy.copy(surf); s.kind=STITCH+(0 if surf.kind==10 else .0); s.over=surf.kind; put(V,F,s,UV,N=np.repeat(n,3,0),face=np.repeat(n,3,0))
def gap(P,surf,w=.0032,lift=.0010,Q=1,real=None):
    """The dark joint between a panel and what it is set into. real: the true surface there, as a ray."""
    o=P.o; m=P.out; q=(o-m*.0015,o+m*w); R=[]
    for l in q:
        a,n=P.f(l); a=a+n*lift
        if real:
            for i,(x,y) in enumerate(l):
                h=real(x,y)
                if h: k=(np.array(h[0])-a[i])@n[i]; a[i]+=n[i]*(k+lift if -.004<k<.006 else 0)
        R.append((a,n))
    (a,n),(b,_)=R; k=len(o); V=np.vstack([a,b]); F=[]
    for i in range(k): j=(i+1)%k; F+=[(i,j,k+j),(i,k+j,k+i)]
    put(V,F,surf,None,face=np.vstack([n,n]))
def split(V,N,F,L,cut=(),fine=None):
    """Splits long edges until none is longer than L, and along the places where a function of `cut` is nought."""
    V=np.asarray(V,float);N=np.asarray(N,float);F=np.asarray(F,int); tag=np.arange(len(F)); E3=((0,1),(1,2),(2,0))
    def go(V,N,F,tag,mark,where):
        # mark: for each edge (of unique edges) whether it is cut; where: at what share
        e=np.sort(np.stack([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]],1).reshape(-1,2),1); u,inv=np.unique(e,axis=0,return_inverse=True); inv=inv.reshape(-1,3); on,t=mark(V,u); 
        if not on.any(): return V,N,F,tag,False
        ids=np.full(len(u),-1); ids[on]=len(V)+np.arange(on.sum()); a,b=u[on,0],u[on,1]; q=t[on][:,None]; V=np.vstack([V,V[a]*(1-q)+V[b]*q]); N=np.vstack([N,unit(N[a]*(1-q)+N[b]*q)]); M=ids[inv]; c=(M>=0).sum(1); out=[F[c==0]];tg=[tag[c==0]]
        for r in range(3):   # turned so that the first edge is the odd one
            f=np.roll(F,-r,1); m=np.roll(M,-r,1)
            s=(c==1)&(m[:,0]>=0); a,b,d=f[s].T; x=m[s,0]; out+=[np.stack([a,x,d],1),np.stack([x,b,d],1)]; tg+=[tag[s]]*2
            s=(c==2)&(m[:,0]<0); a,b,d=f[s].T; x,y=m[s,1],m[s,2]; out+=[np.stack([x,d,y],1),np.stack([a,b,x],1),np.stack([a,x,y],1)]; tg+=[tag[s]]*3
        s=c==3; a,b,d=F[s].T; x,y,z=M[s].T; out+=[np.stack(k,1) for k in ((a,x,z),(x,b,y),(z,y,d),(x,y,z))]; tg+=[tag[s]]*4
        return V,N,np.vstack(out),np.concatenate(tg),True
    more=True
    size=(lambda m:L) if fine is None else (lambda m,T=cKDTree(np.vstack(fine)):np.clip(T.query(m)[0]*.7,L*.42,L))
    while more:
        V,N,F,tag,more=go(V,N,F,tag,lambda V,u:(np.linalg.norm(V[u[:,0]]-V[u[:,1]],axis=1)>size((V[u[:,0]]+V[u[:,1]])/2),np.full(len(u),.5)),None)
    for g in cut:
        def mk(V,u):
            a,b=g(V[u[:,0]]),g(V[u[:,1]]); t=a/(a-b+1e-15); return (a*b<0)&(t>.02)&(t<.98),np.clip(t,0,1)
        V,N,F,tag,_=go(V,N,F,tag,mk,None)
    return V,N,F,tag
