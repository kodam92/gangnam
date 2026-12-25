// 아파트 단지와 주요 건물 이름: 어디에 있는지 찾고, 거리에 이름표를 띄운다
// info.names = [종류(a 아파트, b 건물, s 학교, p 공원), 이름, x, z, 테두리들]
export const TINT = { a: '#ffc99a', b: '#ffffff', s: '#bfe3ff', p: '#a8f0a0' };
export function prep(list) {
  return list.map(([k, n, x, z, ps]) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of ps) for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } return { k, n, x, z, ps, box: [a, b, c, d], size: Math.max(c - a, d - b) }; });
}
// 가장 가까운 테두리 점과 거리. 안에 있으면 d = 0
export function closest(o, x, z) {
  let best = 1e18, bx = o.x, bz = o.z, inside = false;
  for (const p of o.ps) {
    let q = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const ax = p[j], az = p[j + 1], dx = p[i] - ax, dz = p[i + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), ex = ax + dx * t, ez = az + dz * t, d = (ex - x) ** 2 + (ez - z) ** 2;
      if (d < best) { best = d; bx = ex; bz = ez; }
      if ((az > z) !== (p[i + 1] > z) && x < ax + dx * (z - az) / dz) q = !q;
    }
    if (q) inside = true;
  }
  return { d: inside ? 0 : Math.sqrt(best), x: bx, z: bz };
}
const far = (o, x, z) => Math.max(o.box[0] - x, x - o.box[2], o.box[1] - z, z - o.box[3], 0);
export function inside(list, x, z) { for (const o of list) if (o.k !== 'b' && far(o, x, z) === 0 && closest(o, x, z).d === 0) return o.n; return ''; }

export class Tags {
  constructor(el, list, n) { this.el = el; this.list = list; this.n = n; this.on = []; this.t = 0; this.pool = Array.from({ length: n }, () => { const e = document.createElement('div'); e.append(document.createElement('b'), document.createElement('span')); el.append(e); return e; }); }
  // 앞쪽 가까운 곳을 고른다. 아파트가 먼저
  pick(x, z, yaw) {
    const sx = Math.sin(yaw), sz = Math.cos(yaw), c = [];
    for (const o of this.list) {
      const R = o.k === 'a' ? 130 : o.k === 'b' ? 65 : 90; if (far(o, x, z) > R) continue;
      const q = closest(o, x, z); if (q.d > R || q.d === 0) continue;
      const l = Math.hypot(o.x - q.x, o.z - q.z) || 1, m = Math.min(7, l), ax = q.x + (o.x - q.x) / l * m, az = q.z + (o.z - q.z) / l * m, dx = ax - x, dz = az - z, f = dx * sx + dz * sz; if (f < 9 || f < Math.hypot(dx, dz) * .55) continue;
      c.push({ o, d: q.d, ax, az, s: q.d + (o.k === 'a' ? 0 : o.k === 'b' ? 45 : 30) });
    }
    c.sort((a, b) => a.s - b.s);
    this.on = c.slice(0, this.n).map(t => { const old = this.on.find(u => u.o === t.o); return old ? Object.assign(old, { d: t.d, tx: t.ax, tz: t.az }) : { ...t, tx: t.ax, tz: t.az, a: 0 }; });
  }
  update(dt, P, yaw, hide, project, floor, top, taken) {
    if ((this.t -= dt) < 0) { this.t = .3; hide ? this.on = [] : this.pick(P.x, P.z, yaw); }
    const used = taken ? [taken] : [];
    this.pool.forEach((e, i) => {
      const t = this.on[i]; if (!t || taken?.[3] === t.o.n) { e.style.opacity = 0; return; }
      const k = Math.min(1, dt * 4); t.ax += (t.tx - t.ax) * k; t.az += (t.tz - t.az) * k; t.a = Math.min(1, t.a + dt * 3);
      const p = project(t.ax, floor(t.ax, t.az) + 8, t.az); if (!p) { e.style.opacity = 0; return; }
      if (e.dataset.n !== t.o.n) { e.dataset.n = t.o.n; e.firstChild.textContent = t.o.n; e.style.setProperty('--c', TINT[t.o.k]); t.w = 0; }
      const m = `${Math.max(5, Math.round(t.d / 5) * 5)} m`; if (e.lastChild.textContent !== m) e.lastChild.textContent = m;
      const w = (t.w ||= e.offsetWidth) / 2 + 4; let x = Math.max(w + 6, Math.min(innerWidth - w - 6, p[0])), y = Math.max(top, Math.min(innerHeight * .62, p[1]));
      for (let n = 0; n < 5; n++) { const u = used.find(u => Math.abs(u[0] - x) < u[2] + w && Math.abs(u[1] - y) < 34); if (!u) break; y = u[1] + 35; }
      used.push([x, y, w]); e.style.opacity = t.a; e.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`;
    });
  }
}
