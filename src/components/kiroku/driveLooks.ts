// src/components/kiroku/driveLooks.ts — ドライブで開く動画を、共有している家族だけが見られるようにする（2026-12-30 本人が「ドライブで開く」を選んだ）
//
// ・許すのは、共有している人のアドレスだけ・その動画1本だけ・見ることだけ。「リンクを知っている全員」には開かない。お知らせのメールも出さない。
// ・MYME が付けた許しだけを videoLooks に控えて、共有から外した時・記録から外した時に、その分だけを外す。
//   もとから見られた人（本人が前に自分で共有した相手など）は "own" とだけ控えて、さわらない。
// ・何度動かしても同じ結果になるので、つながっていない時は何もせず、次につながった時にそろえる。
import { SERVER_BACKUP_ACCOUNT } from "../../config";
import type { LifeStore } from "../../domain/LifeStore";
import { opensInDrive, type WorkPhoto } from "../../domain/growth";
import { sharedWith, type SharePerson, type VideoLook } from "../../domain/growthShare";
import { splitPhoto } from "../../domain/photos";
import { driveService } from "../../infrastructure/GoogleDriveService";
import { growthLogsQ, growthShareQ, videoLooksQ, worksQ } from "../../store/queries";

/** ドライブで開く動画の id と、リンクで付けたものか（まだ上がっていないものは入らない） */
const openIds = (lists: Array<WorkPhoto[] | undefined>): Map<string, boolean> =>
  new Map(lists.flatMap((l) => (l ?? []).flatMap((p): Array<[string, boolean]> => (opensInDrive(p) && !p.ref.startsWith("pending:") ? [[splitPhoto(p.ref).full, p.linked === true]] : []))));

/** 今の共有に合わせるには、だれに付けて、だれの分を外すか */
export const lookPlan = (people: SharePerson[], look: VideoLook | undefined): { add: SharePerson[]; drop: string[] } => {
  const have = look?.people ?? {};
  return { add: people.filter((p) => !have[p.id]), drop: Object.keys(have).filter((id) => !people.some((p) => p.id === id)) };
};

const run = async (store: LifeStore, again: boolean): Promise<number> => {
  if (store.backend.kind !== "cloud" || !driveService.isSignedIn) return 0;
  const files = openIds([...(await store.get(growthLogsQ)), ...(await store.get(worksQ))].map((x) => x.photos));
  const looks = await store.get(videoLooksQ);
  const people = sharedWith(await store.get(growthShareQ));
  let missed = 0;
  for (const id of new Set([...files.keys(), ...looks.keys()])) {
    const old = looks.get(id);
    const used = files.has(id);
    const { add, drop } = lookPlan(used ? people : [], old);
    const fix = again && used && people.length > 0;
    if (old && used && add.length + drop.length === 0 && !fix) continue;
    if (old?.shut && !again && drop.length === 0) continue; // 持ち主がほかの人の動画。何度もためさない
    try {
      // v3.21 までは、この動画をサーバーが読めるようにしていた。もう通さないので、その許しは外す
      if (!old && files.get(id)) await driveService.stopReadOne(id, SERVER_BACKUP_ACCOUNT);
      const now: Record<string, string> = { ...(old?.people ?? {}) };
      for (const who of drop) {
        if (now[who] !== "own") await driveService.stopLook(id, now[who]);
        delete now[who];
      }
      let shut = false;
      let failed = false;
      const keep = (): Promise<void> => store.saveVideoLook(id, { people: { ...now }, ...(shut ? { shut: true as const } : {}) });
      for (const p of fix ? people : add) {
        const got = await driveService.letLook(id, p.email).catch((e: unknown) => (console.warn(e), null));
        if (got === null) failed = true; // その人の分だけ、次にもう一度
        else if (got === "shut") {
          shut = true;
          delete now[p.id];
        } else if (got !== "own" || !now[p.id]) {
          // 前に MYME が付けたものは、今あるからといって "own" に変えない（あとで外せなくなる）
          now[p.id] = got;
          await keep(); // 付けたらすぐ控える。途中で閉じても、あとで外せるように
        }
      }
      if (shut || failed) missed += 1;
      if (used) await keep();
      else await store.dropVideoLook(id);
    } catch (e) {
      console.warn(e); // できなかった分は、次につながった時にもう一度
      if (used) missed += 1;
    }
  }
  return missed;
};

let last: Promise<unknown> = Promise.resolve();
/** 今の共有と記録に、許しをそろえる。again は、付いているはずのものも確かめ直す。返り値は、許しを付けられなかった動画の数 */
export const syncLooks = (store: LifeStore, again = false): Promise<number> => {
  const next = last.catch(() => undefined).then(() => run(store, again));
  last = next;
  return next;
};
/** 記録を直した・消したあとに。待たせない */
export const syncLooksLater = (store: LifeStore): void => void syncLooks(store).catch((e: unknown) => console.warn(e));
