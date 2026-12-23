// src/infrastructure/firebaseClient.ts
//
// Firebase はログイン（Firebase Authentication）と Firestore（からだ・クラウドに移した記録）に使う。
// ログインのユーザー ID が端末内データ・Firestore の持ち主のキーになっているので、
// Firebase プロジェクト（myme-c829c）は旧 MYME から変えないこと。
//
// SDK は npm に入れず gstatic から動的に読み込む（スマホだけでビルド・公開するための構成）。

import { FIREBASE_CONFIG, FIREBASE_SDK } from "../config";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type AuthSdk = { auth: any; mod: any };

let sdkPromise: Promise<AuthSdk> | null = null;

export const loadAuth = (): Promise<AuthSdk> => {
  if (!sdkPromise) {
    sdkPromise = (async () => {
      const appMod: any = await import(/* @vite-ignore */ `${FIREBASE_SDK}/firebase-app.js`);
      const mod: any = await import(/* @vite-ignore */ `${FIREBASE_SDK}/firebase-auth.js`);
      const app = appMod.getApps()[0] ?? appMod.initializeApp(FIREBASE_CONFIG);
      const auth = mod.getAuth(app);
      return { auth, mod };
    })();
    // 失敗したら次回やり直せるようにする（電波の弱い場所で開いたときなど）
    sdkPromise.catch(() => {
      sdkPromise = null;
    });
  }
  return sdkPromise;
};

export type FirestoreSdk = { db: any; mod: any };

let firestorePromise: Promise<FirestoreSdk> | null = null;

/**
 * Firestore（「からだ」と、クラウドに移した記録）。ログインと同じアプリに繋ぐ。
 * 端末にも控え（オフラインでも読める・書ける）を持たせる。undefined の項目は書かずに飛ばす。
 */
export const loadFirestore = (): Promise<FirestoreSdk> => {
  if (!firestorePromise) {
    firestorePromise = (async () => {
      await loadAuth(); // アプリの初期化とログイン状態の復元を先に済ませる
      const appMod: any = await import(/* @vite-ignore */ `${FIREBASE_SDK}/firebase-app.js`);
      const mod: any = await import(/* @vite-ignore */ `${FIREBASE_SDK}/firebase-firestore.js`);
      const app = appMod.getApps()[0];
      let db: any;
      try {
        db = mod.initializeFirestore(app, {
          ignoreUndefinedProperties: true,
          localCache: mod.persistentLocalCache({ tabManager: mod.persistentMultipleTabManager() }),
        });
      } catch (initError) {
        // 端末の控えが使えない環境（プライベートモードなど）では控え無しで繋ぐ
        console.warn("Firestore の端末控えを使えませんでした", initError);
        try {
          db = mod.initializeFirestore(app, { ignoreUndefinedProperties: true });
        } catch {
          db = mod.getFirestore(app);
        }
      }
      return { db, mod };
    })();
    firestorePromise.catch(() => {
      firestorePromise = null;
    });
  }
  return firestorePromise;
};

/** ログイン中の ID トークン（サーバーの入口に「本人です」と伝えるため。2026-12-23） */
export const getIdToken = async (): Promise<string | null> => {
  const { auth } = await loadAuth();
  const u = auth.currentUser;
  return u ? String(await u.getIdToken()) : null;
};
