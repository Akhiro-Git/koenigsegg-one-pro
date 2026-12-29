from kit import *
import kit, random
random.seed(7)
R2=math.sqrt(.5); CZ=.355; Y0=.575; PITCH=.112
X=v(1,0,0);Yb=v(0,1,0);Z=v(0,0,1)
U=v(R2,0,R2); W=v(R2,0,-R2)              # along the bank and outwards from it
bank=lambda u,w,y: v(0,0,CZ)+U*u+W*w+Yb*y  # a place on the right hand bank
BR=Matrix((( W.x,0,U.x),(0,1,0),(W.z,0,U.z)))  # box axes: outwards, back, up along the bank
cyl=[Y0+.075+PITCH*i for i in range(4)]
Y1=Y0+.15+PITCH*3                          # the back of the block

def block():
    # crankcase and sump
    prof=[(-.105,-.10),(.105,-.10),(.15,-.02),(.17,.06),(.20,.13),(.10,.23),(-.10,.23),(-.20,.13),(-.17,.06),(-.15,-.02)]
    M=Matrix(((1,0,0,0),(0,0,1,Y0),(0,1,0,CZ),(0,0,0,1))); slab(prof,M,Y1-Y0,cast,.006)
    for i in range(6): box(v(.168,Y0+.03+i*(Y1-Y0-.06)/5,CZ+.02),(.03,.009,.13),cast,.002,mirror=True)
    box(v(0,(Y0+Y1)/2,CZ-.135),(.20,Y1-Y0-.02,.075),castd,.012)
    for i in range(9): box(v(0,Y0+.04+i*.045,CZ-.176),(.18,.006,.012),castd,.001)
    # core plugs, engine mounts
    for i in range(3): rod(v(.172,Y0+.13+i*.11,CZ+.07),v(.183,Y0+.13+i*.11,CZ+.075),.017,brass,20,.003,True)
    box(v(.225,Y0+.30,CZ-.01),(.10,.07,.035),alu,.006,mirror=True); rod(v(.29,Y0+.30,CZ-.05),v(.29,Y0+.30,CZ+.02),.034,rubber,24,.005,True); cap(v(.29,Y0+.30,CZ+.02),Z,.008,mirror=True)

def heads():
    c=(Y0+Y1)/2; L=Y1-Y0-.02
    box(bank(.262,0,c),(.205,L,.105),cast,.007,BR,True)
    box(bank(.209,0,c),(.212,L+.004,.003),steel,0,BR,True)       # head gasket
    for i in range(5):
        y=Y0+.022+i*PITCH*.985
        box(bank(.262,.104,y),(.016,.014,.098),cast,.003,BR,True); box(bank(.262,-.103,y),(.012,.012,.09),cast,.003,BR,True)
    # cam covers: two low humps over the camshafts with a valley for the coils
    bm_y=[Y0+.012+k*(L-.004) for k in (0,1)]
    prof=[(-.098,0),(.098,0),(.098,.030),(.088,.047),(.066,.056),(.044,.052),(.030,.036),(.024,.030),(-.024,.030),(-.030,.036),(-.044,.052),(-.066,.056),(-.088,.047),(-.098,.030)]
    o=bank(.318,0,bm_y[0]); M=Matrix(((W.x,0,U.x,o.x),(0,1,0,o.y),(W.z,0,U.z,o.z),(0,0,0,1)))@Matrix(((1,0,0,0),(0,0,1,0),(0,1,0,0),(0,0,0,1)))
    slab(prof,M,bm_y[1]-bm_y[0],paint,.006,True)
    box(bank(.3165,0,c),(.214,L+.006,.007),paint,.0025,BR,True); box(bank(.312,0,c),(.209,L+.002,.003),black,0,BR,True)
    for i in range(12):  # fine ribs over both humps
        y=Y0+.06+i*(L-.09)/11
        for w in (.066,-.066): box(bank(.3745,w,y),(.040,.0045,.006),paint,.0015,BR,True,1)
    for i in range(6):
        y=Y0+.022+i*(L-.024)/5
        for w in (.103,-.103): cap(bank(.320,w,y),U,.0042,boltb,True)
    # coils and plugs
    for i,y in enumerate(cyl):
        box(bank(.352,0,y),(.040,.046,.016),black,.004,BR,True); rod(bank(.35,0,y),bank(.372,0,y),.0165,black,20,.004,True)
        box(bank(.366,0,y+.030),(.022,.026,.017),black,.003,BR,True); box(bank(.3755,0,y+.031),(.010,.016,.004),wire,.001,BR,True)
        cap(bank(.361,.013,y-.018),U,.0035,bolt,True); cap(bank(.361,-.013,y-.018),U,.0035,bolt,True)
        P=spline([bank(.366,0,y+.043),bank(.372,-.003,y+.055),bank(.373,-.018,y+.062),bank(.364,-.026,y+.066)],5); tube(P,.0042,wire,8,True)
    # the loom along the valley, with ties
    tube(spline([bank(.362,-.028,Y0+.03),bank(.363,-.027,c),bank(.362,-.028,Y1-.03),bank(.35,-.06,Y1+.03)],10),.0062,rubber,12,True)
    for i in range(7): lathe(bank(.3625,-.0275,Y0+.05+i*.068),Yb,[(0,.0064),(0,.0074),(.0035,.0074),(.0035,.0064)],black,14,True,close=True)
    # front cover with the cam gears behind it
    for w in (.055,-.055): lathe(bank(.30,w,Y0+.012),-Yb,[(0,.052),(.018,.052),(.024,.046),(.024,.020),(.028,.018),(.028,0)],cast,32,True)
    # lifting eye
    e=bank(.345,-.085,Y1-.005); box(e,(.003,.022,.05),steel,.001,BR,True)
    # end caps of the camshafts at the back, and a sensor
    for w in (.055,-.055):
        lathe(bank(.315,w,Y1-.012),Yb,[(0,.026),(.010,.026),(.014,.022),(.014,0)],alu,28,True)
        for a in range(3): t=a*2.094; cap(bank(.315+.019*math.cos(t),w+.019*math.sin(t),Y1+.001),Yb,.003,bolt,True,False)

def plenum():
    # carbon plenum in two halves, bolted along a flange
    y=[.535,.548,.575,.62,.75,.88,1.00,1.045,1.07,1.085]
    a=[.080,.128,.150,.158,.160,.158,.150,.138,.122,.110]; b=[.030,.046,.054,.057,.056,.052,.046,.042,.038,.030]; z=[.792,.794,.796,.797,.794,.788,.780,.776,.772,.770]
    dz=.058
    loft([(yy,0,zz+dz,aa,bb,3.2) for yy,aa,bb,zz in zip(y,a,b,z)],carbon,72)
    for s,t in ((.0032,alu),):
        loft([(yy,0,zz+dz-.006,aa+.010,s,8) for yy,aa,zz in zip(y,a,z)],t,72)
    for i in range(9):
        yy=.575+i*.058; k=np.interp(yy,y,a)+.0052; q=np.interp(yy,y,z)+dz-.0028; cap(v(k,yy,q),Z,.0036,boltb,True)
    # ribs over the top and the name
    for x in (-.118,-.092,.092,.118):
        P=[v(x,yy,np.interp(yy,y,z)+dz+np.interp(yy,y,b)*(1-(abs(x)/np.interp(yy,y,a))**3.2)**(1/3.2)-.0005) for yy in np.linspace(.60,1.03,14)]; tube(P,.0032,carbon,8)
    t=lambda yy:v(0,yy,float(np.interp(yy,y,z)+dz+np.interp(yy,y,b)+.0006))
    for yy,s,h in ((.83,'ONE PRO',.054),(.755,'TWIN TURBO V8',.0185)):
        p=t(yy); d=t(yy+.02)-t(yy-.02); up=d.normalized().cross(X)*-1; up=up if up.z>0 else -up
        # read from behind the car, where one stands to look in
        M=Matrix(((1,0,0,0),(0,d.normalized().y,up.y,p.y),(0,d.normalized().z,up.z,p.z),(0,0,0,1))); text(s,M,h,.0024,polish,space=1.12)
    # eight runners into the heads
    for yy in cyl:
        tube(bend([v(.112,yy,.815),v(.132,yy,.745),bank(.300,-.128,yy),bank(.290,-.092,yy)],.05),lambda t:.0235-.002*t,alu,24,True)
        lathe(bank(.2885,-.108,yy),W,[(0,.031),(0,.034),(.009,.034),(.009,0)],alu,28,True)
        lathe(v(.118,yy,.792),v(.10,0,-.35),[(0,.030),(0,.0325),(.010,.0325),(.010,0)],steel,28,True)
    # fuel rails with injectors
    rl=v(.193,0,.802); rod(rl+Yb*(Y0+.03),rl+Yb*(Y1-.02),.0105,red,20,.002,True)
    for yy in cyl:
        d=(bank(.315,-.105,yy)-(rl+Yb*yy)).normalized(); p=rl+Yb*yy
        rod(p,p+d*.024,.0088,red,16,.001,True); rod(p+d*.02,p+d*.055,.0072,black,16,.001,True); rod(p+d*.05,p+d*.082,.0052,steel,14,.001,True); box(p+d*.042+v(.012,0,.004),(.022,.012,.010),black,.002,mirror=True)
        tube(spline([p+d*.042+v(.022,0,.006),p+d*.042+v(.036,.01,.004),p+d*.05+v(.038,.03,-.004)],4),.003,wire,7,True)
        box(rl+v(0,yy+.034,-.012),(.012,.012,.02),alu,.002,mirror=True)
    for s in (0,1): fitting(rl+Yb*((Y1-.02) if s else (Y0+.03)),Yb*(1 if s else -1),.0085,boltb,True)
    tube(bend([v(-.193,Y0-.005,.802),v(-.193,.53,.802),v(-.193,.515,.86),v(.193,.515,.86),v(.193,.53,.802),v(.193,Y0-.005,.802)],.022),.0075,braidk,12)
    # throttles at the back
    for i,(yy) in enumerate((1.078,)):
        p=v(.060,1.080,.830); d=v(.10,1,-.02).normalized()
        lathe(p,d,[(0,.040),(.008,.040),(.008,.047),(.018,.047),(.018,.040),(.052,.040),(.052,.045),(.060,.045),(.060,.036),(.0,.036)],alu,40,True,close=True)
        box(p+d*.034+v(.046,0,0),(.026,.036,.05),black,.005,mirror=True); box(p+d*.034+v(.046,0,.03),(.018,.022,.014),black,.002,mirror=True)
        for a in range(4): t=math.pi/4+a*math.pi/2; M=basis(p+d*.018,d); cap(M@v(.0435*math.cos(t),.0435*math.sin(t),0),d,.003,bolt,True,False)
    # map sensor and vacuum lines
    box(v(-.05,.60,.912),(.03,.024,.014),black,.003); rod(v(-.05,.612,.915),v(-.05,.64,.915),.006,black)
    for s in (1,-1): tube(spline([v(s*.03,1.075,.812),v(s*.02,1.12,.80),v(s*.10,1.16,.72),v(s*.30,1.18,.70),v(s*.40,1.21,.665)],8),.0042,rubber,9)

def front():
    # belt drive at the front, against the firewall
    y=.548; pul=[(0,CZ,.072),(0,CZ+.20,.045),(.145,CZ+.10,.042),(-.145,CZ+.10,.042),(.17,CZ-.055,.04)]
    slab([(-.20,.05),(-.12,-.12),(.12,-.12),(.20,.05),(.26,.24),(.16,.33),(0,.22),(-.16,.33),(-.26,.24)],Matrix(((1,0,0,0),(0,0,1,Y0-.018),(0,1,0,CZ),(0,0,0,1))),.018,cast,.004)
    for x,z,r in pul:
        lathe(v(x,y+.008,z),-Yb,[(-.004,0),(-.004,r*.9),(0,r),(.004,r*.95),(.022,r*.95),(.026,r),(.029,r*.9),(.029,r*.55),(.022,r*.5),(.022,r*.2),(.030,r*.18),(.030,0)],dark if r<.05 else alu,40); cap(v(x,y-.022,z),-Yb,.006,bolt)
    out=[(0,-.074),(.18,-.096),(.212,-.05),(.186,.13),(.03,.246),(-.03,.246),(-.186,.13),(-.07,-.03)]
    tube(spline([v(a,y-.006,CZ+b) for a,b in out],6,True),.0085,rubber,8,closed=True,shape=lambda t:1 if abs(math.sin(t))>.6 else .5)
    # alternator low on the right
    p=v(.255,.60,CZ-.02); lathe(p,Yb,[(0,0),(0,.046),(.006,.052),(.10,.052),(.108,.044),(.108,0)],alu,36)
    for i in range(16): t=i*math.pi/8; box(p+v(.0525*math.cos(t),.054,.0525*math.sin(t)),(.008,.085,.004),alu,.0006,Matrix.Rotation(-t,3,'Y'),seg=1)

HOT=[]
def turbos():
    A=v(.455,0,.655)                      # the shaft of the right turbo
    yc,yt=1.135,1.285
    # snail housings: a pipe that grows round the wheel and leaves along a line
    def snail(y,r0,ra,rb,start,turn,length,surf,k=1):
        m=n(56,24); pts=[]; rad=[]
        for i in range(m+1):
            t=i/m; a=start+turn*2*math.pi*t*.97; rr=ra+(rb-ra)*t; R=r0+rr*.62; pts.append(A+Yb*y+v(math.cos(a)*R,0,math.sin(a)*R)); rad.append(rr)
        a=start+turn*2*math.pi*.97; d=v(-math.sin(a),0,math.cos(a))*turn; e=pts[-1]
        for i in range(1,n(6,3)+1): pts.append(e+d*length*i/n(6,3)); rad.append(rb*(1-.04*i/n(6,3)))
        L=[0]
        for i in range(1,len(pts)): L.append(L[-1]+(pts[i]-pts[i-1]).length)
        tube(pts,lambda t:float(np.interp(t*L[-1],L,rad)),surf,26,True)
        return pts[-1],d
    # compressor: polished, turned face with a seven-bladed wheel inside
    e,d=snail(yc,.052,.014,.0275,math.radians(200),1,.055,alu)
    lathe(A+Yb*(yc+.022),-Yb,[(0,0),(0,.066),(.008,.072),(.020,.070),(.030,.056),(.046,.049),(.060,.0485),(.060,.056),(.070,.056),(.070,.044),(.044,.0425),(.030,.040),(.030,0)],alu,48,True)
    lathe(A+Yb*(yc+.024),-Yb,[(-.004,.02),(-.004,.080),(.004,.080),(.004,.02)],alu,48,True,close=True)
    for i in range(8): t=i*math.pi/4+.2; cap(A+v(.075*math.cos(t),yc+.028,.075*math.sin(t)),Yb,.0034,bolt,True,False)
    # shaft housing with oil and water
    lathe(A+Yb*(yc+.028),Yb,[(0,.05),(.010,.05),(.014,.034),(.030,.030),(.060,.030),(.076,.036),(.082,.054),(.094,.054)],castd,40,True)
    fitting(A+v(0,yc+.075,.030),Z,.007,boltb,True); fitting(A+v(-.030,yc+.075,0),-X,.008,boltb,True)
    # turbine: hot cast iron, held with a ring clamp
    e2,d2=snail(yt,.050,.014,.030,math.radians(349.2),-1,.03,iron)
    lathe(A+Yb*(yt-.026),Yb,[(0,.03),(0,.064),(.010,.070),(.036,.068),(.048,.054),(.060,.047),(.072,.046),(.072,.057),(.080,.057),(.080,.040),(.05,.038)],iron,44,True)
    lathe(A+Yb*(yt-.034),Yb,[(0,.056),(0,.063),(.004,.066),(.009,.066),(.013,.063),(.013,.056)],steel,44,True,close=True)
    for t in (.6,3.7): q=A+v(.069*math.cos(t),yt-.0275,.069*math.sin(t)); box(q,(.012,.012,.02),steel,.002,Matrix.Rotation(-t,3,'Y'),True); 
    # heat blanket pattern: a gold sleeve over the turbine's top
    # intake elbow towards the opening in the side
    i0=A+Yb*(yc-.048); P=spline([i0+v(0,.012,0),i0+v(0,-.012,0),v(.466,1.028,.652),v(.505,.992,.643),v(.565,.980,.630),v(.635,.982,.614),v(.70,.985,.60)],9); tube(P,lambda t:.050+.012*max(0,t-.5)*2,carbon,40,True)
    clamp(i0+v(0,-.006,0),Yb,.0515,True); 
    lathe(i0+v(0,-.03,0),Yb,[(0,.05),(0,.0535),(.035,.0535),(.035,.05)],hose,40,True,close=True)
    # charge pipe: up from the compressor, forward to the cooler
    cin=v(.572,.965,.60); P=bend([e-d*.004,e+d*.045,v(e.x-.0,1.06,e.z+.075),v(.540,1.00,.815),v(.568,.872,.815),v(.568,.872,.752)],.045)
    lathe(e-d*.012,d,[(0,.027),(0,.0305),(.034,.0305),(.034,.027)],hose,36,True,close=True); clamp(e-d*.004,d,.0305,True); clamp(e+d*.016,d,.0305,True)
    tube(P,.0265,polish,30,True)
    # from the cooler back to the throttle, over the cam cover
    t0=v(.060,1.080,.830)+v(.10,1,-.02).normalized()*.060
    P=bend([v(.535,.60,.765),v(.535,.60,.80),v(.50,.60,.815)],.03)
    P=bend([t0-v(.006,.06,0)*.1,t0+v(.012,.055,-.002),v(.20,1.175,.812),v(.335,1.055,.80),v(.43,.86,.846),v(.505,.775,.836),v(.545,.745,.80),v(.545,.745,.752)],.05); tube(P,.0285,polish,30,True)
    dd=v(.10,1,-.02).normalized(); lathe(t0-dd*.012,dd,[(0,.037),(0,.0405),(.012,.0405),(.030,.0325),(.040,.0325),(.040,.028)],hose,36,True); clamp(t0-dd*.003,dd,.0405,True); clamp(t0+dd*.022,dd,.0325,True)
    # blow-off valve on the pipe
    p=v(.262,1.118,.838); lathe(p-Z*.012,v(.1,.15,1),[(0,.016),(.014,.016),(.014,.021),(.018,.021),(.020,.024),(.034,.024),(.036,.021),(.046,.020),(.048,.017),(.048,0)],golda,36,True); fitting(p+v(.004,.006,.034),v(.1,.15,1),.0035,boltb,True)
    # wastegate and its rod
    w=A+v(.110,1.200,-.075); lathe(w-Yb*.02,Yb,[(0,0),(0,.018),(.004,.022),(.016,.022),(.018,.025),(.021,.025),(.023,.022),(.034,.018),(.038,.008),(.038,0)],golda,30,True); rod(w+Yb*.016,w+Yb*.095,.0028,steel,8,.0005,True)
    # manifolds: four pipes sweep back into the turbine
    col=v(.455,1.205,.535)
    for i,yy in enumerate(cyl):
        p=bank(.245,.100,yy); lathe(p,W,[(0,.021),(0,.030),(.009,.030),(.009,.019)],steel,20,True)
        for s in (-1,1): cap(p+W*.009+Yb*s*.026,W,.0035,bolt,True); box(p+W*.0045+Yb*s*.026,(.009,.016,.020),steel,.002,Matrix(((W.x,0,U.x),(0,1,0),(W.z,0,U.z))),True)
        k=3-i; ox=[-.012,.014,-.012,.014][k]; oz=[.013,.013,-.013,-.013][k]
        side=.365+.022*k; low=.40+.034*k+(.02 if k>1 else 0)
        pts=[p+W*.005,p+W*.055,v(side,yy+.045,low),v(side+.02,1.09,low+.02),col+v(ox,-.055,oz-.01),col+v(ox,0,oz)]
        if i==3: pts=[p+W*.005,p+W*.06,v(.375,yy+.06,.42),col+v(ox,-.055,oz-.01),col+v(ox,0,oz)]
        tube(bend(pts,.045),.0165,inco,22,True)
        HOT.append(p)
    lathe(col-Yb*.012,Yb,[(0,.038),(.012,.040),(.05,.031),(.07,.030)],inco,30,True)
    tube(bend([col+Yb*.045,col+Yb*.075,v(e2.x,yt,.525),e2+d2*.004],.035),.0295,inco,26,True)
    lathe(e2+d2*.004,-d2,[(0,.030),(0,.0365),(.010,.0365),(.010,.030)],iron,28,True,close=True)
    # downpipes into the silencer
    o=A+Yb*(yt+.054); P=bend([o,o+Yb*.06,v(.345,1.50,.655),v(.285,1.585,.655)],.07); tube(P,.0445,titan,36,True)
    lathe(o-Yb*.004,Yb,[(0,.046),(0,.056),(.004,.058),(.012,.058),(.016,.056),(.016,.046)],steel,40,True,close=True)
    # expansion joint with its folds
    s=o+Yb*.022; lathe(s,Yb,sum([[(i*.006,.046),(i*.006+.003,.052)] for i in range(6)],[])+[(.036,.046)],steel,40,True)
    # lambda probe
    q=P[len(P)*2//3]; rod(q+v(-.01,0,.036),q+v(-.018,0,.075),.0065,steel,14,.001,True); hexn(q+v(-.0115,0,.044),v(-.2,0,1),.0095,.008,steel,True)
    tube(spline([q+v(-.018,0,.074),q+v(-.024,-.01,.095),q+v(-.05,-.05,.095),q+v(-.09,-.12,.04),q+v(-.10,-.18,-.04)],6),.003,wire,7,True)
    # oil feed from the block and drain
    s=A+v(0,yc+.075,.058); tube(spline([s,s+v(-.004,.004,.022),s+v(-.05,.022,.034),v(.30,1.235,.70),v(.24,1.16,.60),v(.17,1.10,.50)],7),.0058,braid,11,True)
    s=A+v(-.060,yc+.075,0); tube(spline([s,s+v(-.03,0,-.006),v(.33,1.20,.58),v(.25,1.13,.46)],6),.0085,braidk,12,True)

def coolers():
    # water-cooled charge coolers beside the engine: finned core between two tanks
    x,z=.575,.635; y0,y1=.56,.90
    box(v(x,(y0+y1)/2,z),(.105,y1-y0-.02,.17),dark,.002,mirror=True)
    k=n(38,16)
    for i in range(k): box(v(x,y0+.02+(y1-y0-.04)*(i+.5)/k,z),(.112,.0022,.172),fin,0,mirror=True)
    for q in range(6): box(v(x,(y0+y1)/2,z-.075+q*.030),(.115,y1-y0-.02,.0035),alu,0,mirror=True)
    box(v(x,(y0+y1)/2,z+.095),(.122,y1-y0+.004,.034),alu,.009,mirror=True); box(v(x,(y0+y1)/2,z-.095),(.122,y1-y0+.004,.030),alu,.009,mirror=True)
    for yy in (y0+.004,y1-.004): box(v(x,yy,z),(.122,.012,.20),alu,.004,mirror=True)
    for i in range(6):
        for s in (-1,1): cap(v(x+s*.052,y0+.03+i*(y1-y0-.06)/5,z+.112),Z,.0034,boltb,True)
    for p in (v(.565,.905,.765),v(.520,.825,.765)): 
        pass
    for px,py,r in ((.568,.872,.0265),(.545,.745,.0285)):
        lathe(v(px,py,z+.108),Z,[(0,r),(0,r+.010),(.008,r+.010),(.012,r+.0045),(.022,r+.0045),(.024,r)],alu,32,True); lathe(v(px,py,z+.128),Z,[(0,r),(0,r+.0055),(.034,r+.0055),(.034,r)],hose,32,True); clamp(v(px,py,z+.137),Z,r+.0055,True); clamp(v(px,py,z+.154),Z,r+.0055,True)
    # welded plate with the maker's plate
    box(v(x,.640,z+.113),(.06,.09,.0014),tag,0,mirror=True)
    for q,(t,h) in enumerate((('CHARGE COOLER',.0062),('WATER / AIR',.0062),('ONE PRO',.0105))):
        for sx in (1,-1): text(t,Matrix(((0,-sx,0,sx*(x+(-.017+q*.016))),(sx,0,0,.640),(0,0,1,z+.1138),(0,0,0,1))),h,.0005,dark,space=1.1)
    for a in (-1,1):
        for b in (-1,1): rod(v(x+a*.026,.640+b*.041,z+.113),v(x+a*.026,.640+b*.041,z+.1148),.0018,steel,8,.0005,True)

    # water in and out
    for yy in (y0+.05,y0+.11): fitting(v(x-.055,yy,z-.09),-X,.010,blue,True)
    for i,yy in enumerate((y0+.05,y0+.11)): tube(spline([v(x-.090,yy,z-.09),v(x-.12,yy,z-.10),v(x-.15,yy-.02-.02*i,z-.16),v(x-.17,.56-.0*i,z-.26)],6),.0125,braidk,14,True)
    for s in (0,1): box(v(x+.06,y0+.04+s*.24,z-.02),(.012,.03,.25),alu,.003,mirror=True)

def gearbox():
    z=CZ
    loft([(Y1,0,z,.205,.19,2.6),(Y1+.03,0,z,.205,.19,2.6),(Y1+.05,0,z,.185,.172,2.8),(1.22,0,z+.005,.150,.140,3.2),(1.27,0,z+.01,.150,.145,4),(1.52,0,z+.015,.150,.140,4),(1.56,0,z+.01,.120,.11,4),(1.60,0,z+.01,.115,.105,4)],cast,64)
    lathe(v(0,Y1-.006,z),Yb,[(0,.05),(0,.214),(.014,.214),(.014,.05)],cast,64,close=True)
    for i in range(14): t=math.pi*(-.1+1.2*i/13); cap(v(.207*math.cos(t),Y1+.008,z+.205*math.sin(t)),Yb,.005,bolt,False,False)
    for i in range(8):
        y=1.29+i*.030; box(v(0,y,z+.155),(.20,.006,.022),cast,.002); box(v(.150,y,z+.01),(.024,.006,.17),cast,.002,mirror=True)
    for x in (-.075,0,.075): box(v(x,1.39,z+.156),(.006,.24,.018),cast,.002)
    for i in range(7): t=math.pi*(-.05+1.1*i/6); 
    # side covers with the drive shafts
    lathe(v(.148,1.40,.40),X,[(0,.098),(.014,.098),(.022,.088),(.030,.060),(.048,.052),(.052,.046),(.052,0)],cast,48,True)
    for i in range(10): t=i*math.pi/5; cap(v(.162,1.40+.089*math.cos(t),.40+.089*math.sin(t)),X,.0045,bolt,True,False)
    lathe(v(.20,1.40,.40),X,[(0,.05),(.02,.052),(.032,.050),(.034,.046),(.044,.050),(.05,.044),(.06,.047),(.066,.040),(.076,.043),(.082,.035),(.092,.037),(.098,.024),(.108,.023),(.108,.018)],rubber,36,True)
    rod(v(.29,1.40,.40),v(.74,1.40,.41),.018,steel,24,.001,True)
    # filler, breather, selector actuator with its pump
    hexn(v(.05,1.575,z+.112),Z,.012,.010,brass); rod(v(-.05,1.45,z+.15),v(-.05,1.45,z+.20),.007,alu)
    p=v(-.165,1.24,.50); rod(p,p+Yb*.13,.030,alu,30,.004); rod(p+v(0,.13,0),p+v(0,.17,0),.022,black,26,.004); box(p+v(.0,.05,.034),(.034,.07,.022),alu,.004); fitting(p+v(-.004,.03,.044),Z,.006,red); fitting(p+v(-.004,.07,.044),Z,.006,blue)

def silencer():
    # a flat titanium can across the back
    ys=.0
    secs=[(-.350,1.665,.690,.060,.052),(-.345,1.665,.690,.082,.070),(-.335,1.665,.690,.088,.075)]
    full=[(x,1.665,.690,.088,.075) for x in (-.30,-.2,-.1,0,.1,.2,.30)]
    loft([(q[0],q[1],q[2]-.012,q[3],q[4]*.88,3) for q in secs+full+[(-a,b,c,d,e) for a,b,c,d,e in secs[::-1]]],titan,64,ax='x')
    for x in (.318,.12): loft([(x-.0035,1.665,.678,.0905,.0685,3),(x+.0035,1.665,.678,.0905,.0685,3)],steel,64,mirror=True,ax='x')
    # inlets with flanges
    lathe(v(.285,1.585,.655),v(-.06,.085,0),[(-.012,.046),(-.012,.060),(-.003,.060),(-.003,.0475),(.03,.052),(.05,.058)],steel,40,True)
    for t in (.5,2.6,4.7): 
        M=basis(v(.285,1.585,.655)+v(-.06,.085,0).normalized()*-.003,v(-.06,.085,0)); 
    # maker's plate with rivets
    box(v(0,1.665,.7455),(.17,.05,.0015),tag,.0004); 
    for x in (-.079,.079):
        for y in (-.019,.019): rod(v(x,1.665+y,.746),v(x,1.665+y,.7476),.0022,steel,8,.0006)
    text('TITANIUM',Matrix(((1,0,0,0),(0,1,0,1.665),(0,0,1,.7466),(0,0,0,1))),.020,.0008,dark,space=1.3)
    # tail pipes go down to the outlet
    tube(bend([v(.13,1.735,.66),v(.13,1.80,.655),v(.11,1.86,.50),v(.10,1.95,.46)],.05),.038,titan,32,True)
    # straps
    for x in (.23,): tube([v(x+0,1.665+.093*math.cos(t),.678+.0705*math.sin(t)) for t in np.linspace(0,math.pi,n(20,8))],.004,steel,8,True,shape=lambda t:1)

def suspension():
    # coil springs over gold dampers, standing from the hub carriers to the towers
    lo,hi=v(.660,1.415,.395),v(.555,1.435,.835); d=(hi-lo).normalized(); at=lambda t:lo+(hi-lo)*t
    rod(at(.02),at(.60),.0245,golda,32,.003,True); rod(at(.55),at(.92),.0095,polish,18,.001,True)
    lathe(at(.24),d,[(0,.026),(0,.045),(.006,.047),(.014,.047),(.018,.040),(.018,.026)],alu,40,True,close=True)
    for i in range(8): t=i*math.pi/4; M=basis(at(.24)+d*.007,d); box(M@v(.047*math.cos(t),.047*math.sin(t),0),(.006,.006,.010),alu,.001,mirror=True)
    lathe(at(.90),d,[(0,.012),(0,.040),(.004,.043),(.010,.043),(.016,.026),(.026,.018),(.026,.012)],alu,40,True,close=True)
    spring(at(.24)+d*.018,at(.90),.0395,.0063,6.2,S(hexc('d8d9da'),0,.35) if False else S(hexc('1c1d1f'),0,.34),True)
    rod(at(.60)-d*.004,at(.60)+d*.008,.0265,boltb,32,.002,True)
    # adjuster knobs, spare gas bottle on a hose
    c=v(.655,1.545,.66); rod(c-Z*.09,c+Z*.09,.0235,golda,32,.004,True); lathe(c+Z*.09,Z,[(0,.0235),(.004,.020),(.008,.012),(.014,.012),(.014,0)],blue,26,True)
    tube(spline([at(.12)+v(0,.026,0),at(.12)+v(0,.07,-.01),c+v(0,.0,-.14),c-Z*.09],6),.0065,braid,12,True)
    for z in (-.04,.04): lathe(c+Z*z,Z,[(0,.0236),(0,.027),(.009,.027),(.009,.0236)],black,28,True,close=True)
    # arms to the wheels
    hub=v(.735,1.40,.60)
    for a,b in ((v(.33,1.24,.335),v(.735,1.38,.29)),(v(.33,1.56,.335),v(.735,1.42,.29)),(v(.47,1.30,.60),v(.745,1.385,.62)),(v(.47,1.53,.60),v(.745,1.415,.62))):
        rod(a,b,.0125,black,20,.002,True); rod(a-(b-a).normalized()*.004,a+(b-a).normalized()*.03,.0165,alu,20,.003,True); rod(a-Yb*.02,a+Yb*.02,.017,steel,22,.002,True)
    box(v(.475,1.415,.60),(.035,.27,.045),alu,.006,mirror=True)
    # brackets that hold towers
    slab([(-.07,-.05),(.07,-.05),(.055,.05),(-.055,.05)],Matrix(((1,0,0,.555),(0,1,0,1.435),(0,0,1,.842),(0,0,0,1)))@Matrix.Rotation(-.23,4,'Y'),.012,alu,.002,True)
    for a in (-1,1):
        for b in (-1,1): cap(v(.555+a*.042,1.435+b*.034,.854-a*.010),Z,.006,bolt,True)
    lathe(v(.549,1.435,.852),d,[(0,.024),(.010,.022),(.014,.014),(.022,.014),(.022,0)],blue,28,True)
    # third damper across, over the gearbox
    a,b=v(-.21,1.475,.600),v(.21,1.475,.600); at=lambda t:a+(b-a)*t; d=X
    rod(at(.05),at(.55),.021,golda,30,.003); rod(at(.5),at(.92),.0085,polish,16,.001); spring(at(.18),at(.86),.034,.0055,6,S(hexc('1c1d1f'),0,.34))
    for t in (.17,.86): lathe(at(t)-d*.004,d,[(0,.01),(0,.038),(.008,.038),(.008,.01)],alu,36,close=True)
    slab([(-.035,-.055),(.035,-.055),(.045,.02),(.018,.052),(-.018,.052),(-.045,.02)],Matrix(((0,0,1,.225),(1,0,0,1.475),(0,1,0,.575),(0,0,0,1))),.012,alu,.002,True)
    rod(v(.215,1.475,.60),v(.245,1.475,.60),.011,steel,18,.001,True); rod(v(.215,1.475,.545),v(.245,1.475,.545),.013,steel,18,.001,True)
    rod(v(.245,1.455,.622),v(.50,1.435,.735),.010,black,18,.002,True)

def braces():
    # carbon struts tie the firewall to the towers
    f=v(.540,.475,.90); t=v(.545,1.375,.858)
    rod(f+(t-f)*.05,f+(t-f)*.95,.0165,carbon,28,.001,True)
    rod(v(-.500,1.44,.858),v(.500,1.44,.858),.0165,carbon,28,.001)
    for a,b in ((f,t),(t,f)): 
        d=(b-a).normalized(); lathe(a,d,[(.0,0),(.0,.012),(.03,.012),(.045,.0195),(.075,.0195),(.075,0)],alu,28,True); rod(a-Z*.018,a+Z*.018,.017,alu,24,.003,True); cap(a+Z*.018,Z,.0075,bolt,True)
    for s in (1,): lathe(v(.515,1.44,.858),-X,[(0,0),(0,.013),(.02,.013),(.032,.0195),(.06,.0195),(.06,0)],alu,28,True)
    box(v(.560,.462,.885),(.09,.02,.075),alu,.006,mirror=True)
    for a in (-1,1):
        for b in (-1,1): cap(v(.56+a*.033,.472,.885+b*.026),Yb,.0055,bolt,True)

def firewall():
    # quilted gold foil
    y=.470
    kk=n(150,60); kz=n(110,44); bm=bmesh.new(); g=[]
    top=lambda x:.985+.05*min(1,(abs(x)/.25))-max(0,(abs(x)-.42))*.55
    for i in range(kk+1):
        x=-.63+1.26*i/kk; g.append([])
        for j in range(kz+1):
            z=.20+(top(x)-.20)*j/kz; q=abs(math.sin((x*1+z*.8)*math.pi/.075)*math.sin((x*1-z*.8)*math.pi/.075))**.45
            g[-1].append(bm.verts.new((x,y+.006*q+.0012*math.sin(x*91+z*47)*math.sin(z*83-x*31),z)))
    for i in range(kk):
        for j in range(kz):
            x=-.63+1.26*(i+.5)/kk; z=.20+(top(x)-.20)*(j+.5)/kz
            if abs(x)<.115 and .905<z<.985: continue
            bm.faces.new((g[i][j],g[i+1][j],g[i+1][j+1],g[i][j+1]))
    kit.add(bm,gold,70)
    # carbon rim along the top, and a frame round the window
    tube([v(x,y+.004,top(x)) for x in np.linspace(-.63,.63,n(50,20))],.009,carbon,14)
    fr=[v(a,y+.010,.945+b) for a,b in rrect(.128,.052,.02)]; tube(fr,.0075,carbon,12,closed=True)
    box(v(0,y+.004,.945),(.245,.004,.095),S(hexc('0c1012'),0,.06),.0)
    for i in range(10): 
        x=-.60+i*1.20/9; 
        for z in (.26,.62): cap(v(x,y+.006,z),Yb,.004,bolt,False)

def tanks():
    # coolant bottle: welded alloy with a cap and a sight tube
    p=v(.385,.535,.835); loft([(.476,.40,.90,.055,.048,5),(.482,.40,.90,.062,.055,5),(.532,.40,.90,.062,.055,5),(.538,.40,.90,.055,.048,5)],alu,48)
    lathe(v(.40,.507,.952),Z,[(0,.026),(.008,.026),(.008,.031),(.022,.031),(.026,.027),(.026,0)],black,32); box(v(.40,.507,.979),(.044,.010,.006),black,.002)
    tube(bend([v(.345,.507,.875),v(.325,.507,.875),v(.325,.507,.925),v(.345,.507,.925)],.008),.0045,fluid,10)
    fitting(v(.40,.52,.846),-Z,.010,blue); tube(spline([v(.40,.52,.812),v(.40,.525,.78),v(.345,.535,.70),v(.30,.54,.58)],7),.013,braidk,14)
    # engine computer: finned box with two big plugs
    box(v(-.39,.505,.905),(.17,.05,.12),dark,.004)
    for i in range(n(13,7)): box(v(-.465+i*.15/(n(13,7)-1),.532,.905),(.0035,.010,.105),dark,.0008,seg=1)
    for x in (-.43,-.35): box(v(x,.505,.836),(.052,.034,.026),black,.003); tube(spline([v(x,.505,.825),v(x,.507,.79),v(x*.75-.01,.525,.76),v(x*.55-.03,.545,.735),v(-.19,.575,.735)],7),.0105,rubber,14)
    box(v(-.39,.538,.905),(.075,.0012,.030),tag,0)
    # dry sump oil tank, back right
    p=v(.60,1.72,.46); rod(p,p+Z*.27,.062,alu,44,.008); 
    for z in (.05,.21): lathe(p+Z*z,Z,[(0,.062),(0,.0655),(.014,.0655),(.014,.062)],black,44,close=True)
    lathe(p+Z*.27,Z,[(0,.030),(.006,.030),(.006,.035),(.020,.035),(.024,.031),(.024,0)],red,36)
    for i in range(12): t=i*math.pi/6; box(p+v(.035*math.cos(t),.035*math.sin(t),.283),(.004,.004,.013),red,.001,seg=1)
    fitting(p+v(-.062,0,.05),-X,.012,blue); fitting(p+v(-.05,-.036,.20),v(-1,-.7,0),.010,blue)
    tube(spline([p+v(-.094,0,.05),p+v(-.14,-.01,.045),v(.36,1.66,.46),v(.28,1.50,.30),v(.20,1.15,.24)],8),.0145,braidk,16)
    tube(spline([p+v(-.076,-.055,.20),p+v(-.10,-.08,.205),v(.46,1.56,.60),v(.38,1.40,.55),v(.24,1.24,.48),v(.21,1.10,.44)],8),.0125,braidk,16)
    # brake and hydraulic bottles, back left
    for y,c in ((1.66,S(hexc('d6cfa4'),0,.35)),(1.755,S(hexc('c9a94a'),0,.35))):
        p=v(-.60,y,.56); rod(p,p+Z*.11,.036,c,34,.006); lathe(p+Z*.11,Z,[(0,.034),(.004,.039),(.022,.039),(.026,.033),(.026,0)],black,34); box(p+v(0,0,.138),(.05,.008,.008),black,.002)
        tube(spline([p,p-Z*.04,v(-.50,y-.04,.47),v(-.36,1.52,.42),v(-.19,1.36,.44)],7),.008,rubber,12)
        lathe(p+Z*.045,Z,[(0,.0365),(0,.0385),(.012,.0385),(.012,.0365)],steel,34,close=True)
    box(v(-.655,1.71,.60),(.012,.20,.11),alu,.003)
    box(v(-.60,1.71,.50),(.13,.21,.10),black,.008) if False else None

def looms():
    # the main loom from the computer over the back of the engine to the gearbox
    L=[v(-.19,.575,.735),v(-.196,.72,.742),v(-.20,.95,.742),v(-.19,1.085,.715),v(-.15,1.16,.62),v(-.13,1.24,.545)]
    tube(spline(L,9),.0095,rubber,14)
    for t in range(6): p=spline(L,9)[int((t+.5)*len(spline(L,9))/6)]; q=spline(L,9)[int((t+.5)*len(spline(L,9))/6)-1]; lathe(p,p-q,[(0,.0097),(0,.011),(.004,.011),(.004,.0097)],S(hexc('8d8f92'),0,.5),14,close=True)
    for y in (.62,.76,.90): tube(spline([v(-.196,y,.742),v(-.205,y+.02,.735),bank(.363,-.05,y+.03).reflect(X),bank(.362,-.028,y+.05).reflect(X)],4),.0045,rubber,9)
    tube(spline([v(.196,1.06,.712),v(.12,1.14,.655),v(0,1.17,.62),v(-.13,1.18,.60)],8),.0075,rubber,12)
    # big water hoses at the back of the heads
    for s in (1,-1): 
        a=v(s*.12,1.055,.62); tube(bend([a,a+v(0,.06,0),v(s*.05,1.15,.66),v(0,1.16,.66)],.03),.019,hose,24); clamp(a+v(0,.018,0),Yb,.0195)
    lathe(v(0,1.125,.66),Yb,[(0,0),(0,.028),(.06,.028),(.066,.022),(.066,0)],alu,32); cap(v(.012,1.19,.672),Yb,.004); cap(v(-.012,1.19,.648),Yb,.004)
    # dipstick with a coloured ring, oil filler
    tube(spline([v(-.225,1.05,.50),v(-.24,1.09,.62),v(-.235,1.105,.74)],6),.0045,steel,9); tube([v(-.235+.012*math.cos(t),1.105,.757+.012*math.sin(t)) for t in np.linspace(0,2*math.pi,n(20,10),endpoint=False)],.0028,orange,8,closed=True)
    lathe(bank(.352,.0,Y0+.0305),U,[(0,.018),(.012,.018),(.012,.023),(.024,.023),(.027,.019),(.027,0)],black,32) if False else lathe(bank(.366,.066,Y1-.055),U,[(0,.021),(.012,.021),(.012,.025),(.026,.025),(.029,.021),(.029,0)],S(hexc('c8ccd0'),1,.25),32)
    box(bank(.398,.066,Y1-.055),(.038,.008,.008),alu,.002,BR)

def side():
    # carbon panels close the bay at the sides, with the opening for air
    for yy in (0,):
        slab(rrect(.085,.10,.03),Matrix(((0,0,1,.700),(1,0,0,.985),(0,1,0,.60),(0,0,0,1))),.006,carbon,.002,True)
        for a in (-1,1):
            for b in (-1,1): cap(v(.700,.985+a*.07,.60+b*.085),-X,.004,bolt,True)
        lathe(v(.700,.985,.60),-X,[(0,.062),(0,.069),(.014,.069),(.014,.062)],black,40,True,close=True)

def build(q=1.0):
    kit.Q=q; kit.parts.clear(); HOT.clear()
    for f in (block,heads,plenum,front,turbos,coolers,gearbox,silencer,suspension,braces,firewall,tanks,looms,side): f()
    return kit.parts
