// Offline only: bake local paper-to-paper occlusion once; no BVH ships in the app.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { transpileModule, ModuleKind, ScriptTarget } from 'typescript';
import * as THREE from 'three';
import { MeshBVH, CENTER } from 'three-mesh-bvh';
const root = new URL('../', import.meta.url);
mkdirSync(new URL('artifacts/',root),{recursive:true});
const compiled = transpileModule(readFileSync(new URL('src/paper-geometry.ts',root),'utf8'),{compilerOptions:{module:ModuleKind.ESNext,target:ScriptTarget.ES2022}}).outputText;
writeFileSync(new URL('artifacts/bake-paper-geometry.mjs',root),compiled);
const { PaperGeometry, poseGeometry } = await import(new URL('artifacts/bake-paper-geometry.mjs',root));
const manifest=JSON.parse(readFileSync(new URL('public/geometry/pages.json',root)));
const binary=readFileSync(new URL('public/geometry/pages.bin',root));
const noise=readFileSync(new URL('public/textures/ocean-displace-128.bin',root));
const pages=new PaperGeometry(manifest,binary.buffer.slice(binary.byteOffset,binary.byteOffset+binary.byteLength));
const geometry=poseGeometry(pages,noise);
const bvh=new MeshBVH(geometry,{strategy:CENTER,targetLeafSize:6});
const positions=geometry.getAttribute('position'),normals=geometry.getAttribute('normal');
const samples=24, radius=0.75;
const ao=new Float32Array(positions.count);
const normal=new THREE.Vector3(), tangent=new THREE.Vector3(), bitangent=new THREE.Vector3(), point=new THREE.Vector3(), direction=new THREE.Vector3(), origin=new THREE.Vector3();
const ray=new THREE.Ray();
for(let i=0;i<positions.count;i++){
  point.fromBufferAttribute(positions,i);normal.fromBufferAttribute(normals,i).normalize();
  tangent.crossVectors(Math.abs(normal.y)<0.95?new THREE.Vector3(0,1,0):new THREE.Vector3(1,0,0),normal).normalize();
  bitangent.crossVectors(normal,tangent);
  origin.copy(point).addScaledVector(normal,0.006);
  let covered=0;
  for(let j=0;j<samples;j++){
    const phi=j*2.3999632297;
    const r=Math.sqrt((j+0.5)/samples),h=Math.sqrt(1-r*r);
    direction.copy(tangent).multiplyScalar(Math.cos(phi)*r).addScaledVector(bitangent,Math.sin(phi)*r).addScaledVector(normal,h);
    ray.set(origin,direction);
    const hit=bvh.raycastFirst(ray,THREE.DoubleSide,0,radius);
    if(hit)covered+=Math.pow(1-hit.distance/radius,1.5);
  }
  ao[i]=Math.max(0.28,1-covered/samples*0.86);
}
const bytes=Buffer.from(ao.buffer);
writeFileSync(new URL('public/geometry/paper-ao.bin',root),bytes);
writeFileSync(new URL('public/geometry/paper-ao.json',root),JSON.stringify({vertexCount:ao.length,samples,radius,format:'Float32 per original vertex',sourceGeometry:manifest.sha256,sha256:createHash('sha256').update(bytes).digest('hex'),minimum:Math.min(...ao),maximum:Math.max(...ao)},null,2)+'\n');
console.log('Baked ambient occlusion for',ao.length,'vertices; range',Math.min(...ao),Math.max(...ao));
geometry.dispose();pages.dispose();
