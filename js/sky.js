// 하늘, 해, 구름, 시간대
import * as T from '../vendor/three.js';
import { U } from './mats.js';
const TIMES = {
  dusk: { col: 0xb98a90, i: .9, hemi: [0x6d73a4, 0x54494c, .78], zen: [.06, .085, .20], hor: [.36, .24, .27], glow: [.7, .35, .25], fog: 0x50424c, dens: .00036, night: .80, exp: 1.14, env: .4, cloud: .45 },
  day: { col: 0xfff1dc, i: 4.5, hemi: [0xe9e6e0, 0xa89a86, 1.12], zen: [.10, .27, .62], hor: [.62, .76, .90], glow: [1, .95, .85], fog: 0xaec6de, dens: .00020, night: 0, exp: .90, env: .55, cloud: .95 },
  sunset: { col: 0xffa35e, i: 3.0, hemi: [0x9a94c0, 0x6d5c52, .85], zen: [.20, .26, .52], hor: [.98, .60, .36], glow: [1, .55, .25], fog: 0xd2a78c, dens: .00030, night: .42, exp: .98, env: .6, cloud: .8 },
  night: { col: 0x8fa6d8, i: .38, hemi: [0x5a6a96, 0x4a4448, .8], zen: [.008, .013, .036], hor: [.105, .098, .135], glow: [.2, .25, .4], fog: 0x12151f, dens: .00042, night: 1, exp: 1.25, env: .22, cloud: .10 } };
for (const k in TIMES) { const t = TIMES[k]; for (const c of ['zen', 'hor', 'glow']) t[c] = new T.Color(...t[c]); t.col = new T.Color(t.col); t.fog = new T.Color(t.fog); t.h0 = new T.Color(t.hemi[0]); t.h1 = new T.Color(t.hemi[1]); t.hi = t.hemi[2]; }
const DU = TIMES.dusk, SU = TIMES.sunset, DA = TIMES.day, NI = TIMES.night, MOON = [-.35, .72, -.45];
// [때, 모습, 빛의 방향, 빛의 세기]. 해가 지고 달이 뜰 때는 빛을 0으로 줄인 뒤 방향을 바꾼다
const KEY = [[0, DA, [.72, .56, .40], 1], [.36, DA, [-.25, .80, .42], 1], [.49, SU, [-.84, .26, .30], 1], [.55, SU, [-.90, .11, .28], 1], [.61, DU, [-.93, .03, .26], 0], [.611, DU, MOON, 0], [.67, NI, MOON, 1], [.88, NI, MOON, 1], [.915, DU, MOON, 0], [.916, DU, [.93, .03, .30], 0], [.95, SU, [.90, .16, .34], .9], [1, DA, [.72, .56, .40], 1]];
export const START = { day: .06, sunset: .5, night: .69 };
export class Sky {
  constructor(scene, renderer) { this.scene = scene; this.r = renderer; this.pm = new T.PMREMGenerator(renderer); const u = this.u = { zen: { value: new T.Color() }, hor: { value: new T.Color() }, glow: { value: new T.Color() }, sun: U.uSun, time: U.uTime, cloud: { value: 1 }, night: U.uNight };
    this.mat = new T.ShaderMaterial({ uniforms: u, side: T.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position*100.,1.);gl_Position=p.xyww;}', fragmentShader: `varying vec3 d;uniform vec3 zen,hor,glow,sun;uniform float time,cloud,night;float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y*3.7);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}
void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hor,zen,pow(y,.48));float s=max(dot(v,normalize(sun)),0.);c+=glow*(pow(s,8.)*.16+pow(s,60.)*.35)*(1.-night*.9);c+=glow*smoothstep(.99955,.9998,s)*18.*(1.-night*.0);
if(v.y>.015){vec2 q=v.xz/(v.y+.12)*1.15+time*.0035;float f=fb(q*1.1),f2=fb(q*1.1+normalize(sun).xz*.12);float k=smoothstep(.47,.70,f)*smoothstep(.015,.16,v.y);vec3 cc=mix(hor*.72+.12*(1.-night),vec3(1.02,1.,.98)*(1.-night)+hor*night,clamp(.62+(f-f2)*4.6,0.,1.));cc=mix(cc,cc*(glow*.6+.5),.5);c=mix(c,cc,k*.86*(cloud));}
if(night>.6&&v.y>.05){vec2 g=floor(v.xz/(v.y+.3)*170.);c+=vec3(.8,.85,1.)*step(.9972,h(g))*h(g+3.)*.6*smoothstep(.6,1.,night);}gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }); this.dome = new T.Mesh(new T.SphereGeometry(1, 48, 24), this.mat); this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    this.hemi = new T.HemisphereLight(0xffffff, 0x888888, 1); this.sun = new T.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; scene.add(this.hemi, this.sun, this.sun.target); this.setShadow(2048, 75); }
  setShadow(n, r) { const s = this.sun.shadow; if (s.map) { s.map.dispose(); s.map = null; } s.mapSize.set(n, n); Object.assign(s.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 700 }); s.camera.updateProjectionMatrix(); s.bias = -.00035; s.normalBias = .05 * r / 60; s.radius = 2.2; this.R = r; this.N = n; }
  // 하루의 어느 때인가 (0 아침 ~ 1 다음 아침). 밝기와 색을 앞뒤 때 사이에서 섞는다
  at(p) {
    p -= Math.floor(p); let i = 0; while (i < KEY.length - 2 && KEY[i + 1][0] <= p) i++;
    const A = KEY[i], B = KEY[i + 1], k = (p - A[0]) / (B[0] - A[0]), t = this.t, a = A[1], b = B[1], q = this.q ||= new T.Color(), mix = (x, y) => x + (y - x) * k, col = (o, x, y) => o.copy(x).lerp(y, k);
    U.uSun.value.set(mix(A[2][0], B[2][0]), mix(A[2][1], B[2][1]), mix(A[2][2], B[2][2])).normalize(); const g = mix(A[3], B[3]);
    col(this.u.zen.value, a.zen, b.zen); col(this.u.hor.value, a.hor, b.hor); col(this.u.glow.value, a.glow, b.glow).multiplyScalar(g); this.u.cloud.value = mix(a.cloud, b.cloud); const n = U.uNight.value = mix(a.night, b.night);
    U.uSkyH.value.copy(this.u.hor.value); U.uSkyZ.value.copy(this.u.zen.value); col(this.sun.color, a.col, b.col); this.sun.intensity = mix(a.i, b.i) * g; col(this.hemi.color, a.h0, b.h0); col(this.hemi.groundColor, a.h1, b.h1); this.hemi.intensity = mix(a.hi, b.hi);
    this.scene.fog ||= new T.FogExp2(0, 0); col(this.scene.fog.color, a.fog, b.fog); this.scene.fog.density = mix(a.dens, b.dens); this.r.toneMappingExposure = mix(a.exp, b.exp); this.scene.environmentIntensity = mix(a.env, b.env);
    this.name = n > .7 ? '밤' : n > .15 ? p < .8 ? '노을' : '새벽' : '낮';
    // 비치는 하늘은 눈에 띄게 달라졌을 때만 다시 찍는다
    q.copy(this.u.hor.value); if (!this.env || Math.abs(q.r - this.eq.r) + Math.abs(q.g - this.eq.g) + Math.abs(q.b - this.eq.b) > .16) this.shoot(q); }
  shoot(q) { this.eq = q.clone(); const gray = [this.u.zen.value, this.u.hor.value].map(c => { const o = c.clone(), l = c.r * .3 + c.g * .59 + c.b * .11; c.lerp(new T.Color(l * 1.03, l, l * .96), .55); return () => c.copy(o); }), s = new T.Scene(), d = this.dome.clone(); d.material = this.mat; s.add(d); const g = new T.Mesh(new T.SphereGeometry(50, 16, 8, 0, 6.3, Math.PI / 2, Math.PI / 2), new T.MeshBasicMaterial({ color: q.clone().multiplyScalar(.28), side: T.BackSide })); s.add(g); const tm = this.r.toneMapping; this.r.toneMapping = T.NoToneMapping; const old = this.env; this.env = this.pm.fromScene(s, 0, .1, 200); this.r.toneMapping = tm; gray.forEach(f => f()); this.scene.environment = this.env.texture; old?.dispose(); g.geometry.dispose(); g.material.dispose(); }
  follow(x, y, z) { const v = U.uSun.value, px = 2 * this.R / this.N, up = Math.abs(v.y) > .99 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0), m = new T.Matrix4().lookAt(v, new T.Vector3(), up), a = new T.Vector3().setFromMatrixColumn(m, 0), b = new T.Vector3().setFromMatrixColumn(m, 1), p = new T.Vector3(x, y, z), u = Math.round(p.dot(a) / px) * px - p.dot(a), w = Math.round(p.dot(b) / px) * px - p.dot(b); p.addScaledVector(a, u).addScaledVector(b, w); this.sun.target.position.copy(p); this.sun.position.copy(p).addScaledVector(v, 330); this.sun.target.updateMatrixWorld(); }
}
