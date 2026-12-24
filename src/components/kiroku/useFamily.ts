// src/components/kiroku/useFamily.ts — 自分＋家族（目線の人）と、毎年くる日の読み書き
import { useCallback, useMemo } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { AnnualEvent, FamilyMember } from "../../domain/models";
import type { Person } from "../../domain/timeline";
import { annualEventsQ, familyMembersQ, profileQ } from "../../store/queries";
import { useLive, useLiveOr } from "../../store/useLive";
import { CHILD_COLORS, SELF_COLOR } from "./common";

export type FamilyPerson = Person & { color: string; role: "self" | "partner" | "child" | "other" };

const PARTNER_COLOR = "#d39bb8";
const OTHER_COLOR = "#a39b8d";
const NO_MEMBERS: FamilyMember[] = [];
const NO_EVENTS: AnnualEvent[] = [];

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
  const store = useLifeStore();
  const members = useLive(familyMembersQ);
  const events = useLiveOr(annualEventsQ, NO_EVENTS);
  const profile = useLive(profileQ);
  const list = members.data ?? NO_MEMBERS;
  const selfBirth = profile.data?.birthDate;
  const people = useMemo(() => toPeople(list, selfBirth), [list, selfBirth]);

  const saveMember = useCallback((m: FamilyMember) => store.saveFamilyMember(m), [store]);
  const deleteMember = useCallback((id: string) => store.deleteFamilyMember(id), [store]);
  const saveEvents = useCallback((next: AnnualEvent[]) => store.changeAnnualEvents(() => next), [store]);

  return { members: list, events, people, loaded: !members.loading && !profile.loading, saveMember, deleteMember, saveEvents };
};
