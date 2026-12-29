# sh make.sh <detail> <folder>: builds the trim, works out its light and packs it: trim.glb, and air.bin for the light in between. PY: a Python with Blender's bpy.
cd "$(dirname "$0")"; W=${W:-/tmp/cab/w_$1}; mkdir -p $W $2
$PY bake.py $1 $W/all | grep -v '|' && node pack.mjs $W/all $2/trim.glb && cp $W/all.air $2/air.bin
