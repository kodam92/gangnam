// 들어갈 수 있는 곳 표시: 문 앞 바닥의 초록 화살표, 문 위의 '입장' 표지, 가장 가까운 문의 이름표
import * as T from '../vendor/three.js';
import { CAT } from './rooms.js';
const PADS = 48, SIGNS = 20, FAR = 60, GREEN = '#35e08a';

function picture(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }
const pad = () => picture(256, 192, g => {
  g.fillStyle = '#35e08a90'; g.beginPath(); g.roundRect(6, 6, 244, 180, 22); g.fill(); g.lineWidth = 9; g.strokeStyle = GREEN; g.stroke();
  g.lineWidth = 22; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#eafff3'; for (const y of [82, 138]) { g.beginPath(); g.moveTo(78, y); g.lineTo(128, y - 38); g.lineTo(178, y); g.stroke(); }
});
const sign = () => picture(256, 320, g => {
  g.fillStyle = '#0d5c38'; g.beginPath(); g.roundRect(8, 8, 240, 250, 40); g.fill(); g.beginPath(); g.moveTo(92, 256); g.lineTo(128, 306); g.lineTo(164, 256); g.fill(); g.lineWidth = 10; g.strokeStyle = GREEN; g.beginPath(); g.roundRect(12, 12, 232, 242, 36); g.stroke();
  // 열린 문과 들어가는 화살표
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(134, 40); g.lineTo(200, 58); g.lineTo(200, 160); g.lineTo(134, 160); g.fill(); g.fillStyle = '#0d5c38'; g.fillRect(148, 100, 10, 18);
  g.strokeStyle = GREEN; g.lineWidth = 16; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(48, 108); g.lineTo(112, 108); g.moveTo(86, 80); g.lineTo(114, 108); g.lineTo(86, 136); g.stroke();
  g.fillStyle = '#fff'; g.font = '800 66px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('입장', 128, 212);
});

export class Doors {
  constructor(scene, world, places, el) {
    this.w = world; this.p = places; this.el = el; this.t = 0; this.list = []; this.shown = null;
    const make = (geo, map, n, order) => { const m = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), n); m.count = 0; m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m; };
    this.pads = make(new T.PlaneGeometry(2.1, 1.6).rotateX(-Math.PI / 2), pad(), PADS, 4); this.signs = make(new T.PlaneGeometry(.96, 1.2), sign(), SIGNS, 5); this.o = new T.Object3D();
    // 바뀌지 않는 문: 지하철 입구와 별마당도서관
    this.fixed = []; for (const s of places.S) for (const r of s.R) if (r.ex && !r.closed) this.fixed.push({ x: r.x, z: r.z, y: r.y0, nx: -r.dx, nz: -r.dz, n: s.n + '역', k: '지하철역', h: 3.3 });
    const l = places.lib; for (const s of [-1, 1]) for (const [a, b, h] of [[l.A, l.B, l.hu], [l.B, l.A, l.hv]]) this.fixed.push({ x: l.c[0] + a[0] * s * h, z: l.c[1] + a[1] * s * h, y: l.y, nx: a[0] * s, nz: a[1] * s, n: '별마당도서관', k: '도서관', h: 4.4 });
  }
  gather(x, z) {
    const L = [], add = d => { const e = Math.hypot(d.x - x, d.z - z); if (e < FAR) L.push(Object.assign(d, { d: e })); };
    this.fixed.forEach(add);
    for (const c of this.w.hi.values()) { if (x < c.ox - FAR || x > c.ox + 256 + FAR || z < c.oz - FAR || z > c.oz + 256 + FAR) continue; for (const r of c.rooms) add(r.door ||= { x: r.x + r.vx * r.w / 2, z: r.z + r.vz * r.w / 2, y: r.y, nx: r.nx, nz: r.nz, n: r.n || CAT[r.cat], k: CAT[r.cat], h: Math.min(2.75, r.h) }); }
    return L.sort((a, b) => a.d - b.d);
  }
  // 이름표가 차지한 자리 [x, y, 반폭]를 돌려주어 아파트 이름표가 비켜 가게 한다
  update(dt, time, P, yaw, cam, hide, project, top) {
    if ((this.t -= dt) < 0) { this.t = .25; this.list = hide ? [] : this.gather(P.x, P.z); }
    const o = this.o, sx = Math.sin(yaw), sz = Math.cos(yaw); let i = 0, j = 0, best = null, bs = 1e9;
    for (const d of this.list) {
      const dx = d.x - P.x, dz = d.z - P.z, e = Math.hypot(dx, dz), f = dx * sx + dz * sz; if (f < -6) continue; // 지나친 문
      if (i < PADS) { const px = d.x + d.nx * 1.05, pz = d.z + d.nz * 1.05; o.position.set(px, Math.max(d.y, this.w.floor(px, pz)) + .04, pz); o.rotation.set(0, Math.atan2(d.nx, d.nz), 0); o.scale.setScalar(1); o.updateMatrix(); this.pads.setMatrixAt(i++, o.matrix); }
      if (j < SIGNS) { const s = 1.2 + Math.max(0, e - 8) / 26; o.position.set(d.x + d.nx * .8, d.y + d.h + .25 + s * .5 + Math.sin(time * 2.6 + d.x) * .07, d.z + d.nz * .8); o.rotation.set(0, Math.atan2(cam.x - d.x, cam.z - d.z), 0); o.scale.setScalar(s); o.updateMatrix(); this.signs.setMatrixAt(j++, o.matrix); }
      if (e < 24 && f > 1) { const s = e - (d === this.shown ? 3 : 0) + (1 - f / e) * 6; if (s < bs) { bs = s; best = d; } }
    }
    this.pads.count = i; this.signs.count = j; this.pads.instanceMatrix.needsUpdate = this.signs.instanceMatrix.needsUpdate = true; this.pads.material.opacity = .8 + .2 * Math.sin(time * 4);
    const el = this.el, p = best && project(best.x + best.nx * .8, best.y + best.h + .9, best.z + best.nz * .8); if (!p) { el.style.opacity = 0; this.shown = null; return null; }
    if (best !== this.shown) { this.shown = best; el.firstChild.textContent = best.n; el.lastChild.textContent = best.n.includes(best.k) || best.k === '지하철역' ? '들어갈 수 있어요' : best.k + ', 들어갈 수 있어요'; this.half = el.offsetWidth / 2 + 4; }
    const x = Math.max(this.half + 6, Math.min(innerWidth - this.half - 6, p[0])), y = Math.max(top, Math.min(innerHeight * .64, p[1])); el.style.opacity = 1; el.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`; return [x, y, this.half, best.n];
  }
}
