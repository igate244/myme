// @ts-nocheck
export const calls: any = ((globalThis as any).__fb ??= { reads: [], health: {}, ratings: {}, hold: null });
export const loadAuth = async () => ({ auth: { currentUser: { uid: "u", refreshToken: "x" } }, mod: { getRedirectResult: async () => null, onAuthStateChanged: (_: any, f: any) => (setTimeout(() => f({ uid: "u" }), 0), () => {}) } });
export const loadFirestore = async () => ({ db: {}, mod: {
  collection: (_: any, ...p: string[]) => ({ name: p.at(-1) }), documentId: () => "id", where: (_a: any, _b: any, v: string) => v, query: (c: any, since: string) => ({ ...c, since }), doc: (_: any, ...p: string[]) => ({ p }), setDoc: async (r: any, v: any) => { if (r.p.at(-2) === "bodyRatings") (calls.sets ??= []).push([r.p.at(-1), v.rating]); }, deleteDoc: async () => {}, onSnapshot: (c: any, _o: any, f: any) => { const t = calls.tables?.[c.name] ?? {}; if (calls.tables) setTimeout(() => f({ docs: Object.entries(t).map(([id, d]) => ({ id, data: () => d })), empty: Object.keys(t).length === 0, metadata: { fromCache: false, hasPendingWrites: false }, docChanges: () => [] }), 0); return () => {}; },
  getDocs: async (q: any) => { calls.reads.push(q.name + (q.since ? ">=" + q.since : "")); if (q.name === "health" && calls.fail) throw new Error("offline"); const t = q.name === "health" ? calls.health : q.name === "bodyRatings" ? calls.ratings : q.name === "phone" ? (calls.phone ?? {}) : {}; return { docs: Object.entries(t).filter(([id]) => !q.since || id >= q.since).map(([id, d]) => ({ id, data: () => d })) }; },
} });
export const getIdToken = async () => "t";
