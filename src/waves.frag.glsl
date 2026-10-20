precision highp float;
precision highp sampler3D;
uniform sampler3D uNoise;
uniform sampler2D uPaper;
uniform float uTime;
uniform float uSwell;
uniform int uSurface;
uniform int uSteps;
uniform int uShadowSteps;
uniform float uXR;
uniform float uIntro;
in vec3 vRay;
in vec3 vOrigin;
in vec2 vUv;
out vec4 fragColor;
const float FAR = 90.0;
const vec3 LIGHT = vec3(16.0, 7.2, -27.0);

// Blender's Ocean Displace: Clouds, Blender Original, soft noise, depth 3,
// scale 4.47. The volume is evaluated in Blender, preserving its noise basis.
float heightAt(vec2 p) {
  vec3 q = vec3(p.x / 2.5, p.y / 2.5, uTime * 0.13);
  q.xy += vec2(uTime * 0.055, -uTime * 0.08);
  float n = texture(uNoise, (q + vec3(5.0, 8.0, 4.0)) / 32.0).r;
  return (n - 0.6637010574) * 1.3566999435 * 2.5 * uSwell;
}
float tower(vec3 p) {
  vec3 q = p - vec3(16.0, -0.45, -27.0);
  float radius = mix(0.72, 0.44, clamp(q.y / 7.0, 0.0, 1.0));
  float body = max(length(q.xz) - radius, max(-q.y, q.y - 7.0));
  float roof = max(length(q.xz) - (0.85 - (q.y - 7.8) * 0.9), max(7.8-q.y,q.y-8.65));
  return min(body, roof);
}
vec2 sceneDistance(vec3 p) {
  float wave = (p.y - heightAt(p.xz)) * 0.55;
  float structure = tower(p);
  return wave < structure ? vec2(wave, 0.0) : vec2(structure, 1.0);
}
vec2 trace(vec3 ro, vec3 rd, int steps) {
  float t = 0.03;
  if (ro.y > 9.0 && rd.y < -0.001) t = max(t, (9.0-ro.y)/rd.y);
  for (int i=0; i<180; i++) {
    if (i >= steps || t > FAR) break;
    vec2 d = sceneDistance(ro + rd*t);
    if (d.x < 0.004 + t*0.0012) return vec2(t,d.y);
    t += max(0.012,d.x*0.82);
  }
  return vec2(-1.0,0.0);
}
vec3 normalAt(vec3 p, float material) {
  float e=0.025;
  if (material < 0.5) return normalize(vec3(heightAt(p.xz-vec2(e,0))-heightAt(p.xz+vec2(e,0)),2.0*e,heightAt(p.xz-vec2(0,e))-heightAt(p.xz+vec2(0,e))));
  return normalize(vec3(tower(p+vec3(e,0,0))-tower(p-vec3(e,0,0)),tower(p+vec3(0,e,0))-tower(p-vec3(0,e,0)),tower(p+vec3(0,0,e))-tower(p-vec3(0,0,e))));
}
float shadowAt(vec3 p, vec3 lightDir, float lightDistance) {
  float visibility=1.0;
  float t=0.09;
  for(int i=0;i<48;i++) {
    if(i>=uShadowSteps || t>lightDistance)break;
    float h=sceneDistance(p+lightDir*t).x;
    if(h<0.003)return 0.12;
    visibility=min(visibility,10.0*h/t);
    t+=clamp(h,0.08,1.6);
  }
  return clamp(visibility,0.12,1.0);
}
vec3 sky(vec3 rd) {
  float horizon=exp(-abs(rd.y)*7.0);
  vec3 color=mix(vec3(0.003,0.007,0.012),vec3(0.022,0.035,0.048),horizon);
  color+=vec3(0.025,0.022,0.016)*pow(max(0.0,dot(rd,normalize(LIGHT))),24.0);
  return color;
}
vec3 paperAt(vec3 p, float material) {
  vec2 uv=p.xz*0.125;
  if(material>0.5) uv=vec2(atan(p.z+27.0,p.x-16.0)/6.283,p.y*0.2);
  // Alternate page orientation and offsets while retaining the actual ink scan.
  vec2 page=floor(uv);
  vec2 local=fract(uv);
  float turn=mod(page.x+page.y,2.0);
  local=mix(local,vec2(1.0-local.y,local.x),turn);
  vec4 scan=texture(uPaper,local);
  vec3 paper=mix(vec3(0.74,0.69,0.56),scan.rgb,scan.a);
  float edge=smoothstep(0.0,0.009,min(min(local.x,local.y),min(1.0-local.x,1.0-local.y)));
  paper*=mix(0.58,1.0,edge);
  if(uSurface==1)paper=vec3(0.72,0.69,0.60);
  if(uSurface==2 && material<0.5)paper=vec3(0.028,0.048,0.065);
  return paper;
}
vec3 illuminate(vec3 p,vec3 n,vec3 rd,float material,bool bounce) {
  vec3 toLight=LIGHT-p;
  float lightDistance=length(toLight);
  vec3 ld=toLight/lightDistance;
  float shade=shadowAt(p+n*0.055,ld,lightDistance);
  float diffuse=max(0.0,dot(n,ld));
  float falloff=180.0/(35.0+lightDistance*lightDistance);
  vec3 albedo=paperAt(p,material);
  vec3 ambient=vec3(0.020,0.034,0.052)*(0.5+0.5*n.y);
  vec3 color=albedo*(ambient + vec3(3.8,2.95,1.8)*diffuse*shade*falloff);
  vec3 halfVector=normalize(ld-rd);
  float specular=pow(max(dot(n,halfVector),0.0),uSurface==2?160.0:28.0);
  color+=vec3(1.0,0.82,0.55)*specular*shade*falloff*(uSurface==2?3.0:0.16);
  if(bounce){
    vec3 reflected=reflect(rd,n);
    vec2 secondary=trace(p+n*0.065,reflected,32);
    vec3 reflection=sky(reflected);
    if(secondary.x>0.0){
      vec3 b=p+n*0.065+reflected*secondary.x;
      vec3 bn=normalAt(b,secondary.y);
      reflection=paperAt(b,secondary.y)*(vec3(0.08,0.12,0.16)+vec3(0.30,0.24,0.15)*max(0.0,dot(bn,normalize(LIGHT-b))));
    }
    float fresnel=0.035+0.965*pow(1.0-max(0.0,dot(n,-rd)),5.0);
    color=mix(color,reflection, uSurface==2 ? 0.32+0.65*fresnel : 0.045+0.13*fresnel);
  }
  return color;
}
void main(){
  vec3 rd=normalize(vRay);
  vec3 ro=vOrigin;
  vec3 color=sky(rd);
  vec2 hit=trace(ro,rd,uSteps);
  if(hit.x>0.0){
    vec3 p=ro+rd*hit.x;
    vec3 n=normalAt(p,hit.y);
    color=illuminate(p,n,rd,hit.y,true);
    float fog=1.0-exp(-hit.x*0.045);
    color=mix(color,sky(rd),fog);
  }
  // A small analytic emitter at the lighthouse, visible from every stereo view.
  vec3 lamp=LIGHT-ro;
  float along=max(0.0,dot(lamp,rd));
  float lampDistance=length(lamp-rd*along);
  float visible=hit.x<0.0 || along<hit.x+0.5 ? 1.0 : 0.0;
  color+=vec3(1.0,0.78,0.40)*(exp(-lampDistance*lampDistance*9.0)*2.8+exp(-lampDistance*1.9)*0.18)*visible;
  // Restrained bloom-like aerial glow; no moving camera or screen-space reflection.
  float beam=pow(max(0.0,dot(rd,normalize(LIGHT-ro))),90.0);
  color+=vec3(0.035,0.027,0.018)*beam;
  if(uXR<0.5){
    float vignette=1.0-0.23*length(vUv-0.5);
    color*=vignette;
    color*=mix(1.0,0.52, uIntro*(1.0-smoothstep(0.1,0.7,vUv.x)));
  }
  color=vec3(1.0)-exp(-color*1.7);
  color=pow(max(color,vec3(0.0)),vec3(1.0/2.2));
  fragColor=vec4(color,1.0);
}
