// src/components/HomeMenu.tsx — ホーム（2026-12-19 作り直し）
//
// 上から：もうすぐ来る日（誕生日・毎年の日）→ この日の過去 → 今日の真理 → からだ（最新の日）→ 入口のタイル（2列）。
// 右下の「＋ 書く」から、何を書くか選んですぐ書ける。
// お手本：Day One の「この日」、Apple Journal の書くきっかけ、Daylio の1画面でさっと書ける感じ。
import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useLifeStore } from "../domain/LifeStoreContext";
import type { GrowthLog, LifeLog, StrategyItem } from "../domain/models";
import { buildTimeline, onThisDay, upcomingEvents, yearsAgo } from "../domain/timeline";
import { loadCachedBodyDays } from "../infrastructure/bodyRemote";
import { useDriveSync } from "../hooks/useDriveSync";
import { useBackClose } from "../hooks/useBackClose";
import { getStorageMode } from "../infrastructure/storageMode";
import { setNewIntent, type NewIntent } from "../navigation";
import type { SectionView } from "../views";
import CloudMigration from "./CloudMigration";
import { useFamily } from "./kiroku/useFamily";
import { isTruth, isUnfound, pickOfTheDay, truthLead, truthText, todayString, useTruthFields } from "./strategy/common";
import {
  outerStyle,
  contentMaxWidth,
  modalOverlayStyle,
  modalContentStyle,
  sectionTitleStyle,
  secondaryButtonStyle,
  SURFACE,
  LINE,
  TEXT_MAIN,
  TEXT_MUTED,
  TEXT_SUB,
  ACCENT,
  OK_COLOR,
  WARN_COLOR,
  SECTION_COLORS,
} from "./uiStyles";

type Props = {
  onSelect: (view: SectionView, tab?: string) => void;
};

type Tile = { view: SectionView; title: string; desc: string; icon: string; color: string };

const TILES: Tile[] = [
  { view: "kiroku", title: "きろく", desc: "家族の年表", icon: "📖", color: SECTION_COLORS.lifeLog },
  { view: "jibun", title: "じぶん", desc: "好きなもの・真理・名言", icon: "🪞", color: SECTION_COLORS.strategy },
  { view: "korekara", title: "これから", desc: "やりたいこと・遺すもの", icon: "🚩", color: SECTION_COLORS.bucketList },
  { view: "body", title: "からだ", desc: "歩数・睡眠", icon: "🫀", color: SECTION_COLORS.body },
];

const WRITE_CHOICES: Array<{ intent: NewIntent; label: string; desc: string; view: SectionView; tab?: string }> = [
  { intent: "life", label: "出来事", desc: "きろく", view: "kiroku" },
  { intent: "growth", label: "子どもの成長", desc: "きろく", view: "kiroku" },
  { intent: "favorite", label: "好きなもの・嫌いなもの", desc: "じぶん", view: "jibun", tab: "favorites" },
  { intent: "truth", label: "見つけた真理", desc: "じぶん", view: "jibun", tab: "strategy" },
  { intent: "quote", label: "刺さった言葉", desc: "じぶん", view: "jibun", tab: "quotes" },
  { intent: "bucket", label: "やりたいこと", desc: "これから", view: "korekara", tab: "bucketList" },
];

const formatToday = (): string => {
  const d = new Date();
  const week = ["日", "月", "火", "水", "木", "金", "土"][d.getDay()];
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日（${week}）`;
};

/** 最後のバックアップを「○分前」「今日 21:05」「4日前」で */
const formatAgo = (ms: number): string => {
  const diff = Date.now() - ms;
  if (diff < 60 * 60 * 1000) return `${Math.max(1, Math.round(diff / 60000))}分前`;
  const d = new Date(ms);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return `今日 ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  return `${Math.max(1, Math.round(diff / 86400000))}日前`;
};

const hm = (min: number): string => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, "0")}`;

const card: React.CSSProperties = {
  width: "100%",
  marginTop: 12,
  textAlign: "left",
  padding: "14px 16px",
  background: SURFACE,
  border: `1px solid ${LINE}`,
  borderRadius: 14,
  color: TEXT_MAIN,
  display: "block",
};

const cardLabel: React.CSSProperties = { display: "block", fontSize: "0.72rem", color: TEXT_MUTED, marginBottom: 6, fontWeight: 600 };
const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };

const HomeMenu: React.FC<Props> = ({ onSelect }) => {
  const { user } = useAuth();
  const store = useLifeStore();
  const drive = useDriveSync();
  const family = useFamily();
  const [truths, setTruths] = useState<StrategyItem[]>([]);
  const [lifeLogs, setLifeLogs] = useState<LifeLog[]>([]);
  const [growthLogs, setGrowthLogs] = useState<GrowthLog[]>([]);
  const [migrating, setMigrating] = useState(false);
  const [writing, setWriting] = useState(false);
  const cloud = getStorageMode() === "cloud";
  useBackClose(migrating, () => setMigrating(false));
  useBackClose(writing, () => setWriting(false));

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void Promise.all([store.getStrategies(user.uid), store.getLifeLogs(user.uid), store.getGrowthLogs()])
      .then(([s, l, g]) => {
        if (cancelled) return;
        setTruths(s);
        setLifeLogs(l);
        setGrowthLogs(g);
      })
      .catch((e: unknown) => console.error(e));
    return () => {
      cancelled = true;
    };
  }, [user, store]);

  const today = todayString();

  // 今日の一枚：中身のある真理から、日付ごとに同じ1つを選ぶ
  const todays = useMemo(() => pickOfTheDay(truths.filter((i) => isTruth(i) && !isUnfound(i)).sort((a, b) => a.id.localeCompare(b.id))), [truths]);
  const { fieldsOf } = useTruthFields();
  const todaysFields = todays ? fieldsOf(todays) : [];

  const past = useMemo(() => onThisDay(buildTimeline(lifeLogs, growthLogs), today), [lifeLogs, growthLogs, today]);
  const upcoming = useMemo(() => upcomingEvents(family.people, family.events, today, 30), [family.people, family.events, today]);
  const nameOf = (id: string): string => family.people.find((p) => p.id === id)?.name ?? "";

  // からだ：端末に控えてある最新の日（ホームを開くたびに Firestore を読まない）
  const latestBody = useMemo(() => loadCachedBodyDays().find((d) => d.sleepMin !== null || d.steps !== null) ?? null, []);

  // 一度連携したのに今つながっていない＝自動バックアップが止まっている（クラウドに移したあとは出さない）
  const stopped = !cloud && drive.configured && !drive.signedIn && (drive.linked || drive.lastBackupAt !== null);

  return (
    <div style={{ ...outerStyle, paddingBottom: "calc(96px + env(safe-area-inset-bottom))" }}>
      <div style={{ width: "100%", maxWidth: contentMaxWidth, padding: "calc(24px + env(safe-area-inset-top)) 20px 4px", display: "flex", alignItems: "flex-end", gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>{formatToday()}</div>
          <h1 style={{ margin: "2px 0 0", fontSize: "1.7rem", fontWeight: 800, letterSpacing: "0.08em", color: TEXT_MAIN }}>MYME</h1>
        </div>
        <button
          type="button"
          onClick={() => onSelect("settings")}
          style={{ background: "transparent", border: `1px solid ${LINE}`, borderRadius: 999, color: TEXT_SUB, padding: "6px 12px", fontSize: "0.8rem" }}
        >
          設定
        </button>
      </div>

      <div style={{ width: "100%", maxWidth: contentMaxWidth, padding: "0 16px" }}>
        {stopped && (
          <button
            type="button"
            onClick={() => void drive.connect()}
            disabled={drive.busy}
            style={{ ...card, display: "flex", alignItems: "center", gap: 10, background: `${WARN_COLOR}14`, border: `1px solid ${WARN_COLOR}88` }}
          >
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontWeight: 700, fontSize: "0.92rem", color: WARN_COLOR }}>バックアップが止まってる</span>
              <span style={{ display: "block", fontSize: "0.76rem", color: TEXT_SUB, marginTop: 2 }}>
                {drive.lastBackupAt ? `最後の保存：${formatAgo(drive.lastBackupAt)}` : "アプリを開き直すと連携が切れます"}
              </span>
            </span>
            <span style={{ flexShrink: 0, fontSize: "0.85rem", fontWeight: 700, color: WARN_COLOR }}>{drive.busy ? "再開中…" : "再開する ›"}</span>
          </button>
        )}

        {!cloud && (
          <button type="button" onClick={() => setMigrating(true)} style={{ ...card, display: "flex", alignItems: "center", gap: 10, border: `1px solid ${ACCENT}66` }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontWeight: 700, fontSize: "0.92rem", color: ACCENT }}>記録をクラウドに移す</span>
              <span style={{ display: "block", fontSize: "0.76rem", color: TEXT_SUB, marginTop: 2 }}>保存が自動になって、機種変更してもそのまま</span>
            </span>
            <span style={{ flexShrink: 0, fontSize: "0.85rem", fontWeight: 700, color: ACCENT }}>見る ›</span>
          </button>
        )}

        {upcoming.length > 0 && (
          <button type="button" onClick={() => onSelect("kiroku")} style={card}>
            <span style={cardLabel}>もうすぐ</span>
            {upcoming.slice(0, 4).map((u) => (
              <span key={u.id} style={{ display: "flex", alignItems: "baseline", gap: 10, padding: "3px 0", minWidth: 0 }}>
                <span style={{ flex: 1, minWidth: 0, fontWeight: u.daysLeft === 0 ? 800 : 600, fontSize: "0.95rem", ...wrap }}>
                  {u.label}
                  {u.count !== null && u.count > 0 && (
                    <span style={{ fontWeight: 500, color: TEXT_SUB, fontSize: "0.82rem" }}> {u.kind === "birthday" ? `${u.count}歳` : `${u.count}年目`}</span>
                  )}
                </span>
                <span style={{ flexShrink: 0, fontSize: "0.8rem", color: u.daysLeft === 0 ? OK_COLOR : TEXT_MUTED, fontWeight: u.daysLeft === 0 ? 700 : 500 }}>
                  {u.daysLeft === 0 ? "今日" : u.daysLeft === 1 ? "明日" : `あと${u.daysLeft}日`}
                </span>
              </span>
            ))}
          </button>
        )}

        {past.entries.length > 0 && (
          <button type="button" onClick={() => onSelect("kiroku")} style={card}>
            <span style={cardLabel}>{past.exact ? "この日の過去" : "この時期の過去"}</span>
            {past.entries.slice(0, 3).map((e) => (
              <span key={`${e.kind}-${e.id}`} style={{ display: "block", padding: "4px 0", minWidth: 0 }}>
                <span style={{ fontSize: "0.74rem", color: TEXT_MUTED }}>
                  {yearsAgo(e.date, today)}年前{!past.exact && `（${e.date.slice(5).replace("-", "/")}）`}
                  {e.kind === "growth" && nameOf(e.who) && `・${nameOf(e.who)}`}
                </span>
                <span style={{ display: "block", fontWeight: 600, fontSize: "0.95rem", lineHeight: 1.55, ...wrap }}>{e.title}</span>
              </span>
            ))}
            {past.entries.length > 3 && <span style={{ fontSize: "0.74rem", color: TEXT_MUTED }}>ほか{past.entries.length - 3}件</span>}
          </button>
        )}

        {todays && (
          <button
            type="button"
            onClick={() => onSelect("jibun", "strategy")}
            style={{ ...card, borderLeft: `3px solid ${todaysFields[0]?.color ?? SECTION_COLORS.strategy}` }}
          >
            <span style={{ ...cardLabel, display: "flex", alignItems: "center", gap: 8 }}>
              今日の真理
              {todaysFields.map((f) => (
                <span key={f.id} style={{ color: f.color }}>
                  {f.label}
                </span>
              ))}
            </span>
            {truthLead(todays) && <span style={{ display: "block", fontSize: "0.82rem", color: TEXT_MUTED }}>{truthLead(todays)}</span>}
            <span style={{ display: "block", fontSize: "1.05rem", fontWeight: 700, lineHeight: 1.6, ...wrap }}>{truthText(todays)}</span>
          </button>
        )}

        {latestBody && (
          <button type="button" onClick={() => onSelect("body")} style={card}>
            <span style={cardLabel}>からだ（{latestBody.date.slice(5).replace("-", "/")}）</span>
            <span style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
              <span>
                <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED }}>睡眠</span>
                <span style={{ fontSize: "1.25rem", fontWeight: 700 }}>{latestBody.sleepMin !== null ? hm(latestBody.sleepMin) : "—"}</span>
              </span>
              <span>
                <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED }}>歩数</span>
                <span style={{ fontSize: "1.25rem", fontWeight: 700 }}>{latestBody.steps !== null ? latestBody.steps.toLocaleString() : "—"}</span>
              </span>
            </span>
          </button>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10, marginTop: 16 }}>
          {TILES.map((t) => (
            <button
              key={t.view}
              type="button"
              onClick={() => onSelect(t.view)}
              style={{
                position: "relative",
                minHeight: 104,
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: 10,
                padding: "14px 14px 12px",
                background: SURFACE,
                border: `1px solid ${LINE}`,
                borderRadius: 14,
                textAlign: "left",
                color: TEXT_MAIN,
                overflow: "hidden",
              }}
            >
              <span style={{ position: "absolute", left: 0, top: 0, right: 0, height: 3, background: t.color, opacity: 0.8 }} />
              <span style={{ fontSize: "1.6rem", lineHeight: 1 }}>{t.icon}</span>
              <span style={{ minWidth: 0, width: "100%" }}>
                <span style={{ display: "block", fontWeight: 700, fontSize: "1.02rem" }}>{t.title}</span>
                <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {t.desc}
                </span>
              </span>
            </button>
          ))}
        </div>

        {drive.message && <p style={{ fontSize: "0.8rem", color: TEXT_MUTED, margin: "12px 4px 0" }}>{drive.message}</p>}

        <p style={{ textAlign: "center", fontSize: "0.7rem", color: "#55544f", marginTop: 28 }}>
          ビルド {__BUILD_TIME__}・保存先 {cloud ? "クラウド" : "この端末"}
        </p>
      </div>

      <button
        type="button"
        onClick={() => setWriting(true)}
        style={{
          position: "fixed",
          right: 18,
          bottom: "calc(20px + env(safe-area-inset-bottom))",
          padding: "14px 20px",
          borderRadius: 999,
          border: "none",
          background: ACCENT,
          color: "#14151a",
          fontWeight: 800,
          fontSize: "0.95rem",
          boxShadow: "0 4px 14px rgba(0,0,0,0.45)",
          zIndex: 50,
        }}
      >
        ＋ 書く
      </button>

      {writing && (
        <div style={modalOverlayStyle} onClick={() => setWriting(false)}>
          <div style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
            <h3 style={sectionTitleStyle}>何を書く？</h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
              {WRITE_CHOICES.map((c) => (
                <button
                  key={c.intent}
                  type="button"
                  onClick={() => {
                    setNewIntent(c.intent);
                    setWriting(false);
                    // シートを閉じる「戻る」が済んでから開く
                    setTimeout(() => onSelect(c.view, c.tab), 60);
                  }}
                  style={{ textAlign: "left", padding: "12px 12px", background: "transparent", border: `1px solid ${LINE}`, borderRadius: 12, color: TEXT_MAIN, minWidth: 0 }}
                >
                  <span style={{ display: "block", fontWeight: 700, fontSize: "0.9rem", ...wrap }}>{c.label}</span>
                  <span style={{ display: "block", fontSize: "0.7rem", color: TEXT_MUTED, marginTop: 2 }}>{c.desc}</span>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setWriting(false)} style={{ ...secondaryButtonStyle, width: "100%", marginTop: 12 }}>
              閉じる
            </button>
          </div>
        </div>
      )}

      {migrating && <CloudMigration onClose={() => setMigrating(false)} />}
    </div>
  );
};

export default HomeMenu;
