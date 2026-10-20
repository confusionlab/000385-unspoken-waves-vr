import * as THREE from 'three';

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

/** Original sheets stay disconnected, with one shared draw call. */
export class PaperGeometry {
  readonly geometry = new THREE.BufferGeometry();
  readonly base: Float32Array;
  readonly noiseCoords: Float32Array;
  readonly displacement: Float32Array;

  constructor(readonly manifest: PaperManifest, binary: ArrayBuffer, ao?: Float32Array) {
    const attribute = (name: string) => {
      const field = manifest.attributes[name];
      return new Float32Array(binary, field.offset, field.count * field.itemSize);
    };
    this.base = attribute('position');
    this.noiseCoords = attribute('noiseCoord');
    this.displacement = attribute('displacement');
    for (const name of ['position', 'normal', 'uv', 'style']) {
      this.geometry.setAttribute(name, new THREE.BufferAttribute(attribute(name), manifest.attributes[name].itemSize));
    }
    this.geometry.setAttribute('noiseCoord', new THREE.BufferAttribute(this.noiseCoords, 3));
    this.geometry.setAttribute('paperDisplacement', new THREE.BufferAttribute(this.displacement, 3));
    this.geometry.setAttribute('paperAO', new THREE.BufferAttribute(ao ?? new Float32Array(manifest.vertexCount).fill(1), 1));
    this.geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(binary, manifest.index.offset, manifest.index.count), 1));
    this.geometry.computeBoundingSphere();
  }

  dispose() { this.geometry.dispose(); }
}

/** Reference sampler used by offline AO baking and tests, never the animation loop. */
export function sampleNoise(data: Uint8Array, x: number, y: number, z: number) {
  x = x * 4 - 0.5; y = y * 4 - 0.5; z = z * 4 - 0.5;
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const x0 = ix & 127, x1 = (ix + 1) & 127;
  const y0 = (iy & 127) * 128, y1 = ((iy + 1) & 127) * 128;
  const z0 = (iz & 127) * 16384, z1 = ((iz + 1) & 127) * 16384;
  const a = data[x0+y0+z0]*(1-fx) + data[x1+y0+z0]*fx;
  const b = data[x0+y1+z0]*(1-fx) + data[x1+y1+z0]*fx;
  const c = data[x0+y0+z1]*(1-fx) + data[x1+y0+z1]*fx;
  const e = data[x0+y1+z1]*(1-fx) + data[x1+y1+z1]*fx;
  return ((a*(1-fy)+b*fy)*(1-fz) + (c*(1-fy)+e*fy)*fz) / 255;
}

export function poseGeometry(pages: PaperGeometry, noise: Uint8Array, time = 0, swell = 1) {
  const geometry = pages.geometry.clone();
  const positions = geometry.getAttribute('position').array as Float32Array;
  for (let i = 0; i < positions.length; i += 3) {
    const n = sampleNoise(noise, pages.noiseCoords[i]+time*0.055, pages.noiseCoords[i+1]-time*0.08, pages.noiseCoords[i+2]+time*0.13);
    for (let k = 0; k < 3; k++) positions[i+k] = pages.base[i+k] + pages.displacement[i+k]*(n*swell+0.6637010574*(1-swell));
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}
