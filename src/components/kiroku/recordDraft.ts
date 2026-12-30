// src/components/kiroku/recordDraft.ts — 子どもの成長に残す画面の書きかけ（途中で閉じても続きから。端末の localStorage に置く）
//
// 写真は、選んだ時に端末へ写してある（uploadQueue）。ここにはその印だけを置く。残すか「はじめから」を押すと消える。
import type { WorkPhoto } from "../../domain/growth";
import type { When } from "../growth/WorkFields";
import { RECORD_DRAFT } from "../hibi/uploadQueue";

/** 選んだ写真・動画。1枚ずつ別に残すときは、これが1つの記録になる（表と裏などは、写真を2枚以上にまとめられる） */
export interface Shot {
  /** 残すときの記録の id にもなる（もう一度押しても、2つできない） */
  key: string;
  photos: WorkPhoto[];
  /** 撮った日。ドライブの動画などは分からない */
  shot: string | null;
  /** この1枚だけ変えたもの */
  own: { kids?: string[]; when?: When; marks?: string[]; text?: string };
  /** 日記のどの写真か */
  from?: string[];
}

export interface RecordDraft {
  id: string;
  shots: Shot[];
  /** だれの。何人でも。まだなら空 */
  kids: string[];
  /** えらんでいなければ null（写真を撮った日か、今日） */
  when: When | null;
  /** さわっていなければ null（言葉から推し量る） */
  marks: string[] | null;
  title: string;
  body: string;
  mode: "one" | "each" | null;
  /** 直しているときの、元の記録の姿。元が変わっていたら、書きかけは使わない */
  of?: string;
  at: number;
}

const KEEP = 60 * 24 * 60 * 60_000;

/** v3.22 までの書きかけは、1人だけ（childId）で控えてある */
const oldKids = (x: { kids?: unknown; childId?: unknown }): string[] | undefined => (Array.isArray(x.kids) ? x.kids.filter((k): k is string => typeof k === "string") : typeof x.childId === "string" && x.childId ? [x.childId] : undefined);
const upgrade = (d: RecordDraft): RecordDraft => ({
  ...d,
  kids: oldKids(d) ?? [],
  shots: d.shots.map((s) => {
    const { childId: _c, kids: _k, ...own } = (s.own ?? {}) as Shot["own"] & { childId?: string };
    const kids = oldKids(s.own ?? {});
    return { ...s, own: { ...own, ...(kids ? { kids } : {}) } };
  }),
});

export const readRecordDraft = (key: string, of?: string): RecordDraft | null => {
  try {
    const d = JSON.parse(localStorage.getItem(RECORD_DRAFT + key) ?? "null") as RecordDraft | null;
    return d && Array.isArray(d.shots) && typeof d.title === "string" && typeof d.body === "string" && d.of === of && Date.now() - d.at < KEEP ? upgrade(d) : null;
  } catch {
    return null;
  }
};
export const writeRecordDraft = (key: string, d: RecordDraft | null): void => {
  try {
    if (d) localStorage.setItem(RECORD_DRAFT + key, JSON.stringify(d));
    else localStorage.removeItem(RECORD_DRAFT + key);
  } catch {
    /* 控えられなくても、書いて残すことはできる */
  }
};
