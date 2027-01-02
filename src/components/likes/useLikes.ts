// src/components/likes/useLikes.ts — 好きなものを読む・書く（「知る」の画面で共通）
// 名前と種類は selfQA.collection、日付・どこが好き・いちばんは設定 likes。2か所に書くので、ここでまとめて面倒を見る
import { useMemo } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { NO_LIKES, addKind, againLike, allKinds, dropKind, dropLike, endLike, findKind, likeRows, moveLike, renameKind, setMark, setTop, unsetTop, type LikeRow } from "../../domain/likes";
import type { FavoriteItem, StrategyItem } from "../../domain/models";
import type { CollectionItem } from "../../domain/selfQA";
import { likesQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { useSaving } from "../../store/useSaving";
import { newId } from "../../utils/id";

export interface LikeInput {
  title: string;
  /** 種類の id。新しく作るときは newKind に名前 */
  kind: string;
  newKind?: string;
  note?: string;
  points: string[];
  since?: string;
  top: boolean;
}

export const useLikes = (collection: CollectionItem[], favorites: FavoriteItem[], strategies: StrategyItem[], today: string) => {
  const store = useLifeStore();
  const live = useLive(likesQ);
  const book = live.data ?? NO_LIKES;
  const { saving, error, run } = useSaving();
  const rows = useMemo(() => likeRows(collection, favorites, book, strategies), [collection, favorites, book, strategies]);
  const fail = "保存できなかった。電波のいい所でもう一度やってみて";

  const add = (input: LikeInput): Promise<boolean> => {
    const [id, kindId, at] = [newId(), newId(), Date.now()];
    let kind = input.kind;
    return run(async () => {
      await store.changeLikes((cur) => {
        let next = cur;
        if (input.newKind) {
          next = addKind(next, kindId, input.newKind);
          kind = findKind(next, input.newKind)?.id ?? "other";
        }
        next = setMark(next, [id], { since: input.since, points: input.points });
        return input.top ? setTop(next, kind, [id], today) : next;
      });
      await store.changeSelfQA((qa) => ({ ...qa, collection: [...qa.collection.filter((x) => x.id !== id), { id, cat: kind, title: input.title, note: input.note, createdAt: at }] }));
    }, fail);
  };

  const edit = (row: LikeRow, input: LikeInput): Promise<boolean> =>
    run(async () => {
      const kind = row.item ? input.kind : row.kind;
      const wasTop = row.spans.some((s) => !s.to);
      await store.changeLikes((cur) => {
        // くわしく書いたものの「どこが好き」は、そちらの記録に1か所だけ
        let next = setMark(cur, row.ids, { since: input.since, points: row.fav ? [] : input.points });
        next = moveLike(next, row.kind, kind, row.ids, today);
        if (row.until || (input.top && !(wasTop && kind === row.kind))) return input.top && !row.until ? setTop(next, kind, row.ids, today) : next;
        return !input.top && wasTop ? unsetTop(next, kind, row.ids, today) : next;
      });
      if (row.fav) {
        const { id, userId: _u, createdAt: _c, updatedAt: _d, ...rest } = row.fav;
        if (rest.points.join("\n") !== input.points.join("\n")) await store.updateFavorite(id, { ...rest, points: input.points });
      }
      if (row.item) {
        const id = row.item.id;
        await store.changeSelfQA((qa) => ({ ...qa, collection: qa.collection.map((x) => (x.id === id ? { ...x, cat: kind, title: input.title, note: input.note } : x)) }));
      }
    }, fail);

  /** 名前だけの一覧から消す。くわしく書いたもの・刺さった言葉は、それぞれの画面で消す */
  const remove = (row: LikeRow): Promise<boolean> =>
    run(async () => {
      const id = row.item?.id;
      if (!id) return;
      await store.changeSelfQA((qa) => ({ ...qa, collection: qa.collection.filter((x) => x.id !== id) }));
      // くわしく書いた分が残るなら、印は残す
      if (!row.fav) await store.changeLikes((cur) => dropLike(cur, row.ids));
    }, "消せなかった");

  return {
    loading: live.loading,
    failed: live.error,
    retry: live.retry,
    book,
    kinds: allKinds(book),
    rows,
    saving,
    error,
    add,
    edit,
    remove,
    end: (row: LikeRow) => run(() => store.changeLikes((cur) => endLike(cur, row.kind, row.ids, today)), fail),
    again: (row: LikeRow) => run(() => store.changeLikes((cur) => againLike(cur, row.ids)), fail),
    makeKind: (id: string, label: string) => run(() => store.changeLikes((cur) => addKind(cur, id, label)), fail),
    rename: (id: string, label: string) => run(() => store.changeLikes((cur) => renameKind(cur, id, label)), fail),
    dropKind: (id: string) => run(() => store.changeLikes((cur) => dropKind(cur, id)), "消せなかった"),
  };
};
export type Likes = ReturnType<typeof useLikes>;
