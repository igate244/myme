// src/components/korekara/useFuture.ts — VISION（未来の年表）に出すもの
import { useMemo } from "react";
import { buildFuture } from "../../domain/future";
import type { BucketItem, LegacyItem } from "../../domain/models";
import { bucketListQ, legaciesQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { getTodayString } from "../../utils/dateUtils";
import type { useFamily } from "../kiroku/useFamily";

const NO_BUCKETS: BucketItem[] = [];
const NO_LETTERS: LegacyItem[] = [];

export const useFuture = (family: ReturnType<typeof useFamily>) => {
  const b = useLive(bucketListQ);
  const l = useLive(legaciesQ);
  const buckets = b.data ?? NO_BUCKETS;
  const letters = l.data ?? NO_LETTERS;
  const today = getTodayString();
  const entries = useMemo(() => buildFuture(buckets, letters, family.people, today), [buckets, letters, family.people, today]);
  return { buckets, letters, entries, loaded: !b.loading && !l.loading, error: b.error ?? l.error, retry: () => (b.error ? b : l).retry(), today };
};
