// src/family/FamilyApp.tsx — 家族用アプリ：入口・ログイン・本体の切り替え（2026-12-29）
//
// MYME とは別のアイコン・別のアドレスの、これだけのアプリ。子どもの成長（年表・写真・ひとこと）しか入っていない。
import React from "react";
import { useAuth } from "../auth/AuthContext";
import { TEXT_MUTED, outerStyle } from "../components/uiStyles";
import Home from "./Home";
import { NotInvited, Welcome } from "./Welcome";
import { useFamilyData } from "./useFamilyData";

const Wait: React.FC = () => (
  <div style={{ ...outerStyle, justifyContent: "center" }}>
    <p style={{ color: TEXT_MUTED }}>読み込み中…</p>
  </div>
);

const Inside: React.FC<{ uid: string; email: string | null }> = ({ uid, email }) => {
  const data = useFamilyData(uid);
  if (data.shut) return <NotInvited email={email} onRetry={() => void data.reload()} />;
  return <Home data={data} email={email} />;
};

const FamilyApp: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return <Wait />;
  return user ? <Inside key={user.uid} uid={user.uid} email={user.email} /> : <Welcome />;
};

export default FamilyApp;
