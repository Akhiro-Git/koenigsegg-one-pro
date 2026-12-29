"""python cloth.py <folder with the scans> <out.webp> <size>: leather, suede and carpet from Poly Haven (CC0: leather_red_02, velour_velvet, dirty_carpet), and webbing and creases made here.
One grey picture: for each surface its slope along and across, and its shade, side by side. Prints how much the slopes were stretched."""
import sys,numpy as np
from PIL import Image
D,out,Z=sys.argv[1],sys.argv[2],int(sys.argv[3]); H=Z//2
def scan(n,z):
    a=np.asarray(Image.open(f'{D}/{n}_n.img').convert('RGB').resize((z,z),Image.LANCZOS),float)/255*2-1; r=np.asarray(Image.open(f'{D}/{n}_a.img').convert('L').resize((z,z),Image.LANCZOS),float)/255; k=np.maximum(a[...,2],.2); return a[...,0]/k,a[...,1]/k,r
def slopes(h,size):
    """From heights in metres. v runs up, as in the scans."""
    d=size/len(h); return -(np.roll(h,-1,1)-np.roll(h,1,1))/2/d,(np.roll(h,-1,0)-np.roll(h,1,0))/2/d
def webbing(z,size=.012):
    y,x=np.mgrid[0:z,0:z]/z; col=np.floor(y*8); f=y*8-col; s=np.where(col%2==0,1,-1); u=(x*10+s*f*.9)%1; bump=np.sin(np.pi*u)**.7*np.sin(np.pi*np.clip(f,0,1))**.45; g=(x*10+s*f*.9)*6; bump*=.93+.07*np.sin(2*np.pi*g); h=bump*.00020
    return *slopes(h,size),.45+.55*bump
def creases(z,size=.36,n=150):
    r=np.random.default_rng(4); y,x=np.mgrid[0:z,0:z]*size/z; h=np.zeros((z,z)); w=lambda d:(d+size/2)%size-size/2
    for _ in range(n):
        cx,cy=r.uniform(0,size,2); a=r.uniform(0,np.pi); L=r.uniform(.010,.045); b=r.normal(0,9); dx,dy=w(x-cx),w(y-cy); u=dx*np.cos(a)+dy*np.sin(a); v=-dx*np.sin(a)+dy*np.cos(a)-b*u*u; m=np.exp(-(u/L)**4)*r.uniform(.4,1); t=r.uniform(.0009,.0022); h+=m*(-np.exp(-(v/t)**2)*.00030+np.exp(-((v-t*2.2)/(t*2))**2)*.00016+np.exp(-((v+t*2.2)/(t*2))**2)*.00014)
    from numpy.fft import fft2,ifft2,fftfreq
    k=np.hypot(*np.meshgrid(fftfreq(z),fftfreq(z)))*z; q=np.real(ifft2(fft2(r.normal(size=(z,z)))*np.exp(-((k-9)/5)**2))); h+=q/q.std()*.00016; return *slopes(h,size),np.clip(.75+h/.0008,0,1)
S=[scan('leather_red_02',Z),scan('velour_velvet',Z),scan('dirty_carpet',H),webbing(H),creases(H)]; A=np.zeros((Z*3,Z*3),'u1'); at=[(0,0,Z),(Z,0,Z),(2*Z,0,H),(2*Z,3*H,H),(2*Z+H,0,H)]; g=[]
for (nx,ny,s),(y,x,z) in zip(S,at):
    k=np.percentile(np.abs(np.stack([nx,ny])),99.7); g.append(round(float(k),4)); lo,hi=np.percentile(s,[1,99]); s=np.clip((s-lo)/(hi-lo+1e-6),0,1)
    for i,a in enumerate((nx/k*.5+.5,ny/k*.5+.5,s)): A[y:y+z,x+i*z:x+(i+1)*z]=np.clip(np.round(a*255),0,255)
Image.fromarray(A).save(out,quality=int(sys.argv[4]) if len(sys.argv)>4 else 80,method=6); import os; print('slopes',g,os.path.getsize(out))
