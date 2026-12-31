// src/components/kiroku/recordDraft.ts — 子どもの成長に残す画面の書きかけ（途中で閉じても続きから。端末の localStorage に置く）
//
// 写真は、選んだ時に端末へ写してある（uploadQueue）。ここにはその印だけを置く。残すか「はじめから」を押すと消える。
import type { RecordDraft, Shot } from "../growth/RecordForm";
import { RECORD_DRAFT } from "../hibi/uploadQueue";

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
