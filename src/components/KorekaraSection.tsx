// src/components/KorekaraSection.tsx — これから＝家族の未来年表（2026-12-19「仕組み3」）
//
// やりたいこと（誰と・〇〇が〇歳までに）・未来への手紙（ひらく日）・誕生日・自分の説明書の見直し日を、
// 日付の近い順に1本で並べる。日付のないやりたいことは最後の「いつか」に。
// 家族の丸いアイコンで、その人に関係するものだけにできる（だれとも決めていないものは全員に出る）。
// データは今までの表（bucketList / legacies）のまま。足した項目は people・target・forPeople・openDate だけ。
import React, { useMemo, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useLifeStore } from "../domain/LifeStoreContext";
import { groupFuture, isFutureFor, type FutureEntry } from "../domain/future";
import type { BucketItem, BucketItemInput, LegacyItem, LegacyItemInput } from "../domain/models";
import { useBackClose } from "../hooks/useBackClose";
import { setNewIntent, takeNewIntent, type OpenFn } from "../navigation";
import PersonRow, { ALL } from "./PersonRow";
import WriteButton from "./WriteButton";
import FutureRow from "./korekara/FutureRow";
import { BucketEditor, LetterEditor } from "./korekara/FutureEditors";
import { useFuture } from "./korekara/useFuture";
import { useFamily } from "./kiroku/useFamily";
import {
  outerStyle,
  scrollAreaStyle,
  contentMaxWidth,
  fixedHeaderStyle,
  pageTitleStyle,
  cardLabelStyle,
  menuButtonStyle,
  emptyStateStyle,
  errorTextStyle,
  secondaryButtonStyle,
  TEXT_MUTED,
  DANGER_COLOR,
} from "./uiStyles";

type Editing = { kind: "bucket"; item: BucketItem | null } | { kind: "letter"; item: LegacyItem | null } | null;

const KorekaraSection: React.FC<{ onOpen: OpenFn }> = ({ onOpen }) => {
  const { user } = useAuth();
  const store = useLifeStore();
  const family = useFamily();
  const future = useFuture(family);
  const [who, setWho] = useState(ALL);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing>(() =>
    takeNewIntent("bucket") ? { kind: "bucket", item: null } : takeNewIntent("letter") ? { kind: "letter", item: null } : null,
  );
  useBackClose(editing !== null, () => setEditing(null));

  const shown = useMemo(() => future.entries.filter((e) => who === ALL || isFutureFor(e, who)), [future.entries, who]);
  const groups = useMemo(() => groupFuture(shown, future.today), [shown, future.today]);
  const doneCount = future.buckets.filter((b) => b.status === "done").length;
  const sealed = future.letters.filter((l) => !l.openDate).length;
  const defaultPeople = who === ALL ? ["self"] : who === "self" ? ["self"] : ["self", who];

  const openEntry = (e: FutureEntry): (() => void) | undefined => {
    if (e.kind === "bucket") return () => setEditing({ kind: "bucket", item: e.item as BucketItem });
    if (e.kind === "letter") return () => setEditing({ kind: "letter", item: e.item as LegacyItem });
    if (e.kind === "review") return () => onOpen("jibun");
    return undefined;
  };

  const run = async (fn: () => Promise<unknown>): Promise<void> => {
    if (!user) return;
    setSaving(true);
    try {
      await fn();
      setEditing(null);
      await future.reload();
      setError(null);
    } catch (e) {
      console.error(e);
      setError("保存に失敗しました");
    } finally {
      setSaving(false);
    }
  };

  const saveBucket = (input: BucketItemInput, item: BucketItem | null): void =>
    void run(() => (item ? store.updateBucketItem(user!.uid, item.id, input) : store.addBucketItem(user!.uid, input)));
  const saveLetter = (input: LegacyItemInput, item: LegacyItem | null): void =>
    void run(() => (item ? store.updateLegacyItem(user!.uid, item.id, input) : store.addLegacyItem(user!.uid, input)));

  return (
    <div style={outerStyle}>
      <div style={fixedHeaderStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <h1 style={pageTitleStyle}>これから</h1>
            <span style={{ fontSize: "0.78rem", color: TEXT_MUTED }}>家族の未来年表</span>
          </div>
          <PersonRow people={family.people} value={who} onChange={setWho} />
        </div>
      </div>

      <div style={scrollAreaStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 90, minWidth: 0 }}>
          {error && <p style={errorTextStyle}>{error}</p>}
          <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
            <button type="button" onClick={() => setEditing({ kind: "bucket", item: null })} style={{ ...secondaryButtonStyle, flex: 1 }}>
              ＋ やりたいこと
            </button>
            <button type="button" onClick={() => setEditing({ kind: "letter", item: null })} style={{ ...secondaryButtonStyle, flex: 1 }}>
              ＋ 未来への手紙
            </button>
          </div>

          {!future.loaded ? (
            <p style={{ textAlign: "center", color: TEXT_MUTED, marginTop: 24 }}>読み込み中…</p>
          ) : shown.length === 0 ? (
            <p style={emptyStateStyle}>まだ何もない。やりたいことや、未来の日にひらく手紙を置いていこう。</p>
          ) : (
            groups.map((g) => (
              <section key={g.key} style={{ marginBottom: 18 }}>
                <span style={{ ...cardLabelStyle, fontSize: "0.8rem", color: g.key === "overdue" ? DANGER_COLOR : TEXT_MUTED }}>{g.label}</span>
                {g.entries.map((e, i) => (
                  <FutureRow key={e.id} entry={e} people={family.people} today={future.today} onOpen={openEntry(e)} last={i === g.entries.length - 1} />
                ))}
              </section>
            ))
          )}

          <div style={{ marginTop: 24 }}>
            <span style={cardLabelStyle}>一覧でくわしく見る</span>
            <button type="button" onClick={() => onOpen("korekara", "bucketList")} style={menuButtonStyle}>
              <span>やりたいこと一覧</span>
              <span style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>できたこと {doneCount}件 ›</span>
            </button>
            <button type="button" onClick={() => onOpen("korekara", "legacy")} style={menuButtonStyle}>
              <span>手紙の一覧</span>
              <span style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>{sealed > 0 ? `ひらく日なし ${sealed}通 ›` : "›"}</span>
            </button>
          </div>
        </div>
      </div>

      <WriteButton
        onPick={(c) => {
          if (c.intent === "bucket") setEditing({ kind: "bucket", item: null });
          else if (c.intent === "letter") setEditing({ kind: "letter", item: null });
          else {
            setNewIntent(c.intent);
            onOpen(c.view, c.tab);
          }
        }}
      />

      {editing?.kind === "bucket" && (
        <BucketEditor
          item={editing.item}
          people={family.people}
          defaultPeople={defaultPeople}
          today={future.today}
          saving={saving}
          onSave={(input) => saveBucket(input, editing.item)}
          onDelete={editing.item ? () => void run(() => store.deleteBucketItem(user!.uid, editing.item!.id)) : undefined}
          onClose={() => setEditing(null)}
        />
      )}
      {editing?.kind === "letter" && (
        <LetterEditor
          item={editing.item}
          people={family.people}
          defaultPeople={defaultPeople}
          today={future.today}
          saving={saving}
          onSave={(input) => saveLetter(input, editing.item)}
          onDelete={editing.item ? () => void run(() => store.deleteLegacyItem(user!.uid, editing.item!.id)) : undefined}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
};

export default KorekaraSection;
