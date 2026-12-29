# sh make.sh <detail> <out.glb>: builds every group, joins them and packs the file. PY: a Python with Blender's bpy.
cd "$(dirname "$0")"; W=${W:-/tmp/cab/w_$1}; mkdir -p $W
for g in Door Arm Body Seal WordsL WordsR; do case $g in Words*) q=1;; *) q=$1;; esac; $PY bake.py $g $q $W/$g | grep tris || exit 1; done
$PY - $W <<'P'
import sys,numpy as np
W=sys.argv[1]; o={k:[] for k in 'pncsi'}; n=0
for g,k in (('Body',0),('Door',1),('Arm',3),('WordsL',5),('WordsR',6),('Seal',7)):
    r=lambda e,t,c:np.fromfile(f'{W}/{g}.{e}',t).reshape(-1,c); s=r('s','u1',4).copy(); s[:,3]=round(k/16*255); p=r('p','f4',3)
    o['p'].append(p);o['n'].append(r('n','f4',3));o['c'].append(r('c','u1',4));o['s'].append(s);o['i'].append(r('i','u4',1)+n); n+=len(p)
for k,l in o.items(): np.concatenate(l).tofile(f'{W}/all.{k}')
print('verts',n,'tris',sum(len(i) for i in o['i'])//3)
P
cd ../engine && node pack.mjs $W/all $2
