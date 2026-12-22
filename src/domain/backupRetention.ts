// ドライブのバックアップをどれだけ残すか（世代の残し方）。
// ・直近24時間の分は全部
// ・直近7日は1日に1つ（その日の一番新しいもの）
// ・それより前は1か月に1つ（その月の一番新しいもの）。月の分は上限なし（文字だけなので軽い）
// ・手動で取った分は新しい10個を必ず残す
// 間違えて書き換えたのに後から気づいても、前の月の状態まで戻れるようにするため。

export interface BackupLike {
  id: string;
  name: string;
  createdTime: string;
}

const DAY = 24 * 60 * 60 * 1000;
export const KEEP_ALL_MS = DAY;
export const KEEP_DAILY_DAYS = 7;
export const KEEP_MANUAL = 10;

const pad = (n: number): string => String(n).padStart(2, "0");
const dayKey = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monthKey = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

/** 消してよいバックアップを返す（残すものは返さない）。日付が読めないものは消さない。 */
export const staleBackups = <T extends BackupLike>(files: T[], now: number = Date.now()): T[] => {
  const dated = files
    .map((f) => ({ f, t: new Date(f.createdTime).getTime() }))
    .filter((x) => !Number.isNaN(x.t))
    .sort((a, b) => b.t - a.t);

  const keep = new Set<string>();
  const days = new Set<string>();
  const months = new Set<string>();
  let manual = 0;

  for (const { f, t } of dated) {
    const d = new Date(t);
    const age = now - t;
    if (/Manual/.test(f.name) && manual < KEEP_MANUAL) {
      manual++;
      keep.add(f.id);
    }
    if (age < KEEP_ALL_MS) {
      keep.add(f.id);
      days.add(dayKey(d));
      continue;
    }
    if (age < KEEP_DAILY_DAYS * DAY) {
      const k = dayKey(d);
      if (!days.has(k)) {
        days.add(k);
        keep.add(f.id);
      }
      continue;
    }
    const m = monthKey(d);
    if (!months.has(m)) {
      months.add(m);
      keep.add(f.id);
    }
  }
  return dated.map((x) => x.f).filter((f) => !keep.has(f.id));
};
