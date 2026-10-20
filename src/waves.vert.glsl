uniform mat4 uCameraWorld;
out vec3 vRay;
out vec3 vOrigin;
out vec2 vUv;
void main(){
  vUv=position.xy*0.5+0.5;
  // The actual per-eye projection and world matrix give correct stereo rays,
  // including asymmetric headset frusta and six-degree-of-freedom head tracking.
  vec4 view=inverse(projectionMatrix)*vec4(position.xy,1.0,1.0);
  vRay=mat3(uCameraWorld)*(view.xyz/view.w);
  vOrigin=uCameraWorld[3].xyz;
  gl_Position=vec4(position.xy,0.0,1.0);
}
