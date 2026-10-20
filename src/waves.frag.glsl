precision highp float;
precision highp int;
precision highp usampler2D;

// BVH GLSL is inserted here by main.ts, from three-mesh-bvh.
/* BVH_FUNCTIONS */
uniform BVH uPages;
uniform sampler2D uNormals;
uniform sampler2D uUVs;
uniform sampler2D uStyles;
uniform sampler2D uPaper;
uniform sampler2D uPointList;
uniform sampler2D uBlank;
uniform int uSurface;
uniform int uShadowSteps;
uniform float uXR;
uniform float uIntro;
in vec3 vRay;
in vec3 vOrigin;
in vec2 vUv;
out vec4 fragColor;
const vec3 KEY = vec3(-0.48,0.71,0.52);
const vec3 SKY_COLOR = vec3(0.001,0.002,0.003);
struct Hit { vec3 point; vec3 normal; vec2 uv; float style; float distance; };

vec4 paperScan(vec2 uv, float style) {
  // Per-page UVs exported from Blender. No world-space texture tiling.
  if(uSurface==1)return texture(uBlank,uv);
  return style<0.5 ? texture(uPaper,uv) : texture(uPointList,uv);
}
bool intersectPages(vec3 ro, vec3 rd, out Hit hit) {
  float travelled=0.0;
  for(int layer=0;layer<3;layer++){
    uvec4 face=uvec4(0u);vec3 faceNormal=vec3(0);vec3 bary=vec3(0);
    float side=1.0;float distance=1e20;
    if(!bvhIntersectFirstHit(uPages,ro,rd,face,faceNormal,bary,side,distance))return false;
    vec2 uv=textureSampleBarycoord(uUVs,bary,face.xyz).xy;
    float style=texelFetch1D(uStyles,face.x).r;
    vec3 point=ro+rd*distance;
    travelled+=distance;
    // The holes and irregular outer edges in the original scans remain cut out.
    if(paperScan(uv,style).a>0.35){
      hit.point=point;hit.uv=uv;hit.style=style;hit.distance=travelled;
      hit.normal=normalize(textureSampleBarycoord(uNormals,bary,face.xyz).xyz)*side;
      if(dot(hit.normal,rd)>0.0)hit.normal=-hit.normal;
      return true;
    }
    ro=point+rd*0.003;travelled+=0.003;
  }
  return false;
}
float occlusion(vec3 point,vec3 normal,vec3 light){
  Hit blocker;
  return intersectPages(point+normal*0.004,light,blocker)?0.0:1.0;
}
vec3 albedo(Hit hit){
  vec4 scan=paperScan(hit.uv,hit.style);
  vec3 paper=mix(vec3(0.62,0.58,0.48),scan.rgb,scan.a);
  if(uSurface==2)paper=vec3(0.035,0.055,0.075);
  return pow(max(paper,vec3(0.0)),vec3(2.2));
}
vec3 sky(vec3 rd){
  return mix(SKY_COLOR,vec3(0.004,0.006,0.009),exp(-abs(rd.y)*8.0));
}
vec3 shade(Hit hit,vec3 rd,bool secondary){
  vec3 n=hit.normal;
  float shadow=occlusion(hit.point,n,KEY);
  if(uShadowSteps>30){
    shadow=(shadow+occlusion(hit.point,n,normalize(KEY+vec3(0.025,0.0,0.02))))*0.5;
  }
  float diffuse=max(0.0,dot(n,KEY));
  vec3 color=albedo(hit)*(vec3(0.025,0.034,0.047)*(0.5+0.5*max(n.y,0.0))+vec3(1.8,1.29,0.88)*diffuse*shadow);
  // Ray-traced contact shadows between overlapping sheets, including their undersides.
  float contact=uShadowSteps>30 ? occlusion(hit.point,n,normalize(n+vec3(0.45,0.12,-0.3))) : 1.0;
  color*=mix(0.63,1.0,contact);
  float roughSpec=pow(max(dot(n,normalize(KEY-rd)),0.0),uSurface==2?120.0:36.0);
  color+=vec3(1.0,0.76,0.48)*roughSpec*shadow*(uSurface==2?0.8:0.018);
  if(secondary && uShadowSteps>20){
    vec3 reflected=reflect(rd,n);Hit bounce;
    vec3 reflection=sky(reflected);
    if(intersectPages(hit.point+n*0.005,reflected,bounce)){
      reflection=albedo(bounce)*(vec3(0.055,0.075,0.11)+vec3(0.55,0.40,0.27)*max(dot(bounce.normal,KEY),0.0));
    }
    float fresnel=pow(1.0-max(dot(n,-rd),0.0),5.0);
    color=mix(color,reflection,uSurface==2?0.35+fresnel*0.6:0.018+fresnel*0.045);
  }
  return color;
}
void main(){
  vec3 rd=normalize(vRay);Hit hit;
  vec3 color=sky(rd);
  if(intersectPages(vOrigin,rd,hit)){
    color=shade(hit,rd,true);
    color=mix(color,sky(rd),1.0-exp(-hit.distance*0.012));
  }
  if(uXR<0.5){
    color*=1.0-0.18*length(vUv-0.5);
    color*=mix(1.0,0.58,uIntro*(1.0-smoothstep(0.1,0.75,vUv.x)));
  }
  color=vec3(1.0)-exp(-color*1.15);
  fragColor=vec4(pow(max(color,vec3(0)),vec3(1.0/2.2)),1.0);
}
