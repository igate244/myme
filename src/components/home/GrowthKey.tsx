// src/components/home/GrowthKey.tsx — ホームから、子どもの成長をすぐ残す（2026-12-30 本人「トップ画面にも子供の成長を記録するアイコン作っておいて」）
//
// 年表のタブへは移らず、ホームの上に残す画面を重ねる。残しても閉じても、ホームに戻る。書きかけは年表の＋と同じもの。
import React, { useEffect, useMemo, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { useBackClose } from "../../hooks/useBackClose";
import { setNewIntent, type OpenFn } from "../../navigation";
import RecordPage from "../kiroku/RecordPage";
import { addRecords } from "../kiroku/stagedPhotos";
import { useFamily } from "../kiroku/useFamily";
import { DOCK_HEIGHT } from "../ask/parts";
import { ACCENT, LINE, NAV_HEIGHT, SOLID, SURFACE_2, TEXT_MAIN, contentMaxWidth } from "../uiStyles";
import { Icon } from "./parts";

/** 子どもの顔。日記の鉛筆・マイク・写真や、「知る」の人と見まちがえないように */
const ChildIcon: React.FC<{ color: string }> = ({ color }) => (
  <Icon color={color} size={22}>
    <circle cx="12" cy="13" r="7.6" />
    <path d="M12 5.4c-.2-1.6.7-2.8 2.2-2.9" />
    <path d="M9.4 15.4c1.5 1.7 3.7 1.7 5.2 0" />
    <path d="M9.3 11.8v.2M14.7 11.8v.2" strokeWidth="2.2" />
  </Icon>
);

/** press：ホームの上に残す画面を重ねる。layer は、上の段（ぼかしのある header の中では画面いっぱいに広がれない）の外に置く */
export const useGrowthAdd = (onOpen: OpenFn): { ready: boolean; press: () => void; layer: React.ReactNode } => {
  const store = useLifeStore();
  const family = useFamily();
  const children = useMemo(() => family.people.filter((p) => p.role === "child"), [family.people]);
  const [adding, setAdding] = useState(false);
  const [kept, setKept] = useState(false);
  useBackClose(adding, () => setAdding(false));
  useEffect(() => {
    if (!kept) return;
    const t = setTimeout(() => setKept(false), 4000);
    return () => clearTimeout(t);
  }, [kept]);
  return {
    ready: family.loaded,
    press: () => {
      if (children.length > 0) return setAdding(true);
      // 子どもがまだいなければ、足す所のある「子どもの成長」へ
      setNewIntent("growth");
      onOpen("timeline");
    },
    layer: (
      <>
        {adding && (
          <RecordPage
            children={children}
            onSave={async (made) => {
              await addRecords(store, made);
              setAdding(false);
              setKept(true);
            }}
            onClose={() => setAdding(false)}
          />
        )}
        {kept && (
          <p role="status" style={{ position: "fixed", left: 12, right: 12, bottom: `calc(${NAV_HEIGHT + DOCK_HEIGHT + 8}px + env(safe-area-inset-bottom))`, zIndex: 195, margin: "0 auto", maxWidth: contentMaxWidth, boxSizing: "border-box", padding: "11px 16px", borderRadius: 14, background: SOLID, border: `1px solid ${LINE}`, color: ACCENT, fontSize: "0.86rem", textAlign: "center" }}>
            ✓ 子どもの成長に残したよ
          </p>
        )}
      </>
    ),
  };
};

const GrowthKey: React.FC<{ width: string; ready: boolean; onClick: () => void }> = ({ width, ready, onClick }) => (
  <button type="button" aria-label="子どもの成長に残す" disabled={!ready} onClick={onClick} style={{ width, height: 46, padding: 0, border: "none", background: "transparent", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
    <span style={{ width: `calc(${width} - 2px)`, aspectRatio: "1", borderRadius: 999, background: SURFACE_2, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
      <ChildIcon color={ready ? TEXT_MAIN : "transparent"} />
    </span>
  </button>
);

export default GrowthKey;
