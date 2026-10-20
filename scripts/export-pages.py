"""Export the actual Main/Ocean Floor sheets without modifying the source blend.
Run Blender --background --factory-startup --disable-autoexec SOURCE --python scripts/export-pages.py.
"""
import bpy, json, pathlib, struct, math, hashlib
from mathutils import Vector
root=pathlib.Path(__file__).resolve().parents[1]
out=root/'public'/'geometry';out.mkdir(parents=True,exist_ok=True)
scene=bpy.data.scenes['Main'];camera=scene.camera
collection=bpy.data.collections['Ocean Floor']
right=Vector((camera.matrix_world[0][0],camera.matrix_world[1][0],0)).normalized()
back=Vector((camera.matrix_world[0][2],camera.matrix_world[1][2],0)).normalized()
scale=2.5;eye=1.6;yshift=eye-camera.matrix_world.translation.z*scale
origin=camera.matrix_world.translation

def world_point(p):
 d=p-origin
 return (d.dot(right)*scale,p.z*scale+yshift,d.dot(back)*scale+4)
def world_vector(v):return (v.dot(right)*scale,v.z*scale,v.dot(back)*scale)
positions=[];normals=[];coords=[];directions=[];uvs=[];styles=[];indices=[];pages=[]
for o in sorted(collection.all_objects,key=lambda x:x.name):
 if o.type!='MESH' or o.hide_render:continue
 mesh=o.data;mesh.calc_loop_triangles()
 modifier=next((m for m in o.modifiers if m.type=='DISPLACE'),None)
 controller=modifier.texture_coords_object if modifier else None
 inv=controller.matrix_world.inverted() if controller else None
 strength=modifier.strength if modifier else 0
 mid=modifier.mid_level if modifier else 0.5
 uv=mesh.uv_layers.active
 first=len(positions)//3;start=len(indices)
 mapping={}
 # Preserve actual page geometry, including authored curls, UVs and per-page transforms.
 for tri in mesh.loop_triangles:
  for loop_id in tri.loops:
   loop=mesh.loops[loop_id];vert=mesh.vertices[loop.vertex_index]
   t=tuple(uv.data[loop_id].uv) if uv else (0,0)
   key=(loop.vertex_index,round(t[0],7),round(t[1],7))
   if key not in mapping:
    idx=len(positions)//3;mapping[key]=idx
    p=o.matrix_world@vert.co
    disp=o.matrix_world.to_3x3()@vert.normal*strength
    # Store the rest surface with the original modifier midlevel already removed.
    base=p-disp*mid
    positions.extend(world_point(base));directions.extend(world_vector(disp))
    q=inv@p if inv else Vector((0,0,0));coords.extend(q)
    n=o.matrix_world.to_3x3().inverted().transposed()@vert.normal
    nn=Vector(world_vector(n)).normalized();normals.extend(nn)
    uvs.extend(t)
    # Original material uses Object Info Random to choose between the two scans.
    style=(int(hashlib.sha256(o.name.encode()).hexdigest()[:8],16)%1000)/1000
    styles.append(style)
   indices.append(mapping[key])
 pages.append({'name':o.name,'firstVertex':first,'vertexCount':len(positions)//3-first,'firstIndex':start,'indexCount':len(indices)-start,'sourceVertices':len(mesh.vertices),'sourcePolygons':len(mesh.polygons),'strength':strength,'midLevel':mid,'fill':modifier is None})
fields=[('position',positions,3),('normal',normals,3),('noiseCoord',coords,3),('displacement',directions,3),('uv',uvs,2),('style',styles,1)]
buf=bytearray();attrs={}
for name,data,itemsize in fields:
 attrs[name]={'offset':len(buf),'count':len(data)//itemsize,'itemSize':itemsize}
 buf.extend(struct.pack('<'+str(len(data))+'f',*data))
indexoff=len(buf);buf.extend(struct.pack('<'+str(len(indices))+'I',*indices))
(out/'pages.bin').write_bytes(buf)
meta={'sourceFile':pathlib.Path(bpy.data.filepath).name,'scene':scene.name,'collection':collection.name,'pageCount':len(pages),'vertexCount':len(positions)//3,'triangleCount':len(indices)//3,'scale':scale,'eyeHeight':eye,'pitch':-math.asin(camera.matrix_world[2][2]),'attributes':attrs,'index':{'offset':indexoff,'count':len(indices)},'sha256':hashlib.sha256(buf).hexdigest(),'pages':pages}
(out/'pages.json').write_text(json.dumps(meta,indent=2)+'\n')
for name,target in [('Point List Two Column.png','original-point-list.png'),('Blank.png','original-blank.png')]:
 im=bpy.data.images.get(name)
 if im and im.packed_file:
  p=root/'artifacts'/'source'/target;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(im.packed_file.data)
print('EXPORTED',len(pages),'pages',meta['vertexCount'],'vertices',meta['triangleCount'],'triangles',len(buf),'bytes',flush=True)
