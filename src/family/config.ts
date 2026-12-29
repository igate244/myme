// src/family/config.ts — 家族用アプリの名前とアドレス。変えるときは app.json だけを直す（画面・アイコンの下の名前・公開先が全部ここから）
import app from "./app.json";

export const FAMILY_APP = { name: app.name, tagline: app.tagline, url: app.site ? `https://${app.site}.web.app/` : null };
/** 家族に送るアドレス。LINE の中の画面では Google のログインができないので、LINE にいつものブラウザで開いてもらう印を付ける */
export const inviteUrl = (): string | null => FAMILY_APP.url && `${FAMILY_APP.url}?openExternalBrowser=1`;
