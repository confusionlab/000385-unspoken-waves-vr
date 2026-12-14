import * as THREE from 'three';
const displacementGLSL = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uWaveNoise;
uniform float uWaveTime;
uniform float uSwell;
attribute vec3 noiseCoord;
attribute vec3 paperDisplacement;
attribute float style;
attribute float paperAO;
varying float vPaperStyle;
varying float vPaperAO;
float waveNoise(vec3 q) {
  return texture(uWaveNoise, (q + vec3(uWaveTime*0.055,-uWaveTime*0.08,uWaveTime*0.13))/32.0).r;
}
`;
const samplingGLSL = /* glsl */ `
uniform sampler2D uPointList;
uniform sampler2D uBlank;
uniform int uSurface;
varying float vPaperStyle;
varying float vPaperAO;
`;
/** Ordinary rasterized paper, GPU deformation, baked AO and blurred shadow maps. */
export class PaperSurface {
    pages;
    material;
    depthMaterial;
    mesh;
    noise;
    uniforms;
    constructor(pages, noise, paper, pointList, blank) {
        this.pages = pages;
        this.noise = new THREE.Data3DTexture(noise, 128, 128, 128);
        this.noise.format = THREE.RedFormat;
        this.noise.type = THREE.UnsignedByteType;
        this.noise.minFilter = this.noise.magFilter = THREE.LinearFilter;
        this.noise.wrapS = this.noise.wrapT = this.noise.wrapR = THREE.RepeatWrapping;
        this.noise.unpackAlignment = 1;
        this.noise.needsUpdate = true;
        this.uniforms = {
            uWaveNoise: { value: this.noise }, uWaveTime: { value: 0 }, uSwell: { value: 1 },
            uPointList: { value: pointList }, uBlank: { value: blank }, uSurface: { value: 0 },
        };
        this.material = new THREE.MeshStandardMaterial({
            map: paper, roughness: 0.93, metalness: 0, side: THREE.DoubleSide,
            alphaTest: 0.35, alphaToCoverage: true,
        });
        this.material.shadowSide = THREE.DoubleSide;
        this.depthMaterial = new THREE.MeshDepthMaterial({ map: paper, depthPacking: THREE.RGBADepthPacking, alphaTest: 0.35, side: THREE.DoubleSide });
        const configure = (shader) => {
            Object.assign(shader.uniforms, this.uniforms);
            shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n' + displacementGLSL);
            shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
        float paperDisplace = waveNoise(noiseCoord)*uSwell + 0.6637010574*(1.0-uSwell);
        vec3 transformed = position + paperDisplacement*paperDisplace;
        vPaperStyle=style;
        vPaperAO=paperAO;
      `);
            shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', /* glsl */ `
        #include <beginnormal_vertex>
        // Analytic surface-normal correction from the same displacement field.
        float e=0.08;
        vec3 g=vec3(
          waveNoise(noiseCoord+vec3(e,0,0))-waveNoise(noiseCoord-vec3(e,0,0)),
          waveNoise(noiseCoord+vec3(0,e,0))-waveNoise(noiseCoord-vec3(0,e,0)),
          waveNoise(noiseCoord+vec3(0,0,e))-waveNoise(noiseCoord-vec3(0,0,e))
        )/(2.0*e);
        vec3 gradient=vec3(dot(g.xy,vec2(-0.598981,0.800763)),g.z,dot(g.xy,vec2(0.800763,0.598981)))*(uSwell/2.5);
        objectNormal=normalize(objectNormal-gradient*dot(objectNormal,paperDisplacement)/max(0.3,1.0+dot(gradient,paperDisplacement)));
      `);
            shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + samplingGLSL);
            shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
        #ifdef USE_MAP
          vec4 scan = uSurface==1 ? texture2D(uBlank,vMapUv) :
            (vPaperStyle<0.5 ? texture2D(map,vMapUv) : texture2D(uPointList,vMapUv));
          if(uSurface==2)scan.rgb=vec3(0.035,0.055,0.075);
          diffuseColor *= scan;
        #endif
      `);
            shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', /* glsl */ `
        #include <aomap_fragment>
        float paperOcclusion=mix(1.0,vPaperAO,0.85);
        reflectedLight.indirectDiffuse *= paperOcclusion;
        reflectedLight.indirectSpecular *= paperOcclusion;
      `);
        };
        this.material.onBeforeCompile = configure;
        this.depthMaterial.onBeforeCompile = configure;
        this.material.customProgramCacheKey = () => 'paper-raster-v1';
        this.depthMaterial.customProgramCacheKey = () => 'paper-raster-depth-v1';
        this.mesh = new THREE.Mesh(pages.geometry, this.material);
        this.mesh.castShadow = true;
        this.mesh.receiveShadow = true;
        this.mesh.frustumCulled = false;
        this.mesh.customDepthMaterial = this.depthMaterial;
    }
    update(time, swell, surface) {
        this.uniforms.uWaveTime.value = time;
        this.uniforms.uSwell.value = swell;
        this.uniforms.uSurface.value = surface;
        this.material.roughness = surface === 2 ? 0.26 : 0.93;
        this.material.metalness = surface === 2 ? 0.45 : 0;
    }
    dispose() { this.material.dispose(); this.depthMaterial.dispose(); this.noise.dispose(); this.pages.dispose(); }
}
export function createPaperLighting(scene) {
    scene.background = new THREE.Color('#11171c');
    scene.fog = new THREE.FogExp2('#11171c', 0.008);
    const ambient = new THREE.HemisphereLight('#c8d9ec', '#554636', 1.25);
    scene.add(ambient, new THREE.AmbientLight('#faf1df', 0.22));
    const key = new THREE.DirectionalLight('#ffe6c7', 2.4);
    key.position.set(-12, 22, 12);
    key.target.position.set(0, 0, -7);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -23, right: 23, top: 23, bottom: -23, near: 0.5, far: 85 });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.bias = -0.00004;
    key.shadow.normalBias = 0.012;
    key.shadow.radius = 4;
    key.shadow.blurSamples = 8;
    key.shadow.intensity = 0.82;
    scene.add(key, key.target);
    return key;
}
