// src/components/korekara/useFuture.ts — これから（未来の年表）に必要なものを読み込む
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { buildFuture } from "../../domain/future";
import type { BucketItem, LegacyItem } from "../../domain/models";
import { todayString } from "../strategy/common";
import type { useFamily } from "../kiroku/useFamily";

export const useFuture = (family: ReturnType<typeof useFamily>) => {
  const { user } = useAuth();
  const store = useLifeStore();
  const [buckets, setBuckets] = useState<BucketItem[]>([]);
  const [letters, setLetters] = useState<LegacyItem[]>([]);
  const [reviewedAt, setReviewedAt] = useState<string | undefined>(undefined);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    if (!user) return;
    try {
      const [b, l, r] = await Promise.all([store.getBucketList(user.uid), store.getLegacies(user.uid), store.getSelfReviewedAt()]);
      setBuckets(b);
      setLetters(l);
      setReviewedAt(r);
    } catch (e) {
      console.error("これからの読み込みに失敗しました", e);
    } finally {
      setLoaded(true);
    }
  }, [user, store]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const today = todayString();
  const entries = useMemo(
    () => buildFuture({ buckets, letters, people: family.people, annual: family.events, today, reviewedAt }),
    [buckets, letters, family.people, family.events, today, reviewedAt],
  );

  return { buckets, letters, reviewedAt, entries, loaded, reload, today };
};
