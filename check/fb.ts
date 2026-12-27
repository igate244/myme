// @ts-nocheck 確かめ用：つなぐ先を、メモリの中の作りものに変える
import { FakeFirestore } from "../../tests/fakeFirestore";
const fake = new FakeFirestore();
for (const [p, d] of Object.entries((globalThis as any).__seed ?? {})) fake.server.set(p, d);
(globalThis as any).__fake = fake;
(globalThis as any).__store = () => import("./storageMode").then((m) => m.appStore());
const u = { uid: "me", refreshToken: "x" };
export const loadAuth = async () => ({ auth: { currentUser: u }, mod: { getRedirectResult: async () => null, onAuthStateChanged: (_, f) => (setTimeout(() => f(u), 0), () => {}) } });
export const loadFirestore = async () => ({ db: {}, mod: fake.mod });
export const getIdToken = async () => "t";
