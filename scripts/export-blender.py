"""Run with Blender --background --factory-startup --disable-autoexec <source.blend> --python scripts/export-blender.py.
Reads only the original; writes sampled noise and provenance into this checkout.
"""
import bpy, json, math, pathlib, struct
from mathutils import Vector
root=pathlib.Path(__file__).resolve().parents[1]
output=root/'public'/'textures';output.mkdir(parents=True,exist_ok=True)
texture=bpy.data.textures.get('Ocean Displace')
if texture is None:raise RuntimeError('Original Ocean Displace texture not found')
size=128; span=32.0
# Samples are baked from Blender's own legacy Clouds evaluator, not substituted GLSL noise.
# Axis order: texture X = Blender X, texture Y = Blender Y, texture Z = animated Z.
# Crossfade opposite edges to make an infinite, seam-free wrapping field.
data=bytearray(size**3)
for z in range(size):
 for y in range(size):
  for x in range(size):
   p=Vector(((x+.5)/size*span,(y+.5)/size*span,(z+.5)/size*span))
   # Blender Original noise is periodic at 256 noise cells; the small browser
   # volume uses a smooth periodization blend over the last quarter of each axis.
   axes=[]
   for a in p:
    t=max(0.0,min(1.0,(a/span-.75)*4));t=t*t*(3-2*t)
    axes.append([(a,1-t),(a-span,t)] if t else [(a,1)])
   v=0.0
   for px,wx in axes[0]:
    for py,wy in axes[1]:
     for pz,wz in axes[2]:v+=texture.evaluate((px,py,pz))[3]*wx*wy*wz
   data[x+size*(y+size*z)]=round(max(0,min(1,v))*255)
(output/'ocean-displace-128.bin').write_bytes(data)
meta={'sourceFile':pathlib.Path(bpy.data.filepath).name,'texture':texture.name,'type':texture.type,'noiseBasis':texture.noise_basis,'noiseType':texture.noise_type,'noiseScale':texture.noise_scale,'noiseDepth':texture.noise_depth,'resolution':size,'span':span,'format':'R8, X fastest, Blender XYZ mapped to world XZ + evolving time','periodization':'Smooth opposite-edge crossfade in final quarter of each axis','strength':1.3566999435424805,'midLevel':0.663701057434082,'worldScale':2.5,'controls':[]}
for o in bpy.data.objects:
 if o.name.startswith('Ocean_Floor_Wave_Control'):
  meta['controls'].append({'name':o.name,'location':list(o.location),'scale':list(o.scale)})
(root/'public'/'wave-source.json').write_text(json.dumps(meta,indent=2)+'\n')
print('Exported original noise:',len(data),'bytes',flush=True)
for im in bpy.data.images:
 if 'Long Cursive' in im.name and im.packed_file:
  path=root/'artifacts'/'source'/'original-handwriting.png';path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(im.packed_file.data);print('Exported packed handwriting',im.name,flush=True);break
