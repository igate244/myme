// src/components/KirokuSection.tsx — 年表のタブ。「私の年表」と「子どもの成長」に分かれている（2026-12-29 本人「がっつり分けたほうがいい」）
//
// ここは、どちらを出すかと、見出しの段・家族の設定だけ。中身は kiroku/MyTimeline と kiroku/GrowthSection。
import React, { useEffect, useState } from "react";
import type { HitTarget } from "../domain/search";
import { useBackClose } from "../hooks/useBackClose";
import { onIntent, onTarget, peekNewIntent, peekTarget, type NewIntent, type OpenFn } from "../navigation";
import PillSwitch from "./PillSwitch";
import GrowthSection from "./kiroku/GrowthSection";
import MembersSheet from "./kiroku/MembersSheet";
import MyTimeline from "./kiroku/MyTimeline";
import { useFamily } from "./kiroku/useFamily";
import SharePage from "./kiroku/SharePage";
import { useLifeStore } from "../domain/LifeStoreContext";
import SearchButton from "./search/SearchButton";
import { outerStyle, secondaryButtonStyle } from "./uiStyles";

type Side = "mine" | "growth";
const SIDES: Array<{ id: Side; label: string }> = [
  { id: "mine", label: "私の年表" },
  { id: "growth", label: "子どもの成長" },
];

/** ほかのタブへ行って戻ってきたら、前に見ていたほうを出す */
let last: Side = "mine";
const sideOfTarget = (t: HitTarget["type"] | null): Side | null => (t === "life" ? "mine" : t === "growth" || t === "work" ? "growth" : null);
const sideOfIntent = (i: NewIntent | null): Side | null => (i === "life" ? "mine" : i === "growth" || i === "work" ? "growth" : null);

const KirokuSection: React.FC<{ onOpen: OpenFn }> = ({ onOpen }) => {
  const family = useFamily();
  const [side, setSide] = useState<Side>(() => sideOfTarget(peekTarget()) ?? sideOfIntent(peekNewIntent()) ?? last);
  const [showMembers, setShowMembers] = useState(false);
  const [sharing, setSharing] = useState(false);
  // 共有はクラウドに保存しているときだけ（端末だけの記録は、家族のアプリから読めない）
  const canShare = useLifeStore().backend.kind === "cloud";
  const share = side === "growth" && canShare;
  last = side;
  useBackClose(showMembers, () => setShowMembers(false));
  useBackClose(sharing, () => setSharing(false));

  // もうこのタブにいるときに、検索や「何を残す？」で反対側のものを選んだとき
  useEffect(() => {
    const offT = onTarget(() => setSide((s) => sideOfTarget(peekTarget()) ?? s));
    const offI = onIntent(() => setSide((s) => sideOfIntent(peekNewIntent()) ?? s));
    return () => {
      offT();
      offI();
    };
  }, []);

  const head = (
    <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
      <h1 style={{ flex: 1, minWidth: 0, margin: 0, fontSize: "inherit", fontWeight: "inherit", lineHeight: 1 }}>
        <PillSwitch
          big
          label="年表の面"
          items={SIDES}
          value={side}
          onChange={(s) => {
            setSide(s);
            window.scrollTo(0, 0);
          }}
        />
      </h1>
      <SearchButton tab="timeline" />
      <button type="button" onClick={() => (share ? setSharing(true) : onOpen("settings"))} style={{ ...secondaryButtonStyle, padding: "6px 12px", fontSize: "min(0.8rem, 3.6vw)", whiteSpace: "nowrap", flexShrink: 0 }}>
        {share ? "共有" : "設定"}
      </button>
    </div>
  );
  const members = (): void => setShowMembers(true);

  return (
    <div style={outerStyle}>
      {side === "mine" ? <MyTimeline family={family} head={head} onOpen={onOpen} onMembers={members} /> : <GrowthSection people={family.people} head={head} onMembers={members} />}
      {sharing && <SharePage onClose={() => setSharing(false)} />}
      {showMembers && (
        <MembersSheet
          members={family.members}
          events={family.events}
          people={family.people}
          onSave={family.saveMember}
          onDelete={family.deleteMember}
          onSaveEvents={family.saveEvents}
          onClose={() => setShowMembers(false)}
        />
      )}
    </div>
  );
};

export default KirokuSection;
