// src/components/kiroku/linkedMovies.ts — もうドライブに入れてある動画を、子どもの成長に載せる（2026-12-30 本人「そのリンクも貼れるといい」）
//
// 動画は動かさず、写しも作らず、消さない。記録には「どの動画か」だけを残す。
// 家族に見せるために、その動画1本だけ、サーバーのアカウントに「読む」を許す（リンクを知っている人に開くのではない）。
// 記録から外したら、その許しも外す。
import { SERVER_BACKUP_ACCOUNT } from "../../config";
import type { LifeStore } from "../../domain/LifeStore";
import type { WorkPhoto } from "../../domain/growth";
import { splitPhoto } from "../../domain/photos";
import { driveService } from "../../infrastructure/GoogleDriveService";
import { growthLogsQ, growthShareQ, worksQ } from "../../store/queries";

/** 貼られた文字から、ドライブのファイルの id。フォルダや、ほかのサービスのリンクは null */
export const driveIdIn = (text: string): string | null => {
  let url: URL;
  try {
    url = new URL(/https?:\/\/\S+/.exec(text)?.[0] ?? "");
  } catch {
    return null;
  }
  if (!["drive.google.com", "docs.google.com", "drive.usercontent.google.com"].includes(url.hostname)) return null;
  const id = /\/file\/(?:u\/\d+\/)?d\/([\w-]{15,})/.exec(url.pathname)?.[1] ?? (/^\/(?:u\/\d+\/)?(?:open|uc|download)$/.test(url.pathname) ? url.searchParams.get("id") : null);
  return id && /^[\w-]{15,}$/.test(id) ? id : null;
};

/** 貼ったリンクが使えない理由 */
export const linkProblem = (text: string): string =>
  /photos\.(app\.goo\.gl|google\.com)/.test(text)
    ? "それはGoogleフォトのリンクだね。フォトの動画は、スマホに保存してから「写真・動画」で付けてね"
    : /drive\.google\.com\/.*folders\//.test(text)
      ? "それはフォルダのリンクだね。動画そのもののリンクを貼るか、空のまま「選ぶ画面を開く」を押してね"
      : "ドライブの動画のリンクではないみたい。空のまま「選ぶ画面を開く」を押しても選べるよ";

/** リンクで載せた動画の、ドライブの id（まだ記録に付けている途中のものは入らない） */
export const linkedIds = (photos: WorkPhoto[] | undefined): string[] => (photos ?? []).flatMap((p) => (p.linked && !p.ref.startsWith("pending:") ? [splitPhoto(p.ref).full] : []));

/** その動画だけ、家族用のサーバーが読めるようにする。共有の用意がまだなら何もしない（「用意する」の時にまとめてする） */
export const letFamilySee = async (store: LifeStore, id: string): Promise<void> => {
  if ((await store.get(growthShareQ)).folderId) await driveService.letReadOne(id, SERVER_BACKUP_ACCOUNT);
};

/** 載せてある動画の全部に、読む許しを付ける（「用意する」を押した時） */
export const letFamilySeeAll = async (store: LifeStore): Promise<void> => {
  const all = [...(await store.get(growthLogsQ)), ...(await store.get(worksQ))].flatMap((x) => linkedIds(x.photos));
  for (const id of new Set(all)) await driveService.letReadOne(id, SERVER_BACKUP_ACCOUNT).catch((e: unknown) => console.warn(e));
};

/** 記録から外した動画の、読む許しを外す。ほかの記録にも載っていれば、そのまま */
export const closeToFamily = async (store: LifeStore, ids: string[]): Promise<void> => {
  if (ids.length === 0) return;
  const used = new Set([...(await store.get(growthLogsQ)), ...(await store.get(worksQ))].flatMap((x) => linkedIds(x.photos)));
  for (const id of ids) if (!used.has(id)) await driveService.stopReadOne(id, SERVER_BACKUP_ACCOUNT).catch((e: unknown) => console.warn(e));
};
