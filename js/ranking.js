// 기록 랭킹. 함께 쓰는 저장소가 있으면 모두의 랭킹을, 없거나 연결이 안 되면 이 브라우저의 기록을 쓴다.
// 저장소는 두 가지: Claude 아티팩트로 열면 그 페이지의 저장소(db), 그 밖의 주소에서는 config.js의 Firebase
import { RANK_DB } from './config.js';
export const TOP = 5;
const sort = l => l.filter(e => e && Number.isFinite(e.score)).sort((a, b) => b.score - a.score || (a.at || 0) - (b.at || 0)).slice(0, TOP);
const late = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('late')), ms))]);

// ---- 이 브라우저
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (kind, l) => { try { localStorage.setItem('gn-rank-' + kind, JSON.stringify(l)); return true; } catch { return false; } };
const mine = kind => { const l = read('gn-rank-' + kind); return sort(Array.isArray(l) ? l : []); };

// ---- 아티팩트 저장소: rank_story/<판>, rank_free/<판>
const page = globalThis.claude?.use ? Promise.resolve(globalThis.claude.use('db')).catch(() => null) : null;
const table = async kind => { const db = await late(page, 8000); if (!db) throw new Error('no db'); return db.collection('rank_' + kind); };
const viaPage = {
  list: async kind => { const s = await late((await table(kind)).orderBy('score', 'desc').limit(TOP).get(), 8000); return s.docs.map(d => ({ ...d.data(), run: d.id })); },
  add: async (kind, run, e) => { await late((await table(kind)).doc(run).set({ ...e, at: Date.now() }), 8000); },
};

// ---- Firebase REST
const call = async (path, query, opt) => { const u = new URL(RANK_DB); u.pathname = `/rank/gangnam_${path}.json`; for (const k in query) u.searchParams.set(k, query[k]); const r = await fetch(u, { ...opt, cache: 'no-store', signal: AbortSignal.timeout(6000) }); if (!r.ok) throw new Error(r.status); return r.json(); };
const viaFirebase = {
  list: async kind => Object.entries(await call(kind, { orderBy: '"score"', limitToLast: TOP }) || {}).map(([run, e]) => ({ ...e, run })),
  add: (kind, run, e) => call(`${kind}/${run}`, {}, { method: 'PUT', body: JSON.stringify({ ...e, at: { '.sv': 'timestamp' } }) }),
};
const store = page ? viaPage : RANK_DB ? viaFirebase : null;

// 결과의 from: 'all'(모두의 랭킹) 또는 'me'(이 브라우저)
export async function list(kind) { if (store) try { return { list: sort((await store.list(kind)).map(e => ({ ...e, name: String(e.name).slice(0, 10), bird: String(e.bird || '').slice(0, 6) }))), from: 'all' }; } catch { } return { list: mine(kind), from: 'me' }; }
// 몇 위인지(1~5). 순위 밖이면 0. 같은 판(run)에서 이미 남긴 기록은 더 높을 때만 바꾼다
export async function place(kind, score, run) { if (!(score > 0)) return 0; const { list: l } = await list(kind), old = l.find(e => e.run === run); if (old && old.score >= score) return 0; const n = l.filter(e => e !== old && e.score >= score).length + 1; return n <= TOP ? n : 0; }
// 저장한 곳: 'all', 'me', 둘 다 안 되면 ''
export async function add(kind, { name, score, bird, run }) {
  const local = write(kind, sort([...mine(kind).filter(e => e.run !== run), { name, score, bird, run, at: Date.now() }]));
  if (store) try { await store.add(kind, run, { name, score: Math.round(score), bird }); return 'all'; } catch { }
  return local ? 'me' : '';
}
