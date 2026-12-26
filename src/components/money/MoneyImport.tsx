// src/components/money/MoneyImport.tsx — マネフォの CSV を選んで取り込むシート
//
// MYME は本人が選んだドライブのファイルしか読めない（drive.file）ので、出し直すたびに選んでもらう。
// 選ぶ → 何が変わるか（増えた・直った・消えた）を見せる → 押したら入れる。
import React, { useRef, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { decodeCsv, MoneyImportError, parseMoneyCsv, planImport, type MoneyFile, type YearChange } from "../../domain/money";
import { balanceChange, isBalanceCsv, mergeBalance, NO_BALANCE, parseBalanceCsv, type Balance, type BalanceChange } from "../../domain/moneyBalance";
import { driveService } from "../../infrastructure/GoogleDriveService";
import { pickDriveCsv } from "../../infrastructure/drivePicker";
import { moneyBalanceQ, moneyQ } from "../../store/queries";
import { ACCENT, errorTextStyle, LINE, modalContentStyle, modalOverlayStyle, primaryButtonStyle, secondaryButtonStyle, sectionTitleStyle, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, WARN_COLOR } from "../uiStyles";
import BalanceSource from "./BalanceSource";

/** 選んだファイルの中身。入出金と残高のCSVは、見出しを見て分ける */
interface Picked {
  files: MoneyFile[];
  balance: Balance | null;
}
type Loaded = MoneyFile | { modified: number; balance: Balance };
type Step = { kind: "choose" } | { kind: "busy"; text: string } | { kind: "check"; picked: Picked; years: YearChange[]; days: BalanceChange | null };

const read = (name: string, modified: number, bytes: ArrayBuffer): Loaded => {
  try {
    const text = decodeCsv(bytes);
    if (isBalanceCsv(text)) {
      const balance = parseBalanceCsv(text);
      if (balance.points.length === 0) throw new MoneyImportError("残高が1日分も入っていない");
      return { modified, balance };
    }
    const rows = parseMoneyCsv(text);
    if (rows.length === 0) throw new MoneyImportError("明細が1件も入っていない");
    return { name, modified, rows };
  } catch (e) {
    if (e instanceof MoneyImportError) throw new MoneyImportError(`${name}：${e.message}`);
    throw e;
  }
};

const sort = (list: Loaded[]): Picked => ({
  files: list.filter((f): f is MoneyFile => "rows" in f),
  balance: list
    .filter((f): f is Exclude<Loaded, MoneyFile> => "balance" in f)
    .sort((a, b) => a.modified - b.modified)
    .reduce<Balance | null>((all, f) => mergeBalance(all ?? NO_BALANCE, f.balance), null),
});
const daysText = (d: BalanceChange): string => {
  const range = `${d.from.slice(0, 7).replace("-", "/")}〜${d.to.slice(0, 7).replace("-", "/")}`;
  if (d.added === 0 && d.changed === 0) return `${range}　前と同じ`;
  return `${range}　${[d.added && `増えた ${d.added.toLocaleString()}日分`, d.changed && `直った ${d.changed.toLocaleString()}日分`].filter(Boolean).join("・")}`;
};

/** 「増えた12件・直った3件・消えた1件」 */
const changeText = (y: YearChange): string => {
  if (!y.again) return `${y.total.toLocaleString()}件（はじめて）`;
  const parts = [y.added && `増えた ${y.added.toLocaleString()}件`, y.changed && `直った ${y.changed.toLocaleString()}件`, y.removed && `消えた ${y.removed.toLocaleString()}件`].filter(Boolean);
  return parts.length > 0 ? parts.join("・") : "前と同じ";
};
const looksOld = (y: YearChange): boolean => y.removed >= 10 && y.removed > y.added;

/** children は、取り込みと一緒に見直すもの（二重かもの知らせ・家計簿として見る最初の年）。最初の画面の下に出す */
const MoneyImport: React.FC<{ onClose: () => void; onDone: (year: number | null) => void; children?: React.ReactNode }> = ({ onClose, onDone, children }) => {
  const store = useLifeStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>({ kind: "choose" });
  const [error, setError] = useState<string | null>(null);

  const start = async (load: () => Promise<Loaded[] | null>, failed: string): Promise<void> => {
    setError(null);
    try {
      const files = await load();
      if (!files || files.length === 0) {
        setStep({ kind: "choose" });
        return;
      }
      const picked = sort(files);
      const days = picked.balance ? balanceChange(await store.get(moneyBalanceQ), picked.balance) : null;
      setStep({ kind: "check", picked, years: picked.files.length > 0 ? planImport(await store.get(moneyQ), picked.files).years : [], days });
    } catch (e) {
      console.error(e);
      setStep({ kind: "choose" });
      setError(e instanceof MoneyImportError ? e.message : failed);
    }
  };

  const fromDrive = (): Promise<void> =>
    start(async () => {
      const picked = await pickDriveCsv();
      if (!picked) return null;
      const files: Loaded[] = [];
      for (const [i, p] of picked.entries()) {
        setStep({ kind: "busy", text: picked.length > 1 ? `読み込み中… ${i + 1}/${picked.length}` : "読み込み中…" });
        const meta = await driveService.fileMeta(p.id);
        files.push(read(meta.name, Date.parse(meta.modifiedTime) || 0, await driveService.downloadBytes(p.id)));
      }
      return files;
    }, "ドライブから読めなかった。もう一度やるか、「スマホのファイルから選ぶ」でも取り込める");

  const fromPhone = (list: File[]): Promise<void> =>
    start(async () => {
      setStep({ kind: "busy", text: "読み込み中…" });
      return Promise.all(list.map(async (f) => read(f.name, f.lastModified, await f.arrayBuffer())));
    }, "ファイルを読めなかった");

  const save = async (check: Extract<Step, { kind: "check" }>): Promise<void> => {
    const { picked, years } = check;
    setStep({ kind: "busy", text: "取り込み中…" });
    setError(null);
    try {
      if (picked.balance) await store.importBalance(picked.balance);
      const done = picked.files.length > 0 ? await store.importMoney(picked.files) : null;
      onDone(done ? (done.years[0]?.year ?? years[0].year) : null);
    } catch (e) {
      console.error(e);
      setStep(check);
      setError("取り込めなかった。前の記録はそのまま。電波のいい所でもう一度押してね");
    }
  };

  const busy = step.kind === "busy";
  return (
    <div style={modalOverlayStyle} onClick={busy ? undefined : onClose}>
      <div style={modalContentStyle} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="マネフォのCSVを取り込む">
        <h2 style={sectionTitleStyle}>マネフォのCSVを取り込む</h2>
        {error && <p style={{ ...errorTextStyle, margin: "0 0 12px" }}>{error}</p>}

        {step.kind === "busy" && <p style={{ textAlign: "center", color: TEXT_SUB, padding: "24px 0" }}>{step.text}</p>}

        {step.kind === "choose" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <ol style={{ margin: "0 0 6px", paddingLeft: "1.4em", color: TEXT_SUB, fontSize: "0.86rem", lineHeight: 1.8 }}>
              <li>マネフォのアプリで、左上のアイコン →「入出金データをダウンロード」→ 年を選ぶ</li>
              <li>ドライブの「マネフォ」フォルダに保存する</li>
              <li>下のボタンでそのファイルを選ぶ（何年分でもまとめて選べる）</li>
            </ol>
            <div style={{ margin: "0 0 6px" }}>
              <p style={{ margin: 0, color: TEXT_SUB, fontSize: "0.86rem" }}>
                <strong style={{ color: TEXT_MAIN }}>残高の推移</strong>は別のCSV。入れるボタンは同じ。
              </p>
              <BalanceSource />
            </div>
            <button type="button" onClick={() => void fromDrive()} style={primaryButtonStyle}>
              ドライブから選ぶ
            </button>
            <button type="button" onClick={() => fileRef.current?.click()} style={secondaryButtonStyle}>
              スマホのファイルから選ぶ
            </button>
            {children}
            <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, border: "none", color: TEXT_MUTED }}>
              閉じる
            </button>
          </div>
        )}

        {step.kind === "check" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ maxHeight: "46dvh", overflowY: "auto" }}>
              {step.days && (
                <div style={{ display: "flex", gap: 12, alignItems: "baseline", padding: "8px 0", borderBottom: step.years.length > 0 ? `1px solid ${LINE}` : "none" }}>
                  <span style={{ fontWeight: 700, color: TEXT_MAIN, flexShrink: 0 }}>残高</span>
                  <span style={{ fontSize: "0.86rem", color: TEXT_SUB }}>{daysText(step.days)}</span>
                </div>
              )}
              {step.years.map((y, i) => (
                <div key={y.year} style={{ display: "flex", gap: 12, alignItems: "baseline", padding: "8px 0", borderTop: i === 0 ? "none" : `1px solid ${LINE}` }}>
                  <span style={{ fontWeight: 700, color: TEXT_MAIN, flexShrink: 0 }}>{y.year}年</span>
                  <span style={{ fontSize: "0.86rem", color: TEXT_SUB }}>{changeText(y)}</span>
                </div>
              ))}
            </div>
            {step.years.some(looksOld) && <p style={{ margin: 0, fontSize: "0.82rem", color: WARN_COLOR }}>前に取り込んだときより明細が減る年がある。古いファイルを選んでいないか見てね。</p>}
            <p style={{ margin: 0, fontSize: "0.78rem", color: TEXT_MUTED }}>{step.years.length > 0 ? "選んだファイルに入っている年だけが入れかわる。" : "同じ日は新しいほうになって、ほかの日は残る。"}</p>
            <button type="button" onClick={() => void save(step)} style={primaryButtonStyle}>
              取り込む
            </button>
            <button type="button" onClick={() => setStep({ kind: "choose" })} style={{ ...secondaryButtonStyle, color: ACCENT }}>
              選び直す
            </button>
          </div>
        )}

        <input
          ref={fileRef}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            const list = [...(e.target.files ?? [])];
            e.target.value = "";
            if (list.length > 0) void fromPhone(list);
          }}
        />
      </div>
    </div>
  );
};

export default MoneyImport;
