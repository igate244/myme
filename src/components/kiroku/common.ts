// src/components/kiroku/common.ts — きろく（年表）で使う言葉と色
import type { GrowthTag, LifeLogTag } from "../../domain/models";

/** 自分の出来事（ライフログ）の印 */
export const LIFE_TAGS: Array<{ id: LifeLogTag; label: string; color: string }> = [
  { id: "turning_point", label: "分岐点", color: "#d39bb8" },
  { id: "family", label: "家族", color: "#d9bd7a" },
  { id: "work", label: "仕事", color: "#8fb4d4" },
  { id: "hobby", label: "趣味", color: "#8fc4a1" },
  { id: "other", label: "その他", color: "#8f877a" },
];

/** 子どもの記録の印 */
export const GROWTH_TAGS: Array<{ id: GrowthTag; label: string; color: string }> = [
  { id: "daily", label: "日常", color: "#e3cf98" },
  { id: "event", label: "行事", color: "#d9bd7a" },
  { id: "skill", label: "能力", color: "#8fb4d4" },
  { id: "dialogue", label: "言動", color: "#b4a0d8" },
  { id: "other", label: "その他", color: "#8f877a" },
];

export const lifeTag = (tag: string): { label: string; color: string } =>
  LIFE_TAGS.find((t) => t.id === tag) ?? { label: tag, color: "#8f877a" };

export const growthTag = (tag: string): { label: string; color: string } =>
  GROWTH_TAGS.find((t) => t.id === tag) ?? { label: tag, color: "#8f877a" };

/** 子どもごとの色（並び順で決める） */
// 3人目は自分の紫（SELF_COLOR）と、5人目はパートナーのピンクと同じ色だったので変えた（2026-12-20 夜、見分けにくいと本人）
export const CHILD_COLORS = ["#8fc4a1", "#d9a07a", "#7fb0d9", "#8cc5c0", "#c9bf72"];

export const SELF_COLOR = "#b4a0d8";
