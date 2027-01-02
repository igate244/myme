// src/components/likes/LikeSheet.tsx — 好きなものを足す・直すシート
// 名前を置くだけで足せる。種類は入っていて、どこが好き・いつから・いちばんは、付けたい時だけ。足したあとも開いたままで続けて足せる
import React, { useRef, useState } from "react";
import { LIKE_KINDS, cleanLabel, whenText, type LikeKind, type LikeRow } from "../../domain/likes";
import PickChip from "../PickChip";
import { Shell } from "../jibun/Sheets";
import { ACCENT, DANGER_COLOR, LINE, LINE_2, SOLID, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, inputStyle, primaryButtonStyle, secondaryButtonStyle } from "../uiStyles";
import type { LikeInput } from "./useLikes";

const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };
const link: React.CSSProperties = { background: "transparent", border: "none", color: TEXT_SUB, padding: "6px 0", fontSize: "0.84rem", textAlign: "left" };
const chips: React.CSSProperties = { display: "flex", flexWrap: "wrap", gap: 7 };
const dashed: React.CSSProperties = { minHeight: 34, padding: "7px 13px", borderRadius: 999, border: `1px dashed ${ACCENT}66`, background: "transparent", color: ACCENT, fontSize: "0.84rem", lineHeight: 1.3 };
const small: React.CSSProperties = { ...inputStyle, width: "auto", minWidth: 0, flex: "1 1 130px", padding: "7px 12px", fontSize: "0.95rem" };
const bigInput: React.CSSProperties = { width: "100%", boxSizing: "border-box", background: "transparent", border: "none", borderBottom: `1px solid ${ACCENT}88`, borderRadius: 0, outline: "none", color: TEXT_MAIN, fontSize: "1.4rem", fontWeight: 500, padding: "4px 0 9px", fontFamily: "inherit" };
const head: React.CSSProperties = { fontSize: "0.8rem", color: TEXT_MUTED };

/** 名前を1つ書いて足す小さい欄 */
const AddWord: React.FC<{ label: string; placeholder: string; before?: string; onAdd: (word: string) => void; onClose: () => void }> = ({ label, placeholder, before, onAdd, onClose }) => {
  const [v, setV] = useState("");
  const done = (): void => {
    if (v.trim()) onAdd(v.trim());
    onClose();
  };
  return (
    <span style={{ display: "flex", alignItems: "center", gap: 8, flex: "1 1 100%" }}>
      {before && <span style={{ color: TEXT_SUB, whiteSpace: "nowrap" }}>{before}</span>}
      <input
        autoFocus
        aria-label={label}
        value={v}
        maxLength={20}
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
          e.preventDefault();
          done();
        }}
        placeholder={placeholder}
        enterKeyHint="done"
        style={small}
      />
      <button type="button" onClick={done} style={{ ...secondaryButtonStyle, padding: "8px 14px", whiteSpace: "nowrap" }}>
        {v.trim() ? "決める" : "やめる"}
      </button>
    </span>
  );
};

type Props = {
  row: LikeRow | null;
  /** 足す種類（空なら、ここで選んでもらう。新しい種類なら newKind に名前） */
  kind: string;
  newKind?: string;
  title?: string;
  kinds: LikeKind[];
  words: string[];
  /** 今のいちばん（選んだもの） */
  topTitle: (kind: string) => string | undefined;
  today: string;
  saving: boolean;
  onAdd: (input: LikeInput) => Promise<boolean>;
  onSave: (input: LikeInput) => void;
  onEnd: () => void;
  onAgain: () => void;
  onDelete?: () => void;
  /** くわしく書いた分（理由や度合い・出どころ）を開く */
  detail?: { text?: string; label: string; open: () => void };
  onClose: () => void;
};

const LikeSheet: React.FC<Props> = ({ row, kind: firstKind, newKind: firstNew, title: firstTitle, kinds, words, topTitle, today, saving, onAdd, onSave, onEnd, onAgain, onDelete, detail, onClose }) => {
  const [title, setTitle] = useState(row?.title ?? firstTitle ?? "");
  const [kind, setKind] = useState(row?.kind ?? firstKind);
  const [newKind, setNewKind] = useState(firstNew);
  const [making, setMaking] = useState(false);
  /** 種類が決まって開いたときは、えらぶ所をたたんでおく */
  const [choosing, setChoosing] = useState(!row && !firstKind && !firstNew);
  const [note, setNote] = useState(row?.note ?? "");
  const [noting, setNoting] = useState(Boolean(row?.note));
  const [points, setPoints] = useState<string[]>(row?.points ?? []);
  const [adding, setAdding] = useState(false);
  const isTop = Boolean(row?.spans.some((s) => !s.to));
  const [top, setTop] = useState(isTop);
  const [since, setSince] = useState<string | undefined>(row ? row.since : today);
  const [dating, setDating] = useState(false);
  const [added, setAdded] = useState<string[]>([]);
  const ref = useRef<HTMLInputElement>(null);

  // 作った種類が一覧に入ったあとは、その1つを選んだ印にする
  const picked = newKind ? kinds.find((k) => k.label === newKind)?.id : kind;
  const label = newKind ?? kinds.find((k) => k.id === kind)?.label ?? "〇〇";
  const ready = Boolean(title.trim()) && Boolean(kind || newKind);
  const fixed = Boolean(row && !row.item); // くわしく書いたもの・刺さった言葉は、名前をここでは直さない
  const choices = [...new Set([...points, ...words])].slice(0, Math.max(8, points.length));
  const before = topTitle(kind);
  const year = Number(today.slice(0, 4));
  const [y, m] = (since ?? "").split("-");

  const submit = async (): Promise<void> => {
    const name = title.trim();
    if (!ready || saving) return;
    const input: LikeInput = { title: name, kind, newKind, note: note.trim() || undefined, points, since, top };
    if (row) {
      onSave(input);
      return;
    }
    if (!(await onAdd(input))) return;
    setAdded((a) => [...a, name]);
    setTitle("");
    setNote("");
    setNoting(false);
    setPoints([]);
    setTop(false);
    ref.current?.focus();
  };

  return (
    <Shell onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
            <span style={{ ...head, ...wrap }}>{row?.until ? "前に" : ""}好き{row?.until ? "だった" : "な"}{label}</span>
            {!fixed && !choosing && <button type="button" onClick={() => setChoosing(true)} style={{ ...link, padding: "2px 0", marginLeft: "auto", color: ACCENT, fontSize: "0.8rem", whiteSpace: "nowrap" }}>種類を変える</button>}
          </div>
          {fixed ? (
            <span style={{ display: "block", fontSize: "1.25rem", fontWeight: 500, lineHeight: 1.5, whiteSpace: "pre-wrap", ...wrap }}>{row?.title}</span>
          ) : (
            <input
              ref={ref}
              aria-label={`好きな${label}`}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={LIKE_KINDS.find((k) => k.id === kind && !newKind)?.hint ?? "名前だけでいい"}
              autoFocus={!row}
              enterKeyHint="done"
              style={bigInput}
            />
          )}
          {title.trim() && !ready && <span role="status" style={{ display: "block", fontSize: "0.8rem", color: ACCENT, marginTop: 8 }}>下から種類を1つ選んでね</span>}
          {added.length > 0 && <span role="status" style={{ display: "block", fontSize: "0.8rem", color: ACCENT, marginTop: 8, ...wrap }}>足した：{added.join("、")}</span>}
        </div>

        {!fixed && choosing && (
          <div role="group" aria-label="種類" style={chips}>
            {kinds.map((k) => (
              <PickChip key={k.id} on={k.id === picked} onClick={() => { setKind(k.id); setNewKind(undefined); }}>
                {k.label}
              </PickChip>
            ))}
            {newKind && !picked && <PickChip on onClick={() => setMaking(true)}>{newKind}</PickChip>}
            {!row && !making && <button type="button" onClick={() => setMaking(true)} style={dashed}>＋ 作る</button>}
            {making && (
              <AddWord
                label="新しい種類"
                before="好きな"
                placeholder="例：匂い"
                onClose={() => setMaking(false)}
                onAdd={(w) => {
                  const name = cleanLabel(w);
                  const have = kinds.find((k) => k.label === name);
                  if (have) setKind(have.id);
                  setNewKind(have || !name ? undefined : name);
                }}
              />
            )}
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={head}>どこが好き？（なくていい）</span>
          <div role="group" aria-label="どこが好き" style={chips}>
            {choices.map((w) => (
              <PickChip key={w} many on={points.includes(w)} onClick={() => setPoints((p) => (p.includes(w) ? p.filter((x) => x !== w) : [...p, w]))}>
                {w}
              </PickChip>
            ))}
            {!adding && <button type="button" aria-label="どこが好きかを書く" onClick={() => setAdding(true)} style={dashed}>＋</button>}
            {adding && <AddWord label="どこが好きか" placeholder="短い言葉で。例：静か" onAdd={(w) => setPoints((p) => (p.includes(w) ? p : [...p, w]))} onClose={() => setAdding(false)} />}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 16px" }}>
            {!row?.until && <PickChip many on={top} onClick={() => setTop(!top)}>今のいちばん</PickChip>}
            <button type="button" aria-expanded={dating} onClick={() => setDating(!dating)} style={link}>
              {since ? `${since === today ? "今日" : whenText(since, today)}から` : "いつからかは分からない"}
              <span style={{ color: ACCENT, marginLeft: 8 }}>変える</span>
            </button>
            {!noting && !fixed && <button type="button" onClick={() => setNoting(true)} style={{ ...link, color: ACCENT }}>ひとことも書く</button>}
          </div>
          {top && !isTop && before && before !== row?.title && <span style={{ fontSize: "0.76rem", color: TEXT_MUTED, ...wrap }}>「{before}」は、いちばんだった時期と一緒に残る</span>}
          {dating && (
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
              <PickChip on={since === today} onClick={() => setSince(today)}>今日から</PickChip>
              <PickChip on={!since} onClick={() => setSince(undefined)}>分からない</PickChip>
              <select aria-label="年" value={y ?? ""} onChange={(e) => setSince(e.target.value || undefined)} style={{ ...small, flex: "0 1 auto", colorScheme: "dark" }}>
                <option value="">年</option>
                {Array.from({ length: 80 }, (_, i) => String(year - i)).map((v) => <option key={v} value={v}>{v}年</option>)}
              </select>
              {y && (
                <select aria-label="月" value={m ?? ""} onChange={(e) => setSince(e.target.value ? `${y}-${e.target.value}` : y)} style={{ ...small, flex: "0 1 auto", colorScheme: "dark" }}>
                  <option value="">月は分からない</option>
                  {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")).map((v) => <option key={v} value={v}>{Number(v)}月</option>)}
                </select>
              )}
            </div>
          )}
          {noting && <input aria-label="ひとこと" value={note} onChange={(e) => setNote(e.target.value)} placeholder="ひとこと（なくていい）" style={{ ...inputStyle, fontSize: "0.95rem" }} />}
        </div>

        {detail && (
          <button type="button" onClick={detail.open} style={{ ...link, border: `1px solid ${LINE_2}`, borderRadius: 12, padding: "9px 12px", color: ACCENT }}>
            {detail.text && <span style={{ display: "block", color: TEXT_SUB, lineHeight: 1.7, ...wrap }}>{detail.text}</span>}
            {detail.label} ›
          </button>
        )}

        <div style={{ position: "sticky", bottom: "calc(-20px - env(safe-area-inset-bottom))", background: SOLID, display: "flex", gap: 8, padding: "8px 0 10px", margin: "-4px 0 -8px" }}>
          {added.length > 0 && <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, flex: 1 }}>終わる</button>}
          <button type="submit" disabled={!ready || saving} style={{ ...primaryButtonStyle, flex: 2, opacity: ready ? 1 : 0.5 }}>{row ? "保存" : "足して次へ"}</button>
        </div>
      </form>

      {row && (
        <div style={{ borderTop: `1px solid ${LINE}`, display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0 16px", paddingTop: 4 }}>
          {row.until ? (
            <button type="button" disabled={saving} onClick={onAgain} style={{ ...link, color: ACCENT }}>また好きになった</button>
          ) : (
            <button type="button" disabled={saving} onClick={onEnd} style={link}>「前に好きだった」にする</button>
          )}
          {onDelete && <button type="button" disabled={saving} onClick={onDelete} style={{ ...link, color: DANGER_COLOR }}>書きまちがいを消す</button>}
        </div>
      )}
    </Shell>
  );
};

export default LikeSheet;
