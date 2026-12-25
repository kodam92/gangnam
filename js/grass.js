// 달리는 사람 둘레에만 나는 잔디 포기, 들꽃, 길에 떨어진 잎
import * as T from '../vendor/three.js';
import { U, lit } from './mats.js';
const h2 = (x, z) => { let n = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
const soft = (x, z) => { const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v; };
function geo(tris) { // [x,y,z,r,g,b]의 목록
  const g = new T.InstancedBufferGeometry(), p = [], c = [], n = []; for (const v of tris) { p.push(v[0], v[1], v[2]); c.push(v[3], v[4], v[5]); n.push(0, 1, 0); }
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); return g;
}
const tuft = n => { const t = []; for (let i = 0; i < n; i++) { const a = i * 2.4, r = .05 + .11 * ((i * .37) % 1), x = Math.cos(a) * r, z = Math.sin(a) * r, w = .021, h = .12 + .12 * ((i * .61) % 1), b = a + 1.2, l = h * .55; t.push([x - Math.sin(b) * w, 0, z + Math.cos(b) * w, .55, .55, .55], [x + Math.sin(b) * w, 0, z - Math.cos(b) * w, .55, .55, .55], [x + Math.cos(b) * l, h, z + Math.sin(b) * l, 1.35, 1.3, 1.1]); } return t; };
const flower = () => { const t = [], s = [.10, .2, .05]; t.push([-.008, 0, 0, ...s], [.008, 0, 0, ...s], [0, .2, 0, ...s]); for (let i = 0; i < 5; i++) { const a = i * 1.2566, k = .42; t.push([0, .2, 0, .9, .62, .12], [Math.cos(a - k) * .045, .215, Math.sin(a - k) * .045, 1, 1, 1], [Math.cos(a + k) * .045, .215, Math.sin(a + k) * .045, 1, 1, 1]); } return t; };
const leaf = () => [[-.055, .012, 0, 1, 1, 1], [0, .02, .03, 1, 1, 1], [.055, .012, 0, 1, 1, 1], [-.055, .012, 0, .85, .85, .85], [.055, .012, 0, .85, .85, .85], [0, .02, -.03, .85, .85, .85]];
function mat(wind, R) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: T.DoubleSide });
  m.onBeforeCompile = s => { s.uniforms.uTime = U.uTime; s.uniforms.uEye = U.uEye; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aP;attribute vec4 aC;varying vec3 vWp;uniform float uTime;uniform vec3 uEye;')
    .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb*=aC.rgb;')
    .replace('#include <begin_vertex>', `vec3 transformed=position;{float a=aP.w*6.2832,c_=cos(a),s_=sin(a);float k=aC.w*smoothstep(${R.toFixed(1)},${(R * .6).toFixed(1)},distance(aP.xz,uEye.xz));transformed.xz=mat2(c_,s_,-s_,c_)*transformed.xz;transformed*=k;${wind ? 'transformed.xz+=vec2(sin(uTime*1.7+aP.x*.6+aP.z*.4),cos(uTime*1.3+aP.z*.7))*.18*transformed.y;' : ''}transformed+=aP.xyz;vWp=transformed;}`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);vec3 nonPerturbedNormal=normal;'); };
  m.customProgramCacheKey = () => 'grass' + wind + R; return m;
}
export class Grass {
  constructor(scene, world, q) {
    this.w = world; this.last = [1e9, 0]; const R = this.R = { low: 15, mid: 21, high: 27 }[q], mk = (tris, cap, wind) => { const g = geo(tris), P = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4), C = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4); P.setUsage(T.DynamicDrawUsage); C.setUsage(T.DynamicDrawUsage); g.setAttribute('aP', P); g.setAttribute('aC', C); g.instanceCount = 0; const m = new T.Mesh(g, lit(mat(wind, R), .8)); m.frustumCulled = false; m.receiveShadow = true; scene.add(m); return { g, P, C, cap, m, n: 0 }; };
    this.s = { low: .40, mid: .31, high: .28 }[q]; const cap = Math.ceil(Math.PI * R * R / this.s / this.s * 1.05); this.g = mk(tuft(q === 'low' ? 6 : 8), cap, true); this.f = mk(flower(), 700, true); this.l = mk(leaf(), 900, false);
  }
  put(o, x, y, z, a, r, g, b, k) { if (o.n >= o.cap) return; const i = o.n++ * 4, p = o.P.array, c = o.C.array; p[i] = x; p[i + 1] = y; p[i + 2] = z; p[i + 3] = a; c[i] = r; c[i + 1] = g; c[i + 2] = b; c[i + 3] = k; }
  green(x, z, c) { if (c === 5) return true; if (c !== 3) return false; const w = this.w, n = w.gn; return w.lawn[Math.floor((z / 6144 + .5) * n) * n + Math.floor((x / 6144 + .5) * n)] > 150; }
  update(X, Z, hide) {
    for (const o of [this.g, this.f, this.l]) o.m.visible = !hide && o.n > 0; if (hide || Math.hypot(X - this.last[0], Z - this.last[1]) < 2.4 && this.w.hi.size === this.seen) return; this.last = [X, Z]; this.seen = this.w.hi.size; const { w, s, R } = this; for (const o of [this.g, this.f, this.l]) o.n = 0;
    const i0 = Math.floor((X - R) / s), i1 = Math.ceil((X + R) / s), j0 = Math.floor((Z - R) / s), j1 = Math.ceil((Z + R) / s);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const r = h2(i, j), x = (i + r) * s, z = (j + (r * 57) % 1) * s, d = (x - X) ** 2 + (z - Z) ** 2; if (d > R * R || !w.hi.has(w.key(x, z))) continue; const c = w.cls(x, z);
      if (this.green(x, z, c)) { const v = soft(x * .23, z * .23), t = (r * 131) % 1, y = w.hz(x, z) + .14; if (v < .2 && t < .6) continue; const k = .75 + v * .7 + t * .3, dry = soft(x * .09 + 40, z * .09); this.put(this.g, x, y, z, t, .085 + dry * .055, .165 + t * .03, .035 + dry * .012, k);
        if (soft(x * .16 + 9, z * .16 + 5) > .66 && t > .72) { const q = Math.floor(soft(x * .05 + 3, z * .05) * 9) % 3, C = [[.95, .93, .88], [.95, .72, .10], [.78, .38, .72]][q]; this.put(this.f, x + .1, y, z, r, ...C, .9 + t * .6); } }
      else if ((c === 2 || c === 4 || c === 3) && r > .925) { const v = soft(x * .3, z * .3), t = (r * 977) % 1; if (v < .42) continue; const C = [[.36, .19, .05], [.45, .30, .07], [.20, .21, .05], [.26, .12, .05]][Math.floor(t * 4)]; this.put(this.l, x, w.hz(x, z) + .155, z, t, ...C, .8 + t * .7); }
    }
    for (const o of [this.g, this.f, this.l]) { o.g.instanceCount = o.n; for (const a of [o.P, o.C]) { a.clearUpdateRanges(); a.addUpdateRange(0, o.n * 4); a.needsUpdate = true; } o.m.visible = o.n > 0; }
  }
}
// 자전거 바로 밑의 옅은 그늘: 나무 그늘 안에서도 땅에 붙어 보이게
export function contact(scene) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(0,0,0,.62)'); r.addColorStop(.5, 'rgba(0,0,0,.30)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const m = new T.Mesh(new T.PlaneGeometry(.75, 2.1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })); m.rotation.order = 'YXZ'; m.renderOrder = 2; scene.add(m); return m; }
