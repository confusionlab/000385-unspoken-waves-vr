import * as THREE from 'three';
import { MeshBVH, MeshBVHUniformStruct, FloatVertexAttributeTexture, CENTER } from 'three-mesh-bvh';

export interface PaperManifest {
  pageCount: number;
  vertexCount: number;
  triangleCount: number;
  pitch: number;
  eyeHeight: number;
  attributes: Record<string, { offset: number; count: number; itemSize: number }>;
  index: { offset: number; count: number };
  pages: { name: string; firstVertex: number; vertexCount: number }[];
}

/** Actual disconnected Blender sheets, batched for the GPU without welding pages. */
export class PaperGeometry {
  readonly geometry = new THREE.BufferGeometry();
  readonly bvh: MeshBVH;
  readonly uniform = new MeshBVHUniformStruct();
  readonly normalTexture = new FloatVertexAttributeTexture();
  readonly uvTexture = new FloatVertexAttributeTexture();
  readonly styleTexture = new FloatVertexAttributeTexture();
  readonly base: Float32Array;
  readonly noiseCoords: Float32Array;
  readonly displacement: Float32Array;
  readonly position: THREE.BufferAttribute;
  updates = 0;
  updateMs = 0;
  lastTime = -1;
  lastSwell = -1;
  private data: Uint8Array;
  private boundsData: Float32Array;

  constructor(readonly manifest: PaperManifest, binary: ArrayBuffer, noise: Uint8Array) {
    this.data = noise;
    const attribute = (name: string) => {
      const field = manifest.attributes[name];
      return new Float32Array(binary, field.offset, field.count * field.itemSize);
    };
    this.base = attribute('position');
    this.noiseCoords = attribute('noiseCoord');
    this.displacement = attribute('displacement');
    this.position = new THREE.BufferAttribute(this.base.slice(), 3);
    this.geometry.setAttribute('position', this.position);
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(attribute('normal').slice(), 3));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(attribute('uv'), 2));
    this.geometry.setAttribute('style', new THREE.BufferAttribute(attribute('style'), 1));
    this.geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(binary, manifest.index.offset, manifest.index.count), 1));
    this.deform(0, 1);
    this.bvh = new MeshBVH(this.geometry, { strategy: CENTER, targetLeafSize: 6 });
    this.uniform.updateFrom(this.bvh);
    this.boundsData = new Float32Array(MeshBVH.serialize(this.bvh, {cloneBuffers:false}).roots[0]);
    this.lastTime = 0; this.lastSwell = 1;
    this.normalTexture.updateFrom(this.geometry.getAttribute('normal') as THREE.BufferAttribute);
    this.uvTexture.updateFrom(this.geometry.getAttribute('uv') as THREE.BufferAttribute);
    this.styleTexture.updateFrom(this.geometry.getAttribute('style') as THREE.BufferAttribute);
  }

  private sample(x: number, y: number, z: number) {
    // Same half-texel convention and repeat wrapping as the original volume texture.
    x = x * 4 - 0.5; y = y * 4 - 0.5; z = z * 4 - 0.5;
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    const fx = x - ix, fy = y - iy, fz = z - iz;
    const x0 = ix & 127, x1 = (ix + 1) & 127;
    const y0 = (iy & 127) * 128, y1 = ((iy + 1) & 127) * 128;
    const z0 = (iz & 127) * 16384, z1 = ((iz + 1) & 127) * 16384;
    const d = this.data;
    const a = d[x0+y0+z0]*(1-fx) + d[x1+y0+z0]*fx;
    const b = d[x0+y1+z0]*(1-fx) + d[x1+y1+z0]*fx;
    const c = d[x0+y0+z1]*(1-fx) + d[x1+y0+z1]*fx;
    const e = d[x0+y1+z1]*(1-fx) + d[x1+y1+z1]*fx;
    return ((a*(1-fy)+b*fy)*(1-fz) + (c*(1-fy)+e*fy)*fz) / 255;
  }

  private deform(time: number, swell: number) {
    const points = this.position.array as Float32Array;
    for (let i = 0; i < points.length; i += 3) {
      const n = this.sample(this.noiseCoords[i] + time * 0.055, this.noiseCoords[i+1] - time * 0.08, this.noiseCoords[i+2] + time * 0.13);
      for (let k = 0; k < 3; k++) {
        // Keep the authored paper curls and offsets; only animate its Displace modifier.
        points[i+k] = this.base[i+k] + this.displacement[i+k] * (n * swell + 0.6637010574 * (1-swell));
      }
    }
    this.position.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }

  update(time: number, swell: number, force = false) {
    if (!force && Math.abs(time-this.lastTime) < 1/24 && swell === this.lastSwell) return;
    const start = performance.now();
    this.deform(time, swell);
    this.bvh.refit();
    // Refit changes bounds and positions, never topology, indices, UVs, or page IDs.
    // Reuse GPU storage instead of destroying/reallocating five textures each tick.
    const packed = this.uniform as MeshBVHUniformStruct & {position: FloatVertexAttributeTexture; bvhBounds: THREE.DataTexture};
    const bounds = packed.bvhBounds.image.data as Float32Array;
    for (let i = 0; i < this.boundsData.length; i += 8) {
      bounds[i] = this.boundsData[i]; bounds[i+1] = this.boundsData[i+1]; bounds[i+2] = this.boundsData[i+2];
      bounds[i+4] = this.boundsData[i+3]; bounds[i+5] = this.boundsData[i+4]; bounds[i+6] = this.boundsData[i+5];
    }
    packed.bvhBounds.needsUpdate = true;
    this.copyVec3Texture(packed.position, this.position.array as Float32Array);
    this.copyVec3Texture(this.normalTexture, this.geometry.getAttribute('normal').array as Float32Array);
    this.lastTime = time; this.lastSwell = swell;
    this.updateMs = performance.now() - start;
    this.updates++;
  }

  private copyVec3Texture(texture: THREE.DataTexture, source: Float32Array) {
    const target = texture.image.data as Float32Array;
    for (let i = 0, j = 0; i < source.length; i += 3, j += 4) {
      target[j] = source[i]; target[j+1] = source[i+1]; target[j+2] = source[i+2];
    }
    texture.needsUpdate = true;
  }

  dispose() {
    this.geometry.dispose(); this.uniform.dispose();
    this.normalTexture.dispose(); this.uvTexture.dispose(); this.styleTexture.dispose();
  }
}
