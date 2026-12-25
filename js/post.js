// 화면 마무리: 색 보정과 구석 그늘(SSAO)
import * as T from '../vendor/three.js';
// 색 보정은 톤 매핑 안에서 하므로 어느 화질에서나 추가 비용이 거의 없다
T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
  vec3 c = ACESFilmicToneMapping( color );
  float l = dot( c, vec3( .2126, .7152, .0722 ) );
  c = max( mix( vec3( l ), c, 1.20 ), 0. );
  c = mix( c, c * c * ( 3. - 2. * c ), .22 );
  return clamp( c * mix( vec3( .985, .995, 1.03 ), vec3( 1.02, 1.0, .975 ), smoothstep( 0., .6, l ) ), 0., 1. ); }`);
const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const DEPTH = `uniform sampler2D tDepth;uniform vec2 uNF;
float vz(vec2 u){float d=texture2D(tDepth,u).x;return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x));}`;
const AO = { uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uNF: { value: new T.Vector2() }, uTan: { value: new T.Vector2() }, uPx: { value: new T.Vector2() } }, vertexShader: VS, fragmentShader: `varying vec2 vUv;uniform vec2 uTan,uPx;${DEPTH}
vec3 vp(vec2 u){float z=vz(u);return vec3((u*2.-1.)*uTan*z,-z);}
void main(){vec3 P=vp(vUv);float z=-P.z;if(z>160.){gl_FragColor=vec4(1.);return;}
vec3 r=vp(vUv+vec2(uPx.x,0.))-P,l=P-vp(vUv-vec2(uPx.x,0.)),t=vp(vUv+vec2(0.,uPx.y))-P,b=P-vp(vUv-vec2(0.,uPx.y));
vec3 N=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
float R=mix(.9,3.2,smoothstep(6.,60.,z)),a0=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283,s=0.;
for(int i=0;i<TAPS;i++){float k=(float(i)+.5)/float(TAPS),a=a0+float(i)*2.39996;vec2 o=vec2(cos(a),sin(a))*sqrt(k)*R/(uTan*2.*z);o=clamp(o,-.16,.16);vec3 d=vp(vUv+o)-P;float q=dot(d,d);s+=max(0.,dot(d,N)-.02-.004*z)/(q+.06)*smoothstep(R*R*2.2,R*R*.5,q)*sqrt(R);}
float ao=clamp(1.-s*1.75/float(TAPS),0.,1.);gl_FragColor=vec4(mix(ao,1.,smoothstep(90.,160.,z)),0.,0.,1.);}` };
const MIX = { uniforms: { tDiffuse: { value: null }, tAO: { value: null }, tDepth: { value: null }, uNF: { value: new T.Vector2() }, uPx: { value: new T.Vector2() } }, vertexShader: VS, fragmentShader: `varying vec2 vUv;uniform sampler2D tDiffuse,tAO;uniform vec2 uPx;${DEPTH}
void main(){vec4 c=texture2D(tDiffuse,vUv);float z=vz(vUv),s=0.,w=0.;for(int i=-1;i<=2;i++)for(int j=-1;j<=2;j++){vec2 u=vUv+(vec2(float(i),float(j))-.5)*uPx;float k=1./(1e-3+abs(vz(u)-z)/z*30.+.05);s+=texture2D(tAO,u).r*k;w+=k;}
float a=s/w,L=dot(c.rgb,vec3(.3,.6,.1));a=mix(a,1.,smoothstep(.9,2.2,L)*.7);vec2 q=vUv-.5;c.rgb*=mix(vec3(.10,.09,.12),vec3(1.),a)*(1.-dot(q,q)*.28);gl_FragColor=c;}` };
// 가까이 맞닿은 곳을 어둡게 해 물체가 땅과 벽에 붙어 보이게 한다. 반 크기로 계산한 뒤 번져 섞는다
export class Shade {
  constructor(cam, taps) { this.enabled = true; this.needsSwap = true; this.clear = false; this.renderToScreen = false; this.cam = cam; this.ao = new T.ShaderPass({ ...AO, defines: { TAPS: taps } }); this.mix = new T.ShaderPass(MIX); this.rt = new T.WebGLRenderTarget(4, 4, { depthBuffer: false }); this.mix.uniforms.tAO.value = this.rt.texture; }
  setSize(w, h) { w = Math.ceil(w / 2); h = Math.ceil(h / 2); this.rt.setSize(w, h); this.ao.uniforms.uPx.value.set(1 / w, 1 / h); this.mix.uniforms.uPx.value.set(1 / w, 1 / h); }
  render(r, write, read) { const c = this.cam, t = Math.tan(c.fov * Math.PI / 360); for (const p of [this.ao, this.mix]) { p.uniforms.tDepth.value = read.depthTexture; p.uniforms.uNF.value.set(c.near, c.far); } this.ao.uniforms.uTan.value.set(t * c.aspect, t); this.ao.render(r, this.rt, read); this.mix.renderToScreen = this.renderToScreen; this.mix.render(r, write, read); }
  dispose() { this.rt.dispose(); this.ao.dispose(); this.mix.dispose(); } }
