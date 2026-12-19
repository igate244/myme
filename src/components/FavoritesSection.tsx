// src/components/FavoritesSection.tsx — 好きなもの（2026-12-19）
//
// 好きな漫画・アニメ・アーティスト・芸人・映画など（嫌いなものも）をジャンルごとに書き溜めて、
// 「見つめ直す」タブで共通点や理由を並べて、自分を見つめ直す。
// データは端末内 DB の favorites 表。ジャンルと気づきは appSettings（favoriteGenres / favoriteInsights）。
import React, { useMemo, useState } from "react";
import type { FavoriteFeeling, FavoriteItem } from "../domain/models";
import { OTHER_GENRE, genreOf, usedPoints } from "../domain/favorites";
import SectionHeader from "./SectionHeader";
import { takeNewIntent } from "../navigation";
import { useBackClose } from "../hooks/useBackClose";
import FavoriteEditor from "./favorites/FavoriteEditor";
import GenreSettings from "./favorites/GenreSettings";
import ReflectPage from "./favorites/ReflectPage";
import { FEELING_COLOR, FEELING_LABEL, LEVEL_LABELS, useFavorites } from "./favorites/common";
import {
  outerStyle,
  scrollAreaStyle,
  contentMaxWidth,
  addButtonStyle,
  inputStyle,
  chipStyle,
  chipRowStyle,
  tabButtonStyle,
  errorTextStyle,
  emptyStateStyle,
  SURFACE,
  LINE,
  TEXT_MAIN,
  TEXT_MUTED,
  TEXT_SUB,
  SECTION_COLORS,
} from "./uiStyles";

type Props = { onBack: () => void };
type Tab = "list" | "reflect";

const wrapText: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };

const LevelDots: React.FC<{ level: number; color: string }> = ({ level, color }) => (
  <span style={{ display: "inline-flex", gap: 3 }} aria-hidden>
    {[1, 2, 3].map((n) => (
      <span key={n} style={{ width: 6, height: 6, borderRadius: 999, background: n <= level ? color : LINE }} />
    ))}
  </span>
);

const FavoriteCard: React.FC<{ item: FavoriteItem; onOpen: () => void }> = ({ item, onOpen }) => {
  const color = FEELING_COLOR[item.feeling];
  return (
    <button
      type="button"
      onClick={onOpen}
      style={{
        textAlign: "left",
        background: SURFACE,
        border: `1px solid ${LINE}`,
        borderLeft: `3px solid ${color}`,
        borderRadius: 12,
        padding: "12px 14px",
        color: "inherit",
        display: "flex",
        flexDirection: "column",
        gap: 6,
        minWidth: 0,
        width: "100%",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
        <span style={{ flex: 1, minWidth: 0, fontWeight: 700, fontSize: "1rem", color: TEXT_MAIN, ...wrapText }}>{item.title}</span>
        <span style={{ flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.72rem", color }}>
          {LEVEL_LABELS[item.feeling][item.level - 1]}
          <LevelDots level={item.level} color={color} />
        </span>
      </div>
      {item.points.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {item.points.map((p) => (
            <span key={p} style={{ fontSize: "0.72rem", color: TEXT_SUB, border: `1px solid ${LINE}`, borderRadius: 999, padding: "1px 8px", ...wrapText }}>
              {p}
            </span>
          ))}
        </div>
      )}
      {item.reason && (
        <div
          style={{
            fontSize: "0.82rem",
            color: TEXT_SUB,
            lineHeight: 1.6,
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
            ...wrapText,
          }}
        >
          {item.reason}
        </div>
      )}
    </button>
  );
};

const FavoritesSection: React.FC<Props> = ({ onBack }) => {
  const { items, genres, insights, loading, saving, error, save, remove, saveGenres, addInsight, removeInsight } = useFavorites();
  const [tab, setTab] = useState<Tab>("list");
  const [genreFilter, setGenreFilter] = useState<string | null>(null);
  const [feelingFilter, setFeelingFilter] = useState<FavoriteFeeling | null>(null);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<{ item: FavoriteItem | null } | null>(() => (takeNewIntent("favorite") ? { item: null } : null));
  const [editingGenres, setEditingGenres] = useState(false);

  useBackClose(editing !== null, () => setEditing(null));
  useBackClose(editingGenres, () => setEditingGenres(false));

  const suggestions = useMemo(() => usedPoints(items), [items]);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of items) m.set(i.genreId, (m.get(i.genreId) ?? 0) + 1);
    return m;
  }, [items]);
  const hasOther = items.some((i) => !genres.some((g) => g.id === i.genreId));

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((i) => !feelingFilter || i.feeling === feelingFilter)
      .filter((i) => !genreFilter || genreOf(i, genres).id === genreFilter)
      .filter((i) => !q || [i.title, i.reason, i.memo, i.since, ...i.points].some((v) => v?.toLowerCase().includes(q)))
      .sort((a, b) => (a.feeling === b.feeling ? 0 : a.feeling === "like" ? -1 : 1) || b.level - a.level || b.updatedAt - a.updatedAt);
  }, [items, query, feelingFilter, genreFilter, genres]);

  // 「すべて」のときはジャンルごとにまとめて並べる
  const groups = useMemo(() => {
    const order = [...genres, OTHER_GENRE];
    return order
      .map((g) => ({ genre: g, list: shown.filter((i) => genreOf(i, genres).id === g.id) }))
      .filter((g) => g.list.length > 0);
  }, [shown, genres]);

  const openNew = (): void => setEditing({ item: null });

  return (
    <div style={outerStyle}>
      <SectionHeader
        title="好きなもの"
        onBack={onBack}
        accentColor={SECTION_COLORS.favorites}
        action={
          <button type="button" onClick={openNew} style={addButtonStyle}>
            ＋ 追加
          </button>
        }
      >
        <div style={{ display: "flex", borderBottom: `1px solid ${LINE}` }}>
          {(
            [
              ["list", "一覧"],
              ["reflect", "見つめ直す"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              style={{
                ...tabButtonStyle,
                color: tab === key ? TEXT_MAIN : TEXT_MUTED,
                borderBottomColor: tab === key ? SECTION_COLORS.favorites : "transparent",
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === "list" && (
          <>
            <div style={chipRowStyle}>
              <button type="button" onClick={() => setGenreFilter(null)} style={chipStyle(genreFilter === null)}>
                すべて
              </button>
              {genres.map((g) => (
                <button key={g.id} type="button" onClick={() => setGenreFilter(genreFilter === g.id ? null : g.id)} style={chipStyle(genreFilter === g.id)}>
                  {g.icon} {g.label}
                </button>
              ))}
              {hasOther && (
                <button type="button" onClick={() => setGenreFilter(genreFilter === OTHER_GENRE.id ? null : OTHER_GENRE.id)} style={chipStyle(genreFilter === OTHER_GENRE.id)}>
                  {OTHER_GENRE.label}
                </button>
              )}
              <button type="button" onClick={() => setEditingGenres(true)} style={{ ...chipStyle(false), borderStyle: "dashed" }}>
                ジャンル編集
              </button>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                {(["like", "dislike"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFeelingFilter(feelingFilter === f ? null : f)}
                    style={chipStyle(feelingFilter === f, FEELING_COLOR[f])}
                  >
                    {FEELING_LABEL[f]}
                  </button>
                ))}
              </div>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="名前・理由・ポイントで検索"
                style={{ ...inputStyle, flex: 1, minWidth: 0, padding: "7px 12px", fontSize: "0.88rem" }}
              />
            </div>
          </>
        )}
      </SectionHeader>

      <div style={scrollAreaStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 48, display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
          {error && <p style={errorTextStyle}>{error}</p>}
          {loading ? (
            <p style={{ textAlign: "center", color: TEXT_MUTED, marginTop: 24 }}>読み込み中…</p>
          ) : tab === "reflect" ? (
            <ReflectPage
              items={items}
              genres={genres}
              insights={insights}
              onOpen={(item) => setEditing({ item })}
              onAddInsight={addInsight}
              onRemoveInsight={removeInsight}
            />
          ) : shown.length === 0 ? (
            <p style={emptyStateStyle}>
              {items.length === 0 ? (
                <>
                  好きな漫画・アニメ・アーティスト・芸人・映画…
                  <br />
                  嫌いなものも書いておくと、自分が見えてくる。
                </>
              ) : (
                "見つかりませんでした。"
              )}
            </p>
          ) : genreFilter ? (
            shown.map((item) => <FavoriteCard key={item.id} item={item} onOpen={() => setEditing({ item })} />)
          ) : (
            groups.map(({ genre, list }) => (
              <section key={genre.id} style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
                <div style={{ fontSize: "0.8rem", color: TEXT_MUTED, fontWeight: 700, margin: "8px 2px 0" }}>
                  {genre.icon} {genre.label}
                  <span style={{ fontWeight: 500, marginLeft: 6 }}>{list.length}</span>
                </div>
                {list.map((item) => (
                  <FavoriteCard key={item.id} item={item} onOpen={() => setEditing({ item })} />
                ))}
              </section>
            ))
          )}
        </div>
      </div>

      {editing && (
        <FavoriteEditor
          item={editing.item}
          genres={genres}
          initialGenreId={genreFilter && genreFilter !== OTHER_GENRE.id ? genreFilter : undefined}
          initialFeeling={feelingFilter ?? undefined}
          suggestions={suggestions}
          saving={saving}
          onSave={(input) => void save(editing.item?.id ?? null, input).then((ok) => ok && setEditing(null))}
          onDelete={editing.item ? () => void remove(editing.item!.id).then((ok) => ok && setEditing(null)) : undefined}
          onClose={() => setEditing(null)}
        />
      )}

      {editingGenres && (
        <GenreSettings genres={genres} counts={counts} onSave={saveGenres} onClose={() => setEditingGenres(false)} />
      )}
    </div>
  );
};

export default FavoritesSection;
