// src/components/kiroku/useFamily.ts — 自分＋家族（目線の人）と、毎年くる日の読み書き
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { AnnualEvent, FamilyMember } from "../../domain/models";
import type { Person } from "../../domain/timeline";
import { CHILD_COLORS, SELF_COLOR } from "./common";

export type FamilyPerson = Person & { color: string; role: "self" | "partner" | "child" | "other" };

const PARTNER_COLOR = "#d39bb8";
const OTHER_COLOR = "#a39b8d";

/** 並び：自分 → パートナー → 子ども（年上から）→ ほか */
export const toPeople = (members: FamilyMember[], selfBirth?: string): FamilyPerson[] => {
  const byBirth = (a: FamilyMember, b: FamilyMember): number => (a.birthDate ?? "9999").localeCompare(b.birthDate ?? "9999") || a.order - b.order;
  const partners = members.filter((m) => m.role === "partner").sort(byBirth);
  const children = members.filter((m) => (m.role ?? "child") === "child").sort(byBirth);
  const others = members.filter((m) => m.role === "other").sort(byBirth);
  return [
    { id: "self", name: "自分", birthDate: selfBirth, color: SELF_COLOR, role: "self" },
    ...partners.map((m) => ({ id: m.id, name: m.name, birthDate: m.birthDate, color: PARTNER_COLOR, role: "partner" as const })),
    ...children.map((m, i) => ({ id: m.id, name: m.name, birthDate: m.birthDate, color: CHILD_COLORS[i % CHILD_COLORS.length], role: "child" as const })),
    ...others.map((m) => ({ id: m.id, name: m.name, birthDate: m.birthDate, color: OTHER_COLOR, role: "other" as const })),
  ];
};

export const useFamily = () => {
  const { user } = useAuth();
  const store = useLifeStore();
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [events, setEvents] = useState<AnnualEvent[]>([]);
  const [selfBirth, setSelfBirth] = useState<string | undefined>(undefined);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    if (!user) return;
    try {
      const [m, e, profile] = await Promise.all([store.getFamilyMembers(), store.getAnnualEvents(), store.getUserProfile(user.uid)]);
      setMembers(m);
      setEvents(e);
      setSelfBirth(profile?.birthDate);
    } catch (err) {
      console.error("家族の読み込みに失敗しました", err);
    } finally {
      setLoaded(true);
    }
  }, [user, store]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const people = useMemo(() => toPeople(members, selfBirth), [members, selfBirth]);

  const saveMember = useCallback(
    async (m: FamilyMember) => {
      await store.saveFamilyMember(m);
      await reload();
    },
    [store, reload],
  );
  const deleteMember = useCallback(
    async (id: string) => {
      await store.deleteFamilyMember(id);
      await reload();
    },
    [store, reload],
  );
  const saveEvents = useCallback(
    async (next: AnnualEvent[]) => {
      await store.saveAnnualEvents(next);
      setEvents(next);
    },
    [store],
  );

  return { members, events, people, loaded, reload, saveMember, deleteMember, saveEvents };
};
