// src/components/people/PeopleImportCard.tsx — 人間図鑑から人と関係性を取り込む（設定の中、2026-12-21）
// 人間図鑑アプリは変えない。ドライブの「人間図鑑」フォルダの ningen-zukan-data.json か、図鑑の「書き出し」のファイルを選ぶ。
// 入るのは名前・よみ・呼び名・誕生日・区分・所属・関係だけ（連絡先・メモ・記録・写真は入れない）。取り込んだあとは MYME で直す。
// もう一度取り込むと、同じ名前の人はまとめ、MYMEで直した項目は残す。
import React, { useRef, useState } from "react";
import { mergePeople, parseZukanBackup, PeopleImportError } from "../../domain/people";
import { getTodayString } from "../../utils/dateUtils";
import DriveLinkRow from "../linked/DriveLinkRow";
import { cardStyle, secondaryButtonStyle, errorTextStyle, TEXT_MAIN, TEXT_SUB, TEXT_MUTED, ACCENT } from "../uiStyles";
import { openPerson, usePeople } from "./usePeople";

const PeopleImportCard: React.FC = () => {
  const { book, change } = usePeople();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onFile = async (file: File): Promise<void> => {
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      const add = parseZukanBackup(await file.text());
      if (add.people.length === 0) throw new PeopleImportError("人が見つからなかった");
      const today = getTodayString();
      await change((cur) => ({ ...mergePeople(cur, add), picks: cur.picks, importedAt: today }));
      const n = (c: string): number => add.people.filter((p) => p.category === c).length;
      setMsg(`${add.people.length}人（家族・親族 ${n("family")}・仕事 ${n("work")}・友人・知人 ${n("friend")}）と、つながり ${add.relations.length}件を取り込んだ`);
    } catch (e) {
      console.error(e);
      setError(e instanceof PeopleImportError ? e.message : "取り込めなかった");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div style={{ ...cardStyle, margin: "16px 0 0", padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
      <span style={{ fontSize: "0.95rem", fontWeight: 700, color: TEXT_MAIN }}>人間図鑑から取り込む</span>
      <span style={{ fontSize: "0.78rem", color: TEXT_SUB, lineHeight: 1.7 }}>
        ドライブの「人間図鑑」フォルダの ningen-zukan-data.json を最初に1回だけ選べば、あとは更新があれば自動で取り込む（同じ名前の人はまとめ、MYMEで直したところは残す）。日記の名前を押すとその人のページが開き、声で日記・日記に聞く・自分についてAIに聞くでも誰の話かが伝わる。
      </span>
      {book.people.length > 0 && (
        <span style={{ fontSize: "0.78rem", color: ACCENT }}>
          今は {book.people.length}人{book.importedAt ? `（最後に取り込んだのは ${book.importedAt.replaceAll("-", "/")}）` : ""}
        </span>
      )}
      {msg && <span style={{ fontSize: "0.82rem", color: ACCENT }}>{msg}</span>}
      {error && <p style={errorTextStyle}>{error}</p>}
      <DriveLinkRow kind="zukan" />
      <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} style={{ ...secondaryButtonStyle, fontSize: "0.8rem" }}>
        {busy ? "取り込み中…" : "端末のファイルから選ぶ"}
      </button>
      {book.people.length > 0 && (
        <button type="button" onClick={() => openPerson({ kind: "list" })} style={secondaryButtonStyle}>
          人の一覧を見る
        </button>
      )}
      <span style={{ fontSize: "0.7rem", color: TEXT_MUTED }}>人間図鑑のデータは変わらない。入るのは名前・よみ・誕生日・区分・所属・関係だけで、連絡先やメモは入れない。</span>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onFile(f);
        }}
      />
    </div>
  );
};

export default PeopleImportCard;
