// src/components/linked/linkedImport.ts — ドライブで一度選んだファイル（読書記録・人間図鑑）を読み直して取り込む（2026-12-21）
// どちらのアプリも同じファイルを上書きしていく（ファイルの id は変わらない）ので、覚えたファイルを読めばいつもその時の最新になる。
// 更新日時が前に取り込んだときと同じなら何もしない（読み直さない）。
import type { DriveLink, LifeStore } from "../../domain/LifeStore";
import { mergePeople, parseZukanBackup } from "../../domain/people";
import { parseReadingBackup } from "../../domain/readingLog";
import { driveService } from "../../infrastructure/GoogleDriveService";
import { setPeopleCache } from "../people/usePeople";
import { todayString } from "../strategy/common";

export type LinkKind = "reading" | "zukan";
export const LINK_QUERY: Record<LinkKind, string> = { reading: "reading-log_latest", zukan: "ningen-zukan" };

/** 取り込んだら何をしたかの一言、更新がなければ null */
export const importLinked = async (store: LifeStore, kind: LinkKind, link: DriveLink, force: boolean): Promise<{ link: DriveLink; summary: string } | null> => {
  const meta = await driveService.fileMeta(link.id);
  if (meta.trashed) throw new Error("ドライブのファイルがゴミ箱に入っている。選び直してね");
  if (!force && link.importedModified && meta.modifiedTime === link.importedModified) return null;
  const text = await driveService.downloadText(link.id);
  let summary: string;
  if (kind === "reading") {
    const books = parseReadingBackup(text);
    await store.saveReadingLog(books, todayString());
    summary = `${books.length}作品`;
  } else {
    const add = parseZukanBackup(text);
    const cur = await store.getPeople();
    const merged = { ...mergePeople(cur, add), picks: cur.picks, importedAt: todayString() };
    await store.savePeople(merged);
    setPeopleCache(merged);
    summary = `${add.people.length}人・つながり${add.relations.length}件`;
  }
  const next: DriveLink = { id: link.id, name: meta.name, importedModified: meta.modifiedTime, importedAt: new Date().toISOString() };
  await store.saveDriveLink(kind, next);
  return { link: next, summary };
};

/** ISO の日時を「12/21 6:30」に */
export const shortTime = (iso?: string): string => {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
};
