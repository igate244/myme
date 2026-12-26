// src/components/money/MoneyImport.tsx — マネフォの CSV を選んで取り込むシート
//
// MYME は本人が選んだドライブのファイルしか読めない（drive.file）ので、出し直すたびに選んでもらう。
// 選ぶ → 何が変わるか（増えた・直った・消えた）を見せる → 押したら入れる。
import React, { useRef, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { decodeCsv, MoneyImportError, parseMoneyCsv, planImport, type MoneyFile, type YearChange } from "../../domain/money";
import { driveService } from "../../infrastructure/GoogleDriveService";
import { pickDriveCsv } from "../../infrastructure/drivePicker";
import { moneyQ } from "../../store/queries";
import { ACCENT, errorTextStyle, LINE, modalContentStyle, modalOverlayStyle, primaryButtonStyle, secondaryButtonStyle, sectionTitleStyle, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, WARN_COLOR } from "../uiStyles";

type Step = { kind: "choose" } | { kind: "busy"; text: string } | { kind: "check"; files: MoneyFile[]; years: YearChange[] };

const read = (name: string, modified: number, bytes: ArrayBuffer): MoneyFile => {
  try {
    const rows = parseMoneyCsv(decodeCsv(bytes));
    if (rows.length === 0) throw new MoneyImportError("明細が1件も入っていない");
    return { name, modified, rows };
  } catch (e) {
    if (e instanceof MoneyImportError) throw new MoneyImportError(`${name}：${e.message}`);
    throw e;
  }
};

/** 「増えた12件・直った3件・消えた1件」 */
const changeText = (y: YearChange): string => {
  if (!y.again) return `${y.total.toLocaleString()}件（はじめて）`;
  const parts = [y.added && `増えた ${y.added.toLocaleString()}件`, y.changed && `直った ${y.changed.toLocaleString()}件`, y.removed && `消えた ${y.removed.toLocaleString()}件`].filter(Boolean);
  return parts.length > 0 ? parts.join("・") : "前と同じ";
};
const looksOld = (y: YearChange): boolean => y.removed >= 10 && y.removed > y.added;

const MoneyImport: React.FC<{ onClose: () => void; onDone: (year: number) => void }> = ({ onClose, onDone }) => {
  const store = useLifeStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>({ kind: "choose" });
  const [error, setError] = useState<string | null>(null);

  const start = async (load: () => Promise<MoneyFile[] | null>, failed: string): Promise<void> => {
    setError(null);
    try {
      const files = await load();
      if (!files || files.length === 0) {
        setStep({ kind: "choose" });
        return;
      }
      setStep({ kind: "check", files, years: planImport(await store.get(moneyQ), files).years });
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
      const files: MoneyFile[] = [];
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

  const save = async (files: MoneyFile[], years: YearChange[]): Promise<void> => {
    setStep({ kind: "busy", text: "取り込み中…" });
    setError(null);
    try {
      const done = await store.importMoney(files);
      onDone(done.years[0]?.year ?? years[0].year);
    } catch (e) {
      console.error(e);
      setStep({ kind: "check", files, years });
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
            <button type="button" onClick={() => void fromDrive()} style={primaryButtonStyle}>
              ドライブから選ぶ
            </button>
            <button type="button" onClick={() => fileRef.current?.click()} style={secondaryButtonStyle}>
              スマホのファイルから選ぶ
            </button>
            <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, border: "none", color: TEXT_MUTED }}>
              閉じる
            </button>
          </div>
        )}

        {step.kind === "check" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ maxHeight: "46dvh", overflowY: "auto" }}>
              {step.years.map((y, i) => (
                <div key={y.year} style={{ display: "flex", gap: 12, alignItems: "baseline", padding: "8px 0", borderTop: i === 0 ? "none" : `1px solid ${LINE}` }}>
                  <span style={{ fontWeight: 700, color: TEXT_MAIN, flexShrink: 0 }}>{y.year}年</span>
                  <span style={{ fontSize: "0.86rem", color: TEXT_SUB }}>{changeText(y)}</span>
                </div>
              ))}
            </div>
            {step.years.some(looksOld) && <p style={{ margin: 0, fontSize: "0.82rem", color: WARN_COLOR }}>前に取り込んだときより明細が減る年がある。古いファイルを選んでいないか見てね。</p>}
            <p style={{ margin: 0, fontSize: "0.78rem", color: TEXT_MUTED }}>選んだファイルに入っている年だけが入れかわる。</p>
            <button type="button" onClick={() => void save(step.files, step.years)} style={primaryButtonStyle}>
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
