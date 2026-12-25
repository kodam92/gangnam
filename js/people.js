// 사람: MakeHuman(CC0) 인체로 만든 몸을 뼈 행렬 그림(텍스처)으로 움직인다. 한 번에 수백 명을 그릴 수 있다.
import { lit } from './mats.js';
import * as T from '../vendor/three.js';
export const NB = 21, B = { root: 0, spine: 1, chest: 2, neck: 3, head: 4, clL: 5, arL: 6, foL: 7, haL: 8, clR: 9, arR: 10, foR: 11, haR: 12, thL: 13, shL: 14, ftL: 15, toL: 16, thR: 17, shR: 18, ftR: 19, toR: 20 };
const PAR = [-1, 0, 1, 2, 3, 2, 5, 6, 7, 2, 9, 10, 11, 0, 13, 14, 15, 0, 17, 18, 19], D = Math.PI / 180;

// ---- 3x3 행렬 (행 우선)
const I3 = () => [1, 0, 0, 0, 1, 0, 0, 0, 1];
const mul = (a, b) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]; return o; };
const app = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
export const rx = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };
export const ry = a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
export const rz = a => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
const rot = (x, y = 0, z = 0) => mul(ry(y), mul(rx(x), rz(z)));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sc = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(...a), nrm = a => sc(a, 1 / (len(a) || 1));
const T3 = m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
const basis = (d, h) => { d = nrm(d); h = nrm(sub(h, sc(d, dot(h, d)))); const k = cr(d, h); return [d[0], h[0], k[0], d[1], h[1], k[1], d[2], h[2], k[2]]; };

// 주기 곡선: [위상, 값] 목록을 매끄럽게 잇는다
const curve = k => { const n = k.length; return p => { p = ((p % 1) + 1) % 1; let i = 0; while (i < n && k[i][0] <= p) i++; const g = j => { const w = Math.floor(j / n); const q = k[((j % n) + n) % n]; return [q[0] + w, q[1]]; }; const a = g(i - 2), b = g(i - 1), c = g(i), d = g(i + 1), t = (p - b[0]) / (c[0] - b[0]), h = c[0] - b[0], m1 = (c[1] - a[1]) / (c[0] - a[0]) * h, m2 = (d[1] - b[1]) / (d[0] - b[0]) * h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * b[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * c[1] + (t3 - t2) * m2; }; };
const RUN = { hip: curve([[0, 34], [.18, 12], [.36, -16], [.46, -12], [.62, 22], [.78, 50], [.9, 44]]), knee: curve([[0, 16], [.13, 38], [.32, 16], [.42, 38], [.58, 104], [.7, 92], [.86, 34], [.95, 14]]), ank: curve([[0, 6], [.16, 22], [.34, -24], [.46, -20], [.65, 2], [.9, 6]]), toe: curve([[0, 0], [.2, 0], [.33, 28], [.42, 6], [.6, 0]]) };
const WALK = { hip: curve([[0, 26], [.14, 20], [.32, 2], [.52, -13], [.62, -4], [.76, 24], [.88, 30]]), knee: curve([[0, 4], [.14, 17], [.36, 4], [.5, 10], [.62, 38], [.73, 60], [.86, 24], [.96, 2]]), ank: curve([[0, 2], [.08, -5], [.3, 6], [.45, 11], [.6, -17], [.72, -2], [.9, 2]]), toe: curve([[0, 0], [.4, 0], [.56, 26], [.66, 4], [.8, 0]]) };

export class Skel {
  constructor(j) { this.J = []; for (let i = 0; i < NB; i++) this.J.push([j[i * 3], j[i * 3 + 1], j[i * 3 + 2]]); this.G = []; this.P = []; }
  // 지역 회전 목록으로 몸 전체 자세를 만든다. root: 위치 옮김
  fk(L, off = [0, 0, 0]) { const { J, G, P } = this; for (let i = 0; i < NB; i++) { const p = PAR[i], l = L[i]; if (p < 0) { G[0] = l || I3(); P[0] = add(J[0], off); } else { G[i] = l ? mul(G[p], l) : G[p]; P[i] = add(P[p], app(G[p], sub(J[i], J[p]))); } } return this; }
  // 두 마디 뼈(a-b-c)를 목표에 맞춘다. hinge: 굽는 축이 가까울 방향
  ik(a, b, c, tgt, pole) { const { J, G, P } = this, u = sub(J[b], J[a]), v = sub(J[c], J[b]), l1 = len(u), l2 = len(v), A = P[a]; let d = sub(tgt, A), L = Math.min(len(d), (l1 + l2) * .9995); d = nrm(d); const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), y = Math.sqrt(Math.max(0, l1 * l1 - x * x)), pp = nrm(sub(pole, sc(d, dot(pole, d)))), K = add(A, add(sc(d, x), sc(pp, y))), hN = nrm(cr(pp, d)), hR = [1, 0, 0], e = add(A, sc(d, L));
    const rh = nrm(sub(hR, sc(nrm(u), dot(hR, nrm(u))))), s = dot(hN, [1, 0, 0]) < 0 ? -1 : 1, h = sc(hN, s); G[a] = mul(basis(sub(K, A), h), T3(basis(u, rh))); G[b] = mul(basis(sub(e, K), h), T3(basis(v, rh))); P[b] = K; P[c] = e; }
  child(i) { const p = PAR[i]; this.P[i] = add(this.P[p], app(this.G[p], sub(this.J[i], this.J[p]))); }
  write(o, k) { const { J, G, P } = this; for (let i = 0; i < NB; i++) { const m = G[i], t = sub(P[i], app(m, J[i])); for (let r = 0; r < 3; r++) { o[k++] = m[r * 3]; o[k++] = m[r * 3 + 1]; o[k++] = m[r * 3 + 2]; o[k++] = t[r]; } } }
  low() { const { J, G, P } = this; let y = 1e9; for (const [f, t] of [[15, 16], [19, 20]]) { const q = J[f]; for (const v of [[q[0], 0, q[2] - .045], [J[t][0], 0, J[t][2]]]) y = Math.min(y, P[f][1] + app(G[f], sub(v, q))[1]); y = Math.min(y, P[t][1] + app(G[t], [0, -J[t][1], .055])[1]); } return y; }
}
// ---- 동작. p: 0~1 위상, o: { speed 0~1, lean, turn, look }
export const gait = (S, p, k = 1, o = {}) => { // k: 0 걷기 ~ 1 달리기, 사이 값은 조깅
  const L = [], m = (a, b) => a + (b - a) * k, two = Math.PI * 2, leg = (q, t, s, f, e, sd) => { const h = m(WALK.hip(q), RUN.hip(q) * (.8 + .2 * k)), n = m(WALK.knee(q), RUN.knee(q)), a = m(WALK.ank(q), RUN.ank(q)), z = m(WALK.toe(q), RUN.toe(q)); L[t] = rot((-h - m(1, 6)) * D, 0, sd * m(.01, .035)); L[s] = rx(n * D); L[f] = rx((-a) * D); L[e] = rx(-z * D); };
  leg(p, 13, 14, 15, 16, -1); leg(p + .5, 17, 18, 19, 20, 1); const c = Math.cos(p * two), s = Math.sin(p * two), fem = o.fem ? 1 : 0, lean = m(.02, .13) + (o.lean || 0);
  L[0] = rot(lean * .55, c * m(.07, .13) * (1 + fem * .3), s * m(.03, .035) * (1 + fem * .7) + (o.roll || 0)); L[1] = rot(lean * .3, -c * m(.06, .14), -s * .03); L[2] = rot(lean * .3 - .03, -c * m(.08, .17), -s * .015); L[3] = rot(-lean * .5, c * m(.04, .09) + (o.look || 0) * .4, 0); L[4] = rot(-lean * .4 + (o.nod || 0), c * m(.03, .08) + (o.look || 0) * .6, 0);
  const sw = o.arm ?? 1, arm = (cl, ar, fo, ha, q, sd) => { const a = Math.cos(q * two); L[cl] = rot(0, sd * a * .06 * k, 0); const f = -a * m(24, 40) * sw - m(2, 12); L[ar] = rot(-f * D * -1 * -1, sd * m(0, .28), sd * m(.03, .16)); L[fo] = rot((-m(14, 92) - (-a) * m(9, 20) * sw) * D, -sd * m(.05, .55), 0); L[ha] = rot(-.08, 0, 0); };
  arm(5, 6, 7, 8, p, 1); arm(9, 10, 11, 12, p + .5, -1);
  if (o.phone) { L[10] = rot(-.62, -.35, -.12); L[11] = rot(-1.55, .75, 0); L[12] = rot(-.1, .3, 0); L[3] = rot(.12, -.05, 0); L[4] = rot(.30, -.06, 0); }
  if (o.bag) { L[6] = rot(-.5, .12, .16); L[7] = rot(-1.9, -.1, 0); }
  S.fk(L); const y = S.low(), fly = k * .05 * Math.max(0, -Math.cos((p + .06) * two * 2)); for (const q of S.P) q[1] -= y - fly; return S; };
export const idle = (S, p, o = {}) => { const L = [], w = Math.sin(p * 6.283), v = Math.sin(p * 6.283 + 1.1), k = o.v || 0, h = .035 + .015 * w; L[0] = rot(0, .02 * w, h * .6); L[1] = rot(.015 + .008 * v, 0, -h * .5); L[2] = rot(.01 + .012 * v, 0, -h * .2); L[4] = rot(.02, .28 * Math.sin(p * 6.283 + k * 2), 0); L[13] = rot(-.06, .1, .045 - h * .6); L[14] = rx(.10); L[15] = rot(-.04, 0, 0); L[17] = rot(.02, -.12, -.03 - h * .6); L[18] = rx(.02); L[19] = rx(-.03); L[6] = rot(.04 + .02 * v, 0, .05); L[7] = rot(-.22, -.1, 0); L[10] = rot(-.02 + .02 * v, 0, -.05); L[11] = rot(-.26, .1, 0);
  if (k === 1) { L[10] = rot(-.55, -.35, -.1); L[11] = rot(-1.7, .7, 0); L[3] = rot(.14, 0, 0); L[4] = rot(.36, 0, 0); } if (k === 2) { L[6] = rot(-.35, .5, .05); L[7] = rot(-1.45, -.9, 0); L[10] = rot(-.35 + .1 * v, -.5, -.05); L[11] = rot(-1.5 + .15 * w, .8, 0); }
  if (k === 3) { L[0] = rot(-.04, 0, 0); L[13] = rot(-1.5, .14, .02); L[17] = rot(-1.5, -.14, -.02); L[14] = rx(1.5); L[18] = rx(1.45); L[15] = L[19] = I3(); L[6] = rot(-.55, .1, .1); L[7] = rot(-.95, -.4, 0); L[10] = rot(-.55, -.1, -.1); L[11] = rot(-.95, .4, 0); S.fk(L); const d = S.P[0][1] - .53; for (const q of S.P) q[1] -= d; return S; }
  S.fk(L); const y = S.low(); for (const q of S.P) q[1] -= y; return S; };
export const jump = (S, t) => { const L = [], u = Math.sin(Math.min(1, t) * Math.PI); L[0] = rot(.12, 0, 0); L[13] = rot(-1.15 * u - .2, 0, .02); L[14] = rx(1.25 * u + .2); L[17] = rot(.35 * u, 0, -.02); L[18] = rx(1.0 * u + .1); L[15] = rx(.3); L[19] = rx(.5); L[6] = rot(.6, .2, .35 * u); L[7] = rot(-1.3, -.4, 0); L[10] = rot(-1.2, -.3, -.3 * u); L[11] = rot(-1.2, .4, 0); L[4] = rx(-.1); S.fk(L); const y = S.low(); for (const q of S.P) q[1] -= y; return S; };
export const fall = (S, t) => { const k = Math.min(1, t * 2.2), up = Math.max(0, Math.min(1, (t - .75) / .25)), e = k * (1 - up), L = []; L[0] = rot(1.25 * e, .2 * e, .1 * e); L[1] = rx(.15 * e); L[4] = rx(-.6 * e); L[13] = rot(-1.0 * e - .1, 0, .1); L[14] = rx(1.6 * e + .1); L[17] = rot(-.2 * e, 0, -.1); L[18] = rx(.8 * e + .1); L[15] = L[19] = rx(.5 * e); L[6] = rot(-1.7 * e, 0, .35); L[7] = rx(-.6 * e - .2); L[10] = rot(-1.6 * e, 0, -.35); L[11] = rx(-.7 * e - .2); S.fk(L); const y = Math.min(S.low(), S.P[14][1] - .05, S.P[18][1] - .05, S.P[8][1] - .03, S.P[12][1] - .03); for (const q of S.P) q[1] -= y; return S; };
// 자전거: 안장, 페달, 손잡이 위치는 BIKE 치수를 따른다
export const BIKE = { bb: [0, .285, -.02], crank: .17, saddle: [0, .955, -.235], bar: [.2, .945, .48], wheel: .34, front: .60, rear: -.43 };
export const ride = (S, p, o = {}) => { const L = [], a = p * Math.PI * 2, st = o.stand || 0, sway = Math.sin(a) * (.02 + .05 * st), lean = .66 + .1 * st; L[0] = rot(lean * .62, 0, sway); L[1] = rot(lean * .32, 0, -sway * .4); L[2] = rot(lean * .22, 0, -sway * .4); L[3] = rot(-lean * .45, (o.look || 0) * .4, 0); L[4] = rot(-lean * .55, (o.look || 0) * .6, 0);
  S.fk(L); const h = add(BIKE.saddle, [Math.sin(a) * .012, .055 + st * .10, .035 + st * .16]), d = sub(h, S.P[0]); for (let i = 0; i < NB; i++) S.P[i] = add(S.P[i], d);
  for (const [t, s, f, e, sd] of [[13, 14, 15, 16, 1], [17, 18, 19, 20, -1]]) { const q = a + (sd > 0 ? 0 : Math.PI), pd = [sd * .105, BIKE.bb[1] + Math.cos(q) * BIKE.crank, BIKE.bb[2] + Math.sin(q) * BIKE.crank], tilt = .24 + .16 * Math.sin(q + .6), fq = sub(S.J[f], [S.J[f][0], 0, S.J[e][2] - .005]), m = mul(ry(-sd * Math.atan2(S.J[e][0] * sd - S.J[f][0] * sd, S.J[e][2] - S.J[f][2]) ), I3()), g = mul(rx(tilt), m); S.ik(t, s, f, add(pd, add([0, .012, 0], app(rx(tilt), [0, fq[1], fq[2]]))), [sd * .05, .15, 1]); S.G[f] = g; S.child(e); S.G[e] = mul(g, rx(-.05)); }
  for (const [r, f, h_, sd] of [[6, 7, 8, 1], [10, 11, 12, -1]]) { S.ik(r, f, h_, add([BIKE.bar[0] * sd, BIKE.bar[1], BIKE.bar[2]], [0, .045, -.055]), [sd * .75, -.7, -.35]); S.G[h_] = mul(rot(.35, -sd * .1, 0), rot(-1.05, 0, sd * .1)); }
  return S; };

// ---- 자료와 재질
const RN = 12, PALW = RN, ROWS = 640;
export class People {
  async load(url, base) {
    const dec = async u => new Uint8Array(await new Response((await fetch(u)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const b = await dec(url), dv = new DataView(b.buffer), hl = dv.getUint32(0, true), H = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + hl))), O = 4 + hl; this.kinds = {};
    for (const h of H) { let o = O + h.o; const N = h.v, tk = (C, n) => { const a = new C(b.buffer.slice(o, o + n * C.BYTES_PER_ELEMENT)); o += n * C.BYTES_PER_ELEMENT; return a; }, p = Float32Array.from(tk(Int16Array, N * 3), v => v / 1e4), uv = tk(Uint16Array, N * 2), n = tk(Int8Array, N * 3), r = tk(Uint8Array, N), bi = tk(Uint8Array, N * 4), bw = tk(Uint8Array, N * 4); o = O + h.o + Math.ceil((o - O - h.o) / 4) * 4; const ix = tk(Uint16Array, h.t * 3);
      const g = new T.BufferGeometry(), A = (a, k, z) => new T.BufferAttribute(a, k, z); g.setAttribute('position', A(p, 3)); g.setAttribute('normal', A(n, 3, true)); g.setAttribute('uv', A(uv, 2, true)); g.setAttribute('aR', A(r, 1)); g.setAttribute('aBI', A(bi, 4)); g.setAttribute('aBW', A(bw, 4, true)); g.setIndex(A(ix, 1)); this.kinds[h.n] = { g, sex: h.sex, S: new Skel(h.j) }; }
    this.data = new Float32Array(NB * 3 * 4 * ROWS); this.tex = new T.DataTexture(this.data, NB * 3, ROWS, T.RGBAFormat, T.FloatType); this.tex.needsUpdate = true; this.live = 0;
    // 걷기·서기·앉기·달리기 자세를 미리 굽는다. 줄 번호 = 시작 + 프레임
    this.anim = {}; let row = 16; const bake = (name, sex, n, fn) => { const S = this.kinds[sex === 'm' ? 'p0' : 'p3'].S; this.anim[name + sex] = [row, n]; for (let i = 0; i < n; i++, row++) { fn(S, i / n); S.write(this.data, row * NB * 12); } };
    for (const s of 'mf') { const fem = s === 'f'; bake('walk', s, 28, (S, p) => gait(S, p, 0, { fem })); bake('phone', s, 28, (S, p) => gait(S, p, 0, { fem, phone: 1 })); bake('bag', s, 28, (S, p) => gait(S, p, 0, { fem, bag: 1, arm: .7 })); bake('run', s, 24, (S, p) => gait(S, p, .9, { fem })); bake('idle', s, 24, (S, p) => idle(S, p)); bake('look', s, 24, (S, p) => idle(S, p, { v: 1 })); bake('talk', s, 24, (S, p) => idle(S, p, { v: 2 })); bake('sit', s, 24, (S, p) => idle(S, p, { v: 3 })); bake('ride', s, 24, (S, p) => ride(S, p)); bake('fall', s, 24, (S, p) => fall(S, p)); }
    const tl = new T.TextureLoader(), im = u => new Promise((ok, no) => tl.load(u, t => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; ok(t); }, 0, no)); [this.skinM, this.skinF] = await Promise.all([im(base + 'skin_m.jpg'), im(base + 'skin_f.jpg')]);
    this.pal = new Uint8Array(PALW * 256 * 4); this.palTex = new T.DataTexture(this.pal, PALW, 256, T.RGBAFormat, T.UnsignedByteType); this.palTex.colorSpace = T.SRGBColorSpace; this.np = 0;
    this.mats = { m: this.material(this.skinM), f: this.material(this.skinF) }; this.depth = this.depthMat(); return this;
  }
  // 색: 순서대로 살결 배율, 윗옷, 윗옷 무늬, 아래옷, 신발, 밑창(셔츠), 머리, 흰자, 눈동자, 모자, 양말, 아래옷 무늬
  palette(c) { const i = this.np++, k = new T.Color(); c.forEach((h, q) => { k.set(h).getRGB(k, T.SRGBColorSpace); this.pal.set([k.r * 255, k.g * 255, k.b * 255, 255], (i * PALW + q) * 4); }); this.palTex.needsUpdate = true; return i; }
  patchV(s) { s.uniforms.uBT = { value: this.tex };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute float aR;attribute vec4 aBI,aBW;attribute vec4 aAn;uniform highp sampler2D uBT;varying float vR;varying float vPl;varying vec3 vO;varying vec2 vHu;
mat4 bRow(float b,float r){int x=int(b+.5)*3,y=int(r+.5);vec4 a=texelFetch(uBT,ivec2(x,y),0),c=texelFetch(uBT,ivec2(x+1,y),0),d=texelFetch(uBT,ivec2(x+2,y),0);return mat4(a.x,c.x,d.x,0.,a.y,c.y,d.y,0.,a.z,c.z,d.z,0.,a.w,c.w,d.w,1.);}
mat4 bM(float r){return bRow(aBI.x,r)*aBW.x+bRow(aBI.y,r)*aBW.y+bRow(aBI.z,r)*aBW.z+bRow(aBI.w,r)*aBW.w;}`)
      .replace('#include <beginnormal_vertex>', `mat4 bk=bM(aAn.x)*(1.-aAn.z);if(aAn.z>0.)bk+=bM(aAn.y)*aAn.z;vec3 objectNormal=mat3(bk)*normal;`)
      .replace('#include <begin_vertex>', `mat4 bp=bM(aAn.x)*(1.-aAn.z);if(aAn.z>0.)bp+=bM(aAn.y)*aAn.z;vec3 transformed=(bp*vec4(position,1.)).xyz;vR=aR;vPl=aAn.w;vO=position;vHu=uv;`); }
  material(skin) { const m = new T.MeshStandardMaterial({ roughness: .8, side: T.DoubleSide }); m.onBeforeCompile = s => { this.patchV(s); s.uniforms.uSkin = { value: skin }; s.uniforms.uPal = { value: this.palTex };
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying float vR;varying float vPl;varying vec3 vO;varying vec2 vHu;uniform sampler2D uSkin,uPal;float reg;
float h31(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.5453);}
float n31(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
        .replace('#include <map_fragment>', `reg=floor(vR+.5);vec3 pc=texelFetch(uPal,ivec2(int(reg),int(vPl+.5)),0).rgb;
if(reg<.5){diffuseColor.rgb=texture2D(uSkin,vHu).rgb*pc;}
else{diffuseColor.rgb=pc;float cl=step(.5,reg)*step(reg,3.5)+step(10.5,reg);diffuseColor.rgb*=1.+cl*((n31(vO*vec3(26.,9.,26.))-.5)*.20+(n31(vO*420.)-.5)*.14);
if(reg==6.){float a=atan(vO.x,vO.z);diffuseColor.rgb*=.62+.75*n31(vec3(a*34.,vO.y*7.,vO.z*20.))+.2*n31(vec3(a*110.,vO.y*16.,1.));}
if(reg==4.)diffuseColor.rgb*=.86+.28*step(.5,fract(vO.y*24.+vO.z*9.))*step(.045,vO.y);}`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor=reg<.5?.56:reg==6.?.42:(reg==7.||reg==8.)?.12:reg==9.?.32:reg==4.?.6:.86;`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{float k=(reg==1.||reg==2.||reg==3.||reg==11.)?1.:0.;if(k>0.){vec3 q=vO*vec3(30.,13.,30.);float e=.35;vec3 g=vec3(n31(q+vec3(e,0,0))-n31(q-vec3(e,0,0)),n31(q+vec3(0,e,0))-n31(q-vec3(0,e,0)),n31(q+vec3(0,0,e))-n31(q-vec3(0,0,e)));normal=normalize(normal-(viewMatrix*vec4(g,0.)).xyz*.30);}}`); }; m.customProgramCacheKey = () => 'human'; return lit(m, 1.0); }
  depthMat() { const m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide }); m.onBeforeCompile = s => this.patchV(s); m.customProgramCacheKey = () => 'humand'; return m; }
  mesh(kind, n) { const k = this.kinds[kind], g = new T.BufferGeometry(); for (const a in k.g.attributes) g.setAttribute(a, k.g.attributes[a]); g.setIndex(k.g.index); const at = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); at.setUsage(T.DynamicDrawUsage); g.setAttribute('aAn', at); const m = new T.InstancedMesh(g, this.mats[k.sex], n); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.customDepthMaterial = this.depth; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.an = at; m.count = 0; return m; }
  // 주인공처럼 매 순간 자세를 계산하는 사람. row 0~15
  livePose(kind, row, fn) { const S = this.kinds[kind].S; fn(S); S.write(this.data, row * NB * 12); this.dirty = true; }
  frame(name, sex, p) { const [r, n] = this.anim[name + sex], f = ((p % 1) + 1) % 1 * n, i = Math.floor(f); return [r + i % n, r + (i + 1) % n, f - i]; }
  flush() { if (this.dirty) { this.tex.needsUpdate = true; this.dirty = false; } }
}
export const LOOKS = {
  runM: ['#ffffff', '#1f6fe0', '#f2f4f7', '#15181f', '#f05a28', '#f4f4f0', '#17120f', '#e8e6e2', '#1a0f0a', '#222222', '#f4f4f4', '#ff7a1a'],
  runF: ['#ffffff', '#ff4f7b', '#ffd7e0', '#1c2030', '#35c6c0', '#fafafa', '#1b1310', '#e8e6e2', '#1a0f0a', '#ffffff', '#ffffff', '#ff4f7b'],
  bikeM: ['#ffffff', '#e23b2e', '#ffffff', '#14161a', '#f2f2f2', '#22252a', '#17120f', '#e8e6e2', '#1a0f0a', '#f4f4f4', '#ffffff', '#e23b2e'],
  bikeF: ['#ffffff', '#12a594', '#fdf3c4', '#15181f', '#ffffff', '#22252a', '#1b1310', '#e8e6e2', '#1a0f0a', '#fdf3c4', '#ffffff', '#12a594'] };
