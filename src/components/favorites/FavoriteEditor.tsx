// src/components/favorites/FavoriteEditor.tsx — 好きなもの・嫌いなものの追加と編集（下から出るシート）
import React, { useState } from "react";
import type { FavoriteFeeling, FavoriteGenre, FavoriteItem, FavoriteItemInput } from "../../domain/models";
import { OTHER_GENRE, splitPoints } from "../../domain/favorites";
import {
  modalOverlayStyle,
  modalContentStyle,
  sectionTitleStyle,
  labelStyle,
  inputStyle,
  textareaStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
  chipStyle,
  DANGER_COLOR,
  TEXT_MUTED,
  LINE_2,
} from "../uiStyles";
import { FEELING_COLOR, FEELING_LABEL, LEVEL_LABELS } from "./common";

type Props = {
  item: FavoriteItem | null;
  genres: FavoriteGenre[];
  /** 新しく足すときの初期ジャンル・初期の好き嫌い */
  initialGenreId?: string;
  initialFeeling?: FavoriteFeeling;
  /** これまでに使ったポイント（候補として並べる） */
  suggestions: string[];
  saving: boolean;
  onSave: (input: FavoriteItemInput) => void;
  onDelete?: () => void;
  onClose: () => void;
};

const FavoriteEditor: React.FC<Props> = ({ item, genres, initialGenreId, initialFeeling, suggestions, saving, onSave, onDelete, onClose }) => {
  const [genreId, setGenreId] = useState(item?.genreId ?? initialGenreId ?? genres[0]?.id ?? "other");
  const [feeling, setFeeling] = useState<FavoriteFeeling>(item?.feeling ?? initialFeeling ?? "like");
  const [title, setTitle] = useState(item?.title ?? "");
  const [level, setLevel] = useState<1 | 2 | 3>(item?.level ?? 2);
  const [points, setPoints] = useState<string[]>(item?.points ?? []);
  const [pointText, setPointText] = useState("");
  const [reason, setReason] = useState(item?.reason ?? "");
  const [since, setSince] = useState(item?.since ?? "");
  const [memo, setMemo] = useState(item?.memo ?? "");

  // 消したジャンルのものを開いたときも、そのジャンルのまま保存できるように並べておく
  const genreChoices = genres.some((g) => g.id === genreId) ? genres : [...genres, { ...OTHER_GENRE, id: genreId }];

  const addPoints = (): void => {
    const added = splitPoints(pointText);
    if (added.length === 0) return;
    setPoints((prev) => [...new Set([...prev, ...added])]);
    setPointText("");
  };

  const togglePoint = (p: string): void => setPoints((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    if (!title.trim()) return;
    // 入力欄に書きかけのポイントも拾う
    const allPoints = [...new Set([...points, ...splitPoints(pointText)])];
    onSave({
      genreId,
      feeling,
      title: title.trim(),
      level,
      points: allPoints,
      reason: reason.trim() || undefined,
      since: since.trim() || undefined,
      memo: memo.trim() || undefined,
    });
  };

  const color = FEELING_COLOR[feeling];
  const candidates = suggestions.filter((s) => !points.includes(s)).slice(0, 16);

  return (
    <div style={modalOverlayStyle} onClick={onClose}>
      <div style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
        <h3 style={sectionTitleStyle}>{item ? "編集" : "追加"}</h3>
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
            {(["like", "dislike"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFeeling(f)}
                style={{
                  ...secondaryButtonStyle,
                  fontWeight: feeling === f ? 700 : 500,
                  color: feeling === f ? FEELING_COLOR[f] : TEXT_MUTED,
                  borderColor: feeling === f ? FEELING_COLOR[f] : LINE_2,
                  background: feeling === f ? `${FEELING_COLOR[f]}1a` : "transparent",
                }}
              >
                {FEELING_LABEL[f]}
              </button>
            ))}
          </div>

          <div>
            <label style={labelStyle}>ジャンル</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {genreChoices.map((g) => (
                <button key={g.id} type="button" onClick={() => setGenreId(g.id)} style={chipStyle(genreId === g.id, color)}>
                  {g.icon} {g.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label style={labelStyle}>名前</label>
            <input style={{ ...inputStyle, fontWeight: 600 }} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例：ONE PIECE" required />
          </div>

          <div>
            <label style={labelStyle}>どれくらい</label>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>
              {([1, 2, 3] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setLevel(n)}
                  style={{ ...chipStyle(level === n, color), padding: "8px 4px", textAlign: "center" }}
                >
                  {LEVEL_LABELS[feeling][n - 1]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label style={labelStyle}>{feeling === "like" ? "惹かれるポイント" : "引っかかるポイント"}</label>
            <p style={{ margin: "-2px 0 8px", fontSize: "0.74rem", color: TEXT_MUTED, lineHeight: 1.6 }}>
              短い言葉で（例：仲間・成長・ギャップ）。ジャンルをまたいで同じ言葉を使うと、見つめ直すときに共通点が見えてくる。
            </p>
            {points.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
                {points.map((p) => (
                  <button key={p} type="button" onClick={() => togglePoint(p)} style={chipStyle(true, color)}>
                    {p} ×
                  </button>
                ))}
              </div>
            )}
            <div style={{ display: "flex", gap: 8 }}>
              <input
                style={{ ...inputStyle, flex: 1, minWidth: 0 }}
                value={pointText}
                onChange={(e) => setPointText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addPoints();
                  }
                }}
                placeholder="言葉を入れて「足す」"
              />
              <button type="button" onClick={addPoints} disabled={!pointText.trim()} style={{ ...secondaryButtonStyle, flexShrink: 0 }}>
                足す
              </button>
            </div>
            {candidates.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                {candidates.map((p) => (
                  <button key={p} type="button" onClick={() => togglePoint(p)} style={chipStyle(false)}>
                    ＋{p}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <label style={labelStyle}>{feeling === "like" ? "なぜ好き？" : "なぜ嫌い？"}</label>
            <textarea
              style={{ ...textareaStyle, minHeight: 72 }}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={feeling === "like" ? "例：仲間のために本気になれる姿に、自分もそうありたいと思う" : "例：努力せずに得をする話が、なんとなく許せない"}
            />
          </div>

          <div>
            <label style={labelStyle}>いつから・きっかけ</label>
            <input style={inputStyle} value={since} onChange={(e) => setSince(e.target.value)} placeholder="例：中学生の頃、兄に借りて" />
          </div>

          <div>
            <label style={labelStyle}>メモ</label>
            <textarea style={{ ...textareaStyle, minHeight: 56 }} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="好きな回・曲・場面など" />
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" disabled={saving} style={{ ...primaryButtonStyle, flex: 2 }}>
              {saving ? "保存中…" : "保存"}
            </button>
            <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, flex: 1 }}>
              閉じる
            </button>
          </div>
          {onDelete && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`「${item?.title}」を消しますか？`)) onDelete();
              }}
              style={{ ...secondaryButtonStyle, color: DANGER_COLOR, borderColor: `${DANGER_COLOR}66` }}
            >
              削除
            </button>
          )}
        </form>
      </div>
    </div>
  );
};

export default FavoriteEditor;
