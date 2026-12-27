// @ts-nocheck
// 確かめ用の、手元だけの Firestore の代わり（作りものの記録）。書いたものは手元の表に入り、すぐ画面に届く
export const calls: any = ((globalThis as any).__fb ??= { reads: [], sets: [], tables: {} });
calls.sets ??= []; calls.tables ??= {}; calls.reads ??= [];
const listeners: Array<{ name: string; f: any }> = [];
const T = (name: string) => (calls.tables[name] ??= {});
const snap = (name: string) => ({ docs: Object.entries(T(name)).map(([id, d]) => ({ id, data: () => d })), empty: Object.keys(T(name)).length === 0, metadata: { fromCache: false, hasPendingWrites: false }, docChanges: () => [] });
const push = (name: string) => listeners.filter((l) => l.name === name).forEach((l) => setTimeout(() => l.f(snap(name)), 0));
const put = (r: any, v: any) => { const [name, id] = r.p.slice(-2); if (calls.failWrites) throw new Error("offline"); calls.sets.push([name, id, v === null ? null : JSON.parse(JSON.stringify(v))]); if (v === null) delete T(name)[id]; else T(name)[id] = v; push(name); };
export const loadAuth = async () => ({ auth: { currentUser: { uid: "u", refreshToken: "x" } }, mod: { getRedirectResult: async () => null, onAuthStateChanged: (_: any, f: any) => (setTimeout(() => f({ uid: "u" }), 0), () => {}) } });
export const loadFirestore = async () => ({ db: {}, mod: {
  collection: (_: any, ...p: string[]) => ({ name: p.at(-1) }), documentId: () => "id", where: (_a: any, _b: any, v: string) => v, query: (c: any, since: string) => ({ ...c, since }), doc: (_: any, ...p: string[]) => ({ p }),
  setDoc: async (r: any, v: any) => put(r, v), deleteDoc: async (r: any) => put(r, null),
  getDoc: async (r: any) => { const [name, id] = r.p.slice(-2); const d = T(name)[id] ?? (calls.photos?.[id] && { data: calls.photos[id] }); return { exists: () => d !== undefined, data: () => d }; },
  onSnapshot: (c: any, _o: any, f: any) => { listeners.push({ name: c.name, f }); setTimeout(() => f(snap(c.name)), 0); return () => {}; },
  getDocs: async (q: any) => { calls.reads.push(q.name + (q.since ? ">=" + q.since : "")); return { docs: Object.entries(T(q.name)).filter(([id]) => !q.since || id >= q.since).map(([id, d]) => ({ id, data: () => d })) }; },
} });
export const getIdToken = async () => "t";
