import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { transpileModule, ModuleKind, ScriptTarget } from 'typescript';
import * as THREE from 'three';
const root = new URL('../',import.meta.url);
mkdirSync(new URL('artifacts/',root),{recursive:true});
for (const name of ['paper-geometry','paper-surface']) {
  let compiled=transpileModule(readFileSync(new URL(`src/${name}.ts`,root),'utf8'),{compilerOptions:{module:ModuleKind.ESNext,target:ScriptTarget.ES2022}}).outputText;
  compiled=compiled.replace("'./paper-geometry'","'./test-paper-geometry.mjs'");
  writeFileSync(new URL(`artifacts/test-${name}.mjs`,root),compiled);
}
const {PaperGeometry,poseGeometry}=await import(new URL('artifacts/test-paper-geometry.mjs',root));
const {PaperSurface}=await import(new URL('artifacts/test-paper-surface.mjs',root));
const manifest=JSON.parse(readFileSync(new URL('public/geometry/pages.json',root)));
const raw=readFileSync(new URL('public/geometry/pages.bin',root));
const noise=readFileSync(new URL('public/textures/ocean-displace-128.bin',root));
const aoRaw=readFileSync(new URL('public/geometry/paper-ao.bin',root));
const ao=new Float32Array(aoRaw.buffer.slice(aoRaw.byteOffset,aoRaw.byteOffset+aoRaw.byteLength));
const pages=new PaperGeometry(manifest,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),ao);
const textures=[new THREE.Texture(),new THREE.Texture(),new THREE.Texture()];
const surface=new PaperSurface(pages,noise,...textures);

test('the animation updates GPU uniforms without rewriting any original vertices',()=>{
  const positions=pages.geometry.getAttribute('position');
  const before=positions.array.slice(),version=positions.version;
  for(let i=0;i<100;i++)surface.update(i/60,1.2,0);
  assert.deepEqual(positions.array,before);
  assert.equal(positions.version,version);
  assert.equal(surface.uniforms.uWaveTime.value,99/60);
  assert.equal(surface.uniforms.uSwell.value,1.2);
  const first=poseGeometry(pages,noise,0,1),later=poseGeometry(pages,noise,3,1);
  assert.notDeepEqual(first.getAttribute('position').array,later.getAttribute('position').array);
  first.dispose();later.dispose();
});

test('visible and shadow shaders share the same animated displacement and paper cutouts',()=>{
  const view={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
  const shadow={uniforms:{},vertexShader:THREE.ShaderLib.depth.vertexShader,fragmentShader:THREE.ShaderLib.depth.fragmentShader};
  surface.material.onBeforeCompile(view,null);
  surface.depthMaterial.onBeforeCompile(shadow,null);
  for(const key of ['uWaveNoise','uWaveTime','uSwell','uSurface'])assert.equal(view.uniforms[key],shadow.uniforms[key]);
  assert.match(view.vertexShader,/position \+ paperDisplacement\*paperDisplace/);
  assert.match(shadow.vertexShader,/position \+ paperDisplacement\*paperDisplace/);
  assert.match(view.fragmentShader,/uPointList,vMapUv/);
  assert.match(shadow.fragmentShader,/uPointList,vMapUv/);
  assert.equal(surface.mesh.customDepthMaterial,surface.depthMaterial);
  surface.update(7,1.4,1);
  assert.equal(view.uniforms.uWaveTime.value,7);
  assert.equal(shadow.uniforms.uSwell.value,1.4);
  assert.equal(shadow.uniforms.uSurface.value,1);
  surface.dispose();for(const texture of textures)texture.dispose();
});
