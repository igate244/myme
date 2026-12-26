// src/components/linked/linkedImport.ts — ドライブで一度選んだファイル（読書記録・人間図鑑）を読み直して取り込む（2026-12-21）
// どちらのアプリも同じファイルを上書きしていく（ファイルの id は変わらない）ので、覚えたファイルを読めばいつもその時の最新になる。
// 更新日時が前に取り込んだときと同じなら何もしない（読み直さない）。ただし、読み取る項目を増やしたとき（READ_AS を上げたとき）は1回だけ読み直す。
import type { DriveLink, LifeStore } from "../../domain/LifeStore";
import { mergePeople, parseZukanBackup } from "../../domain/people";
import { parseReadingBackup } from "../../domain/readingLog";
import { driveService } from "../../infrastructure/GoogleDriveService";
import { getTodayString } from "../../utils/dateUtils";

export type LinkKind = "reading" | "zukan";
export const LINK_QUERY: Record<LinkKind, string> = { reading: "reading-log_latest", zukan: "ningen-zukan" };

/** 読み方の番号。zukan 2：年の分からない誕生日も月日だけ読む（2026-12-27） */
const READ_AS: Record<LinkKind, number> = { reading: 1, zukan: 2 };

/** 取り込んだら何をしたかの一言、更新がなければ null */
export const importLinked = async (store: LifeStore, kind: LinkKind, link: DriveLink, force: boolean): Promise<{ link: DriveLink; summary: string } | null> => {
  const meta = await driveService.fileMeta(link.id);
  if (meta.trashed) throw new Error("ドライブのファイルがゴミ箱に入っている。選び直してね");
  if (!force && link.importedModified && meta.modifiedTime === link.importedModified && (link.readAs ?? 1) >= READ_AS[kind]) return null;
  const text = await driveService.downloadText(link.id);
  let summary: string;
  if (kind === "reading") {
    const books = parseReadingBackup(text);
    if (books.length === 0) throw new Error("読み終えた本が見つからなかった"); // 空で上書きしない
    await store.saveReadingLog(books, getTodayString());
    summary = `${books.length}作品`;
  } else {
    const add = parseZukanBackup(text);
    const today = getTodayString();
    await store.changePeople((cur) => ({ ...mergePeople(cur, add), picks: cur.picks, importedAt: today }));
    summary = `${add.people.length}人・つながり${add.relations.length}件`;
  }
  const next: DriveLink = { id: link.id, name: meta.name, importedModified: meta.modifiedTime, importedAt: new Date().toISOString(), readAs: READ_AS[kind] };
  await store.saveDriveLink(kind, next);
  return { link: next, summary };
};

/** ISO の日時を「12/21 6:30」に */
export const shortTime = (iso?: string): string => {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
};
