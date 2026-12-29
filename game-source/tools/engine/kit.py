"""Small builders. Everything is in Blender's space: x to the right, y backwards, z up, in metres."""
import bpy, bmesh, math, numpy as np
from mathutils import Vector, Matrix, Quaternion
Q=1.0
parts=[]   # (bmesh->mesh name, surf)
SMOOTH=0;CAST=1;CARBON=2;PAINT=3;BRAID=4;BRUSH=5;FOIL=6;RUBBER=7;TINT=8
class S:
    def __init__(s,rgb,metal,rough,kind=0): s.rgb=rgb;s.metal=metal;s.rough=rough;s.kind=kind
def hexc(h): h=h.lstrip('#'); return tuple(int(h[i:i+2],16)/255 for i in (0,2,4))   # sRGB, turned linear in the shader
cast=S(hexc('9b9d9f'),1,.52,CAST); castd=S(hexc('6f7174'),1,.56,CAST); alu=S(hexc('d3d5d8'),1,.24,BRUSH); polish=S(hexc('e2e3e6'),1,.13); steel=S(hexc('b4b6ba'),1,.3); dark=S(hexc('3a3b3f'),1,.42)
black=S(hexc('1a1b1d'),0,.55); gloss=S(hexc('08090a'),0,.22); rubber=S(hexc('17181a'),0,.72,RUBBER); hose=S(hexc('101113'),0,.5,RUBBER); carbon=S(hexc('2b2d31'),0,.3,CARBON); paint=S(hexc('808080'),.2,.5,PAINT)
braid=S(hexc('a9abae'),1,.4,BRAID); braidk=S(hexc('26272a'),0,.55,BRAID); gold=S(hexc('f0d08a'),1,.24,FOIL); golda=S(hexc('dcb458'),1,.3); inco=S(hexc('b09a84'),1,.33,TINT); titan=S(hexc('b7b0a8'),1,.3,TINT); iron=S(hexc('6b5a4e'),1,.6,CAST)
red=S(hexc('a3121a'),1,.32); blue=S(hexc('1f4fa8'),1,.32); bolt=S(hexc('8f9296'),1,.3); boltb=S(hexc('1b1c1e'),1,.4); tag=S(hexc('c9ccd0'),1,.35,BRUSH); wire=S(hexc('0c0c0d'),0,.6); orange=S(hexc('c4621a'),0,.45); fin=S(hexc('a7a9ac'),1,.4); brass=S(hexc('b98d3e'),1,.32); fluid=S(hexc('b9b49c'),0,.35)
n=lambda k,lo=6: max(lo,int(round(k*Q)))
def v(*a): return Vector(a)
def add(bm,surf,angle=38,mirror=False):
    """Keeps a finished part. mirror: also the same on the other side of the car."""
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    for m in ([1,0] if mirror else [0]):
        b=bm.copy() if m else bm
        if m:
            for x in b.verts: x.co.x=-x.co.x
            bmesh.ops.reverse_faces(b,faces=b.faces)
        bmesh.ops.triangulate(b,faces=b.faces)
        me=bpy.data.meshes.new('p'); b.to_mesh(me); b.free()
        me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(angle))
        parts.append((me,surf))
def frame(d):
    d=d.normalized(); a=Vector((0,0,1)) if abs(d.z)<.9 else Vector((1,0,0)); x=a.cross(d).normalized(); return x,d.cross(x),d
def basis(p,d,up=None):
    d=d.normalized()
    if up is None: x,y,_=frame(d)
    else: y=(up-d*up.dot(d)).normalized(); x=y.cross(d)
    return Matrix(((x.x,y.x,d.x,p.x),(x.y,y.y,d.y,p.y),(x.z,y.z,d.z,p.z),(0,0,0,1)))
def box(c,size,surf,bev=.003,rot=None,mirror=False,seg=2,cuts=0):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
    bmesh.ops.scale(bm,vec=size,verts=bm.verts)
    if cuts: bmesh.ops.subdivide_edges(bm,edges=bm.edges[:],cuts=cuts,use_grid_fill=True)
    if bev:
        es=[e for e in bm.edges if e.calc_face_angle(0)>.5]
        bmesh.ops.bevel(bm,geom=es,offset=min(bev,min(size)*.49),segments=seg if Q>.7 else 1,profile=.5,affect='EDGES')
    if rot is not None: bmesh.ops.transform(bm,matrix=rot.to_4x4(),verts=bm.verts)
    bmesh.ops.translate(bm,vec=c,verts=bm.verts); add(bm,surf,mirror=mirror)
def lathe(p,d,prof,surf,seg=32,mirror=False,angle=38,wob=None,close=False):
    """prof: (distance along d, radius). Turned on a lathe round the axis d from p."""
    k=n(seg,8); M=basis(p,d); bm=bmesh.new(); rings=[]
    for a,r in prof:
        if r<1e-6: rings.append([bm.verts.new(M@Vector((0,0,a)))]); continue
        rings.append([bm.verts.new(M@Vector((math.cos(t)*(r+(wob(t,a) if wob else 0)),math.sin(t)*(r+(wob(t,a) if wob else 0)),a))) for t in [2*math.pi*i/k for i in range(k)]])
    for A,B in zip(rings,rings[1:]+([rings[0]] if close else [])):
        for i in range(k):
            j=(i+1)%k
            if len(A)==1 and len(B)==1: continue
            if len(A)==1: bm.faces.new((A[0],B[j],B[i]))
            elif len(B)==1: bm.faces.new((A[i],A[j],B[0]))
            else: bm.faces.new((A[i],A[j],B[j],B[i]))
    add(bm,surf,angle,mirror)
def rod(a,b,r,surf,seg=16,bev=.0015,mirror=False):
    l=(b-a).length; e=min(bev,r*.45,l*.45)
    lathe(a,b-a,[(0,0),(0,r-e),(e*.3,r-e*.3),(e,r),(l-e,r),(l-e*.3,r-e*.3),(l,r-e),(l,0)],surf,seg,mirror)
def bend(pts,r,step=None):
    """A pipe's middle line: straight runs with round bends of radius r (or one for each corner)."""
    pts=[Vector(p) for p in pts]; out=[pts[0]]; k=n(17,6)
    for i in range(1,len(pts)-1):
        a,b,c=pts[i-1],pts[i],pts[i+1]; u=(a-b).normalized(); w=(c-b).normalized(); ang=u.angle(w); R=r[i-1] if isinstance(r,(list,tuple)) else r
        if abs(ang-math.pi)<.02: out.append(b); continue
        t=min(R/math.tan(ang/2),(a-b).length*.48,(c-b).length*.48); R=t*math.tan(ang/2)
        bis=(u+w).normalized(); O=b+bis*(R/math.sin(ang/2)); A=b+u*t-O; B=b+w*t-O; tot=A.angle(B); m=max(8 if Q>.7 else 4,int(k*tot/1.2))
        ax=A.cross(B).normalized()
        for j in range(m+1): out.append(O+Quaternion(ax,tot*j/m)@A)
    out.append(pts[-1]); return out
def spline(pts,m=8,closed=False):
    P=[Vector(p) for p in pts]; out=[]; N=len(P); m=n(m,3)
    for i in range(N if closed else N-1):
        g=lambda j:P[j%N] if closed else P[max(0,min(N-1,j))]
        a,b,c,d=g(i-1),g(i),g(i+1),g(i+2)
        for j in range(m):
            t=j/m; out.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    if not closed: out.append(P[-1])
    return out
def tube(path,r,surf,seg=16,mirror=False,caps=True,closed=False,shape=None,angle=50,hollow=0):
    """r: a number, or a function of 0..1 along the path. shape: (angle)->factor of the radius."""
    k=n(seg,5); N=len(path); T=[((path[(i+1)%N] if closed else path[min(N-1,i+1)])-(path[i-1] if closed or i else path[0])).normalized() for i in range(N)]
    x,y,_=frame(T[0]); bm=bmesh.new(); rings=[]; L=[0]
    for i in range(1,N): L.append(L[-1]+(path[i]-path[i-1]).length)
    for i,p in enumerate(path):
        if i:
            q=T[i-1].rotation_difference(T[i]); x=q@x; x=(x-T[i]*x.dot(T[i])).normalized()
        y=T[i].cross(x); R=r(L[i]/L[-1]) if callable(r) else r
        rings.append([bm.verts.new(p+(x*math.cos(t)+y*math.sin(t))*R*(shape(t) if shape else 1)) for t in [2*math.pi*a/k for a in range(k)]])
    for A,B in zip(rings,rings[1:]+([rings[0]] if closed else [])):
        for i in range(k): j=(i+1)%k; bm.faces.new((A[i],A[j],B[j],B[i]))
    if caps and not closed:
        for g in (rings[0],rings[-1]): bm.faces.new(g)
    add(bm,surf,angle,mirror)
def superr(t,a,b,e):
    c,s=math.cos(t),math.sin(t); return (math.copysign(abs(c)**(2/e),c)*a,math.copysign(abs(s)**(2/e),s)*b)
def loft(secs,surf,seg=48,e=4,mirror=False,angle=38,caps=True,ax='y'):
    """secs: (y, cx, cz, half width, half height[, e]). Smooth bodies along y."""
    k=n(seg,12); bm=bmesh.new(); rings=[]
    for q in secs:
        y,cx,cz,a,b=q[:5]; E=q[5] if len(q)>5 else e; g=[]
        for i in range(k):
            X,Z=superr(2*math.pi*(i+.5)/k,a,b,E); g.append(bm.verts.new((cx+X,y,cz+Z) if ax=='y' else (y,cx+X,cz+Z)))
        rings.append(g)
    for A,B in zip(rings,rings[1:]):
        for i in range(k): j=(i+1)%k; bm.faces.new((A[i],A[j],B[j],B[i]))
    if caps:
        for g in (rings[0],rings[-1]): bm.faces.new(g)
    add(bm,surf,angle,mirror)
def slab(poly,M,h,surf,bev=.002,mirror=False,holes=()):
    """A flat outline (list of x,y) made h thick along the third axis of M."""
    bm=bmesh.new(); vs=[bm.verts.new((x,y,0)) for x,y in poly]; f=bm.faces.new(vs)
    r=bmesh.ops.extrude_face_region(bm,geom=[f]); bmesh.ops.translate(bm,vec=(0,0,h),verts=[q for q in r['geom'] if isinstance(q,bmesh.types.BMVert)])
    if bev: bmesh.ops.bevel(bm,geom=[e for e in bm.edges if e.calc_face_angle(0)>.6 and abs(e.verts[0].co.z-e.verts[1].co.z)<1e-6],offset=bev,segments=2 if Q>.7 else 1,profile=.5,affect='EDGES')
    bmesh.ops.transform(bm,matrix=M,verts=bm.verts); add(bm,surf,mirror=mirror)
def rrect(a,b,r,k=5):
    k=n(k,2); o=[]
    for cx,cy,s in ((a-r,b-r,0),(-a+r,b-r,1),(-a+r,-b+r,2),(a-r,-b+r,3)):
        for i in range(k+1): t=math.pi/2*(s+i/k); o.append((cx+r*math.cos(t),cy+r*math.sin(t)))
    return o
def cap(p,d,r,surf=bolt,mirror=False,washer=True):
    """A socket head bolt standing on p."""
    h=r*1.05; 
    if washer and Q>.7: rod(p,p+d.normalized()*r*.22,r*1.45,surf,12,0,mirror)
    lathe(p,d,[(0,r),(h*.88,r),(h,r*.88),(h,r*.55),(h*.4,r*.5),(h*.4,0)],surf,12 if Q>.7 else 6,mirror,30)
def hexn(p,d,r,h,surf=bolt,mirror=False):
    M=basis(p,d); slab([(r*math.cos(math.pi/3*i),r*math.sin(math.pi/3*i)) for i in range(6)],M,h,surf,r*.12,mirror)
def clamp(p,d,r,mirror=False,w=.011):
    """A band clamp with its screw."""
    lathe(p-d.normalized()*w/2,d,[(0,r),(0,r+.0016),(w,r+.0016),(w,r)],steel,32,mirror,30,close=True)
    M=basis(p,d); a=M.to_3x3()@Vector((0,1,0)); b=M.to_3x3()@Vector((1,0,0)); q=p+a*(r+.005)
    rod(q-b*.013,q+b*.013,.0033,steel,10,.0006,mirror); hexn(q+b*.013,b,.0048,.005,bolt,mirror); box(q-b*.004,(.009,.0085,.008),steel,.001,M.to_3x3(),mirror)
def fitting(p,d,r,surf=blue,mirror=False):
    """An anodised hose end: two hexagons and a collar."""
    d=d.normalized(); rod(p,p+d*.006,r*1.25,surf,14,.001,mirror); hexn(p+d*.006,d,r*1.55,.009,surf,mirror); rod(p+d*.015,p+d*.021,r*1.2,surf,14,.001,mirror); hexn(p+d*.021,d,r*1.5,.011,surf,mirror)
def spring(a,b,R,r,turns,surf,mirror=False):
    M=basis(a,b-a); L=(b-a).length; N=n(26,14); T=int(turns*N)
    P=[]
    for i in range(T+1):
        t=i/T; q=t*turns; e=min(1,q/1.1,(turns-q)/1.1); 
        # the ends lie flat
        z=r+(L-2*r)*(t if e>=1 else t); P.append(M@Vector((R*math.cos(q*2*math.pi),R*math.sin(q*2*math.pi),z)))
    tube(P,r,surf,12,mirror)
def text(s,M,size,h,surf,mirror=False,space=1.0):
    c=bpy.data.curves.new('t','FONT'); c.body=s; c.size=size; c.extrude=h/2; c.bevel_depth=h*.18; c.bevel_resolution=0; c.align_x='CENTER'; c.align_y='CENTER'; c.space_character=space; c.resolution_u=3 if Q>.7 else 1
    o=bpy.data.objects.new('t',c); bpy.context.scene.collection.objects.link(o); dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.transform(bm,matrix=M,verts=bm.verts); add(bm,surf,30,mirror)
