import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { transpileModule, ModuleKind, ScriptTarget } from 'typescript';
import * as THREE from 'three';
import { MeshBVHUniformStruct } from 'three-mesh-bvh';

// Exercise the actual runtime deformation/refit class, using Three's independent
// brute-force triangle raycaster as a correctness reference for the moving BVH.
const root = new URL('../', import.meta.url);
mkdirSync(new URL('artifacts/',root),{recursive:true});
const compiled = transpileModule(readFileSync(new URL('src/paper-geometry.ts',root),'utf8'),{compilerOptions:{module:ModuleKind.ESNext,target:ScriptTarget.ES2022}}).outputText;
writeFileSync(new URL('artifacts/test-paper-geometry.mjs',root),compiled);
const { PaperGeometry } = await import(new URL('artifacts/test-paper-geometry.mjs',root));
const manifest = JSON.parse(readFileSync(new URL('public/geometry/pages.json',root)));
const raw = readFileSync(new URL('public/geometry/pages.bin',root));
const bytes = readFileSync(new URL('public/textures/ocean-displace-128.bin',root));
const pages = new PaperGeometry(manifest,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),bytes);

test('motion deforms authored sheets while pause leaves every vertex unchanged', () => {
  const initial = pages.position.array.slice();
  pages.update(0,1);
  assert.equal(pages.updates,0);
  pages.update(3,1);
  assert.notDeepEqual(pages.position.array,initial);
  const frozen=pages.position.array.slice();
  pages.update(3,1);
  assert.deepEqual(pages.position.array,frozen);
});

test('refitted page intersections agree with brute-force triangles after motion', () => {
  const material = new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  const mesh = new THREE.Mesh(pages.geometry,material);
  mesh.updateMatrixWorld();
  for(const time of [0,3,12]){
    pages.update(time,1.4,true);
    for(const [x,z] of [[0,0],[-2,-4],[2,-7]]){
      const ray=new THREE.Ray(new THREE.Vector3(x,8,z),new THREE.Vector3(0,-1,0));
      const actual=pages.bvh.raycastFirst(ray,THREE.DoubleSide);
      const expected=new THREE.Raycaster(ray.origin,ray.direction).intersectObject(mesh)[0];
      assert.equal(Boolean(actual),Boolean(expected));
      if(actual)assert.ok(Math.abs(actual.distance-expected.distance)<1e-5);
    }
    for(const n of pages.geometry.getAttribute('normal').array)assert.ok(Number.isFinite(n));
    const packed=pages.uniform;
    const reference=new MeshBVHUniformStruct();
    reference.updateFrom(pages.bvh);
    assert.deepEqual(packed.bvhBounds.image.data,reference.bvhBounds.image.data);
    reference.dispose();
    const positions=packed.position.image.data;
    assert.equal(positions[0],pages.position.array[0]);
    assert.equal(positions[1],pages.position.array[1]);
  }
  material.dispose(); pages.dispose();
});
