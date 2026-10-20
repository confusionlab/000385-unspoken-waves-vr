import * as THREE from 'three';
import { PaperGeometry, type PaperManifest } from './paper-geometry';
import { PaperSurface, createPaperLighting } from './paper-surface';
import './style.css';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const status = $('status');
const canvas = $<HTMLCanvasElement>('world');
const begin = $<HTMLButtonElement>('begin');
const vrButton = $<HTMLButtonElement>('enter-vr');
const playButton = $<HTMLButtonElement>('play');
const soundButton = $<HTMLButtonElement>('sound');
const settings = $('settings');
const settingsToggle = $('settings-toggle');
const about = $<HTMLDialogElement>('about');
const volume = $<HTMLInputElement>('volume');
const qualitySelect = $<HTMLSelectElement>('quality');
const audio = new Audio('/audio/the-swan-jinyoung-alex.mp3');
audio.preload = 'metadata';
audio.loop = true;
audio.volume = Number(volume.value);
let started = false;
let playing = true;
let muted = false;
let xrSupported = false;
let sessionPending = false;
let hiddenPaused = false;
let waveTime = 0;
let drift = 1;
let lastTime = 0;
let lastFrameMs = 0;
let frameCount = 0;
let pixelRatio = 1.5;
let keyLight: THREE.DirectionalLight;
let shadowUpdates = 0;
let lastShadowTime = -1;
let lastShadowSwell = -1;
let lastShadowSurface = -1;
let renderer: THREE.WebGLRenderer;
let ready = false;
let disposed = false;
let xrSession: XRSession | null = null;
const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(39, innerWidth / innerHeight, 0.05, 200);
camera.position.set(0, 1.6, 4);
const rig = new THREE.Group();
rig.add(camera);
scene.add(rig);
camera.rotation.order = 'YXZ';
camera.rotation.set(-0.209368, 0, 0);
let yaw = 0;
let pitch = -0.209368;

const uniforms = {
  uSwell: { value: 1 },
  uSurface: { value: 0 },
};

function message(text: string) { status.textContent = text; }
function syncPlayback() {
  playButton.textContent = playing ? 'Pause' : 'Resume';
  playButton.setAttribute('aria-label', playing ? 'Pause experience' : 'Resume experience');
  if (!started || !playing || hiddenPaused) {
    audio.pause();
  } else {
    void audio.play().then(() => {
      if (!playing || hiddenPaused) audio.pause();
      else message('');
    }).catch(() => message('Music could not start. Tap Sound to try again.'));
  }
}
function togglePlayback() {
  playing = !playing;
  syncPlayback();
}
function syncSound() {
  audio.muted = muted;
  soundButton.textContent = muted ? 'Sound off' : 'Sound on';
  soundButton.setAttribute('aria-pressed', String(!muted));
}
function startExperience() {
  started = true;
  playing = true;
  document.body.classList.add('immersed');
  $('intro').inert = true;
  $('toolbar').hidden = false;
  syncPlayback();
}
function showSettings(open: boolean) {
  settings.hidden = !open;
  settingsToggle.setAttribute('aria-expanded', String(open));
}
function setQuality() {
  const quality = qualitySelect.value;
  const ratio = quality === 'high' ? 2 : quality === 'low' ? 1 : 1.5;
  pixelRatio = Math.min(devicePixelRatio,ratio);
  if (!renderer.xr.isPresenting) renderer.setPixelRatio(pixelRatio);
  if (keyLight) {
    const size = quality === 'high' ? 2048 : quality === 'low' ? 1024 : 1536;
    keyLight.shadow.mapSize.set(size,size);
    keyLight.shadow.map?.dispose();
    keyLight.shadow.mapPass?.dispose();
    keyLight.shadow.map=null;
    keyLight.shadow.mapPass=null;
    keyLight.shadow.radius=quality==='low'?3:4;
    keyLight.shadow.blurSamples=quality==='low'?4:8;
    renderer.shadowMap.needsUpdate=true;
  }
}

function reset() {
  $<HTMLInputElement>('swell').value = '1';
  $<HTMLInputElement>('drift').value = '1';
  $('swell-value').textContent = '1.00';
  $('drift-value').textContent = '1.00';
  uniforms.uSwell.value = 1;
  drift = 1;
  uniforms.uSurface.value = 0;
  $<HTMLSelectElement>('surface').value = 'paper';
  yaw = 0; pitch = -0.209368;
}

begin.addEventListener('click', () => {
  startExperience();
  playButton.focus();
});
playButton.addEventListener('click', togglePlayback);
soundButton.addEventListener('click', () => {
  muted = !muted;
  syncSound();
  if (!muted && playing) syncPlayback();
});
volume.addEventListener('input', () => {
  audio.volume = Number(volume.value);
  muted = audio.volume === 0;
  syncSound();
});
settingsToggle.addEventListener('click', () => showSettings(settings.hidden));
$('settings-close').addEventListener('click', () => { showSettings(false); settingsToggle.focus(); });
$('reset').addEventListener('click', reset);
$('home').addEventListener('click', () => {
  started = false;
  document.body.classList.remove('immersed');
  $('intro').inert = false;
  $('toolbar').hidden = true;
  showSettings(false);
  audio.pause();
  begin.focus();
});
$('about-toggle').addEventListener('click', () => about.showModal());
$('about-close').addEventListener('click', () => about.close());
about.addEventListener('click', e => { if (e.target === about) { const r = about.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) about.close(); } });
for (const name of ['swell', 'drift']) {
  $<HTMLInputElement>(name).addEventListener('input', e => {
    const value = Number((e.target as HTMLInputElement).value);
    $(`${name}-value`).textContent = value.toFixed(2);
    if (name === 'swell') uniforms.uSwell.value = value;
    else drift = value;
  });
}
$<HTMLSelectElement>('surface').addEventListener('change', e => {
  uniforms.uSurface.value = ['paper', 'blank', 'water'].indexOf((e.target as HTMLSelectElement).value);
});
qualitySelect.addEventListener('change', setQuality);

let pointer: { id: number; x: number; y: number } | null = null;
canvas.addEventListener('pointerdown', e => {
  if (!ready || renderer.xr.isPresenting) return;
  pointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (!pointer || pointer.id !== e.pointerId) return;
  yaw -= (e.clientX - pointer.x) * 0.003;
  pitch = THREE.MathUtils.clamp(pitch - (e.clientY - pointer.y) * 0.003, -1.2, 0.85);
  pointer.x = e.clientX; pointer.y = e.clientY;
});
function releasePointer() { pointer = null; }
canvas.addEventListener('pointerup', releasePointer);
canvas.addEventListener('pointercancel', releasePointer);
canvas.addEventListener('lostpointercapture', releasePointer);
addEventListener('keydown', e => {
  if (!started || about.open || /INPUT|SELECT|BUTTON/.test((e.target as HTMLElement).tagName)) return;
  if (e.code === 'Space') { e.preventDefault(); togglePlayback(); }
  if (e.key.toLowerCase() === 'm') { muted = !muted; syncSound(); }
  if (e.key === 'ArrowLeft') yaw += 0.08;
  if (e.key === 'ArrowRight') yaw -= 0.08;
  if (e.key === 'ArrowUp') pitch = Math.min(0.85, pitch + 0.05);
  if (e.key === 'ArrowDown') pitch = Math.max(-1.2, pitch - 0.05);
  if (e.key === 'Escape') showSettings(false);
});
function updateVisibility() {
  hiddenPaused = document.hidden || (xrSession !== null && xrSession.visibilityState !== 'visible');
  lastTime = 0;
  if (hiddenPaused) audio.pause();
  else if (started && playing) syncPlayback();
}
document.addEventListener('visibilitychange', updateVisibility);
audio.addEventListener('error', () => message('The soundtrack could not load. You can still explore the waves.'));

async function checkXR() {
  if (!isSecureContext) {
    vrButton.textContent = 'VR needs HTTPS';
    $('vr-note').textContent = 'For VR, open the HTTPS site in your headset browser.';
    return;
  }
  try { xrSupported = !!navigator.xr && await navigator.xr.isSessionSupported('immersive-vr'); }
  catch { xrSupported = false; }
  vrButton.textContent = xrSupported ? 'Enter VR' : 'VR headset required';
  vrButton.disabled = !xrSupported || !ready;
  if (xrSupported) $('vr-note').textContent = 'Headphones recommended · Seated or standing · Trigger to pause';
}
vrButton.addEventListener('click', async () => {
  if (!xrSupported || sessionPending || !ready) return;
  sessionPending = true;
  vrButton.disabled = true;
  let session: XRSession | null = null;
  try {
    // Request inside the user gesture, before awaiting audio or other work.
    const request = navigator.xr!.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
    startExperience();
    session = await request;
    xrSession = session;
    session.addEventListener('visibilitychange', updateVisibility);
    session.addEventListener('end', endXR, { once: true });
    renderer.xr.setReferenceSpaceType('local-floor');
    renderer.xr.setFramebufferScaleFactor(1.0);
    renderer.xr.setFoveation(1);
    rig.position.set(0, 0, 4);
    camera.position.set(0, 0, 0);
    camera.rotation.set(0, 0, 0);
    await renderer.xr.setSession(session);
    document.body.classList.add('xr-active');
    message('');
  } catch (error) {
    if (session) await session.end().catch(() => {});
    endXR();
    message(`VR could not start: ${error instanceof Error ? error.message : 'session unavailable'}. You can explore on screen.`);
  } finally {
    sessionPending = false;
    vrButton.disabled = !xrSupported;
  }
});
function endXR() {
  xrSession?.removeEventListener('visibilitychange', updateVisibility);
  xrSession = null;
  document.body.classList.remove('xr-active');
  rig.position.set(0, 0, 0);
  camera.position.set(0, 1.6, 4);
  camera.rotation.set(pitch, yaw, 0);
  hiddenPaused = document.hidden;
  lastTime = 0;
  if (renderer) { setQuality(); resize(); }
  syncPlayback();
}
function resize() {
  if (!renderer || renderer.xr.isPresenting) return;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);

async function init() {
  begin.disabled = true;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.xr.enabled = true;
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=0.95;
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.VSMShadowMap;
    renderer.shadowMap.autoUpdate=false;
    keyLight=createPaperLighting(scene);
    renderer.debug.onShaderError = (_gl, _program, vertex, fragment) => {
      console.error('Wave shader compile failed', _gl.getShaderInfoLog(vertex), _gl.getShaderInfoLog(fragment));
      message('The wave renderer could not compile on this device.');
    };
    const [response, paper, pointList, blank, manifestResponse, pagesResponse, aoResponse] = await Promise.all([
      fetch('/textures/ocean-displace-128.bin'),
      new THREE.TextureLoader().loadAsync('/textures/handwriting.webp'),
      new THREE.TextureLoader().loadAsync('/textures/point-list.webp'),
      new THREE.TextureLoader().loadAsync('/textures/blank.webp'),
      fetch('/geometry/pages.json'),
      fetch('/geometry/pages.bin'),
      fetch('/geometry/paper-ao.bin'),
    ]);
    if (!response.ok) throw new Error('Original wave data could not load');
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength !== 128 ** 3) throw new Error('Original wave data is incomplete');
    for(const texture of [paper,pointList,blank]) {
      texture.colorSpace=THREE.SRGBColorSpace;
      texture.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());
    }
    if (!manifestResponse.ok || !pagesResponse.ok || !aoResponse.ok) throw new Error('Original paper assets could not load');
    const manifest = await manifestResponse.json() as PaperManifest;
    const aoBuffer=await aoResponse.arrayBuffer();
    if (aoBuffer.byteLength!==manifest.vertexCount*4) throw new Error('Paper ambient occlusion data is incomplete');
    const pages = new PaperGeometry(manifest, await pagesResponse.arrayBuffer(), new Float32Array(aoBuffer));
    const surface=new PaperSurface(pages,bytes,paper,pointList,blank);
    scene.add(surface.mesh);
    for (let index = 0; index < 2; index++) {
      const controller = renderer.xr.getController(index);
      controller.addEventListener('selectstart', togglePlayback);
      controller.addEventListener('squeezestart', () => { muted = !muted; syncSound(); });
      rig.add(controller);
    }
    setQuality(); resize();
    canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault(); audio.pause();
      renderer.setAnimationLoop(null);
      message('Graphics connection interrupted. Reload to return to the waves.');
    });
    ready = true;
    begin.disabled = false;
    message('');
    renderer.setAnimationLoop((time: number) => {
      const rawDelta = lastTime ? (time - lastTime) / 1000 : 0;
      const delta = Math.min(rawDelta, 0.25);
      lastTime = time;
      if (!hiddenPaused && playing && (!prefersReducedMotion || started)) waveTime += delta * drift;
      surface.update(waveTime,uniforms.uSwell.value,uniforms.uSurface.value);
      if (Math.abs(waveTime-lastShadowTime)>1/30 || lastShadowSwell!==uniforms.uSwell.value || lastShadowSurface!==uniforms.uSurface.value) {
        renderer.shadowMap.needsUpdate=true;
        lastShadowTime=waveTime; lastShadowSwell=uniforms.uSwell.value; lastShadowSurface=uniforms.uSurface.value;
        shadowUpdates++;
      }
      if (!renderer.xr.isPresenting) {
        camera.rotation.y = THREE.MathUtils.damp(camera.rotation.y, yaw, 9, delta);
        camera.rotation.x = THREE.MathUtils.damp(camera.rotation.x, pitch, 9, delta);
      }
      renderer.render(scene, camera);
      lastFrameMs = rawDelta * 1000;
      frameCount++;
      if (frameCount % 20 === 0) canvas.dataset.diagnostics = JSON.stringify({pages:manifest.pageCount,triangles:manifest.triangleCount,pipeline:'raster',cpuGeometryUpdates:0,shadowUpdates,frameMs:lastFrameMs,ratio:pixelRatio,time:waveTime,playing,audioTime:audio.currentTime,audioDuration:audio.duration,audioPaused:audio.paused});
    });
    // Read-only diagnostics for browser QA; no simulated capability claims.
    Object.defineProperty(window, '__waves', { value: {
      get state() { return { ready, started, playing, muted, waveTime, drift, swell: uniforms.uSwell.value, surface: uniforms.uSurface.value, xrSupported, xrPresenting: renderer.xr.isPresenting, frameCount, lastFrameMs, audioTime: audio.currentTime, audioPaused: audio.paused, audioReadyState: audio.readyState, audioDuration: audio.duration, volume: audio.volume, noiseBytes: bytes.byteLength, pageCount: manifest.pageCount, vertices: manifest.vertexCount, triangles: manifest.triangleCount, pipeline: 'raster', cpuGeometryUpdates: 0, drawCalls: renderer.info.render.calls, shadowUpdates, pixelRatio, antialias: renderer.getContextAttributes()?.antialias, shadowSize:keyLight.shadow.mapSize.x, renderSize: renderer.getDrawingBufferSize(new THREE.Vector2()).toArray(), camera: camera.position.toArray() }; },
    }, configurable: true });
    addEventListener('pagehide', (event: PageTransitionEvent) => {
      if (event.persisted || disposed) return;
      disposed = true;
      audio.pause(); renderer.setAnimationLoop(null);
      surface.dispose(); paper.dispose(); pointList.dispose(); blank.dispose(); keyLight.shadow.dispose(); renderer.dispose();
    }, { once: true });
    await checkXR();
  } catch (error) {
    console.error(error);
    message(`The waves could not load: ${error instanceof Error ? error.message : 'WebGL 2 unavailable'}. Please reload in a WebGL 2 browser.`);
    begin.textContent = 'Reload experience';
    begin.disabled = false;
    begin.onclick = () => location.reload();
    vrButton.textContent = 'VR unavailable';
    vrButton.disabled = true;
  }
}
void init();
