import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root));

test('original Blender field is complete and unchanged', () => {
  const source = JSON.parse(read('public/wave-source.json'));
  const field = read('public/textures/ocean-displace-128.bin');
  assert.equal(source.noiseBasis, 'BLENDER_ORIGINAL');
  assert.equal(source.noiseDepth, 3);
  assert.equal(source.noiseType, 'SOFT_NOISE');
  assert.ok(Math.abs(source.noiseScale - 4.47) < 0.00001);
  assert.equal(field.length, source.resolution ** 3);
  assert.equal(createHash('sha256').update(field).digest('hex'), '17531aac9ae06570d46b5752cb76cbda57112a9a04c176b90ed009cc3689093b');
});

test('wrapping the baked field does not create a visible height seam', () => {
  const field = read('public/textures/ocean-displace-128.bin');
  const n = 128;
  let inside = 0, seam = 0, count = 0;
  for (let a = 0; a < n; a += 3) for (let b = 0; b < n; b += 3) {
    for (const stride of [1, n, n*n]) {
      const origin = stride === 1 ? n*a+n*n*b : stride === n ? a+n*n*b : a+n*b;
      seam += Math.abs(field[origin] - field[origin + stride*(n-1)]);
      inside += Math.abs(field[origin + stride*63] - field[origin + stride*64]);
      count++;
    }
  }
  assert.ok(seam/count < 12, `mean seam difference: ${seam/count}/255`);
  assert.ok(seam < inside*2, 'periodic boundary is smoother than two ordinary sample steps');
});

test('complete original performance is packaged and fully decodes', () => {
  const path = new URL('public/audio/the-swan-jinyoung-alex.mp3', root).pathname;
  const probe = JSON.parse(execFileSync('ffprobe', ['-v','error','-show_entries','format=duration','-of','json',path], { encoding: 'utf8' }));
  assert.ok(Math.abs(Number(probe.format.duration) - 161.117188) < 0.1);
  const errors = execFileSync('ffmpeg', ['-v','error','-i',path,'-f','null','-'], { encoding: 'utf8', stdio: ['ignore','pipe','pipe'] });
  assert.equal(errors, '');
});

test('all 310 original page meshes retain disconnected geometry and local UVs', () => {
  const manifest = JSON.parse(read('public/geometry/pages.json'));
  const binary = read('public/geometry/pages.bin');
  assert.equal(manifest.pageCount, 310);
  assert.equal(manifest.vertexCount, 37392);
  assert.equal(manifest.triangleCount, 61662);
  assert.equal(createHash('sha256').update(binary).digest('hex'), manifest.sha256);
  const data = new DataView(binary.buffer, binary.byteOffset, binary.byteLength);
  for (const page of manifest.pages) {
    assert.ok(page.vertexCount >= page.sourceVertices, `${page.name} retains its original vertices`);
    for (let i = page.firstIndex; i < page.firstIndex + page.indexCount; i++) {
      const vertex = data.getUint32(manifest.index.offset+i*4,true);
      assert.ok(vertex >= page.firstVertex && vertex < page.firstVertex+page.vertexCount, `${page.name} is not welded to another sheet`);
    }
  }
});

test('baked ambient occlusion matches the original mesh and contains usable soft shading',()=>{
  const metadata=JSON.parse(read('public/geometry/paper-ao.json'));
  const source=JSON.parse(read('public/geometry/pages.json'));
  const bytes=read('public/geometry/paper-ao.bin');
  assert.equal(metadata.sourceGeometry,source.sha256);
  assert.equal(bytes.length,source.vertexCount*4);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),metadata.sha256);
  const values=new Float32Array(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  for(const ao of values)assert.ok(Number.isFinite(ao)&&ao>=0.27&&ao<=1);
  assert.ok(Math.min(...values)<0.6);
  assert.ok(Math.max(...values)>0.95);
});
