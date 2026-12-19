// src/domain/favorites.ts — 好きなもの・嫌いなものの集計（見つめ直す画面で使う。テスト済みの純粋関数）
import type { FavoriteFeeling, FavoriteGenre, FavoriteItem } from "./models";

export interface PointCount {
  point: string;
  count: number;
  /** そのポイントが付いているもの（好き度・苦手度の高い順） */
  titles: string[];
}

/** 好き（嫌い）に付けたポイントを、多い順に。同数なら好き度の合計が高い順 */
export const pointRanking = (items: FavoriteItem[], feeling: FavoriteFeeling): PointCount[] => {
  const map = new Map<string, { count: number; weight: number; list: FavoriteItem[] }>();
  for (const item of items) {
    if (item.feeling !== feeling) continue;
    for (const point of item.points) {
      const entry = map.get(point) ?? { count: 0, weight: 0, list: [] };
      entry.count += 1;
      entry.weight += item.level;
      entry.list.push(item);
      map.set(point, entry);
    }
  }
  return [...map.entries()]
    .sort((a, b) => b[1].count - a[1].count || b[1].weight - a[1].weight || a[0].localeCompare(b[0]))
    .map(([point, e]) => ({
      point,
      count: e.count,
      titles: [...e.list].sort((a, b) => b.level - a.level).map((i) => i.title),
    }));
};

/** 好きにも嫌いにも出てくるポイント（同じ要素が、ものによって好きにも嫌いにも働いている） */
export const sharedPoints = (items: FavoriteItem[]): { point: string; likes: string[]; dislikes: string[] }[] => {
  const likes = new Map(pointRanking(items, "like").map((p) => [p.point, p.titles]));
  const dislikes = new Map(pointRanking(items, "dislike").map((p) => [p.point, p.titles]));
  return [...likes.keys()]
    .filter((p) => dislikes.has(p))
    .map((point) => ({ point, likes: likes.get(point) ?? [], dislikes: dislikes.get(point) ?? [] }));
};

export interface GenreSummary {
  genre: FavoriteGenre;
  like: number;
  dislike: number;
}

/** ジャンルごとの好き・嫌いの数。一覧に無いジャンル（消したもの）は「その他」にまとめる */
export const genreSummary = (items: FavoriteItem[], genres: FavoriteGenre[]): GenreSummary[] => {
  const known = new Set(genres.map((g) => g.id));
  const rows: GenreSummary[] = genres.map((genre) => ({ genre, like: 0, dislike: 0 }));
  const other: GenreSummary = { genre: OTHER_GENRE, like: 0, dislike: 0 };
  for (const item of items) {
    const row = known.has(item.genreId) ? rows.find((r) => r.genre.id === item.genreId)! : other;
    row[item.feeling] += 1;
  }
  if (other.like + other.dislike > 0) rows.push(other);
  return rows;
};

/** 一覧から消したジャンルのものを入れる箱（データは消さない） */
export const OTHER_GENRE: FavoriteGenre = { id: "__other", label: "その他", icon: "・" };

/** そのもののジャンル。一覧に無ければ「その他」 */
export const genreOf = (item: FavoriteItem, genres: FavoriteGenre[]): FavoriteGenre =>
  genres.find((g) => g.id === item.genreId) ?? OTHER_GENRE;

/** これまでに使ったポイント（入力の候補）。多く使った順 */
export const usedPoints = (items: FavoriteItem[]): string[] => {
  const count = new Map<string, number>();
  for (const item of items) for (const p of item.points) count.set(p, (count.get(p) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([p]) => p);
};

/** 「ポイント」入力欄の文字を分ける（、 , ・ 空白 で区切る） */
export const splitPoints = (text: string): string[] =>
  [...new Set(text.split(/[、,，・\s]+/).map((p) => p.trim()).filter(Boolean))];
