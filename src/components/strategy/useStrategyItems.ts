// src/components/strategy/useStrategyItems.ts — 真理図鑑・名言のデータ操作（両方の画面で共用）
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { StrategyItem, StrategyItemInput } from "../../domain/models";
import { strategiesQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { useSaving } from "../../store/useSaving";
import { getTodayString } from "../../utils/dateUtils";
import { newId } from "../../utils/id";

export const toInput = (item: StrategyItem): StrategyItemInput => ({
  kind: item.kind,
  category: item.category,
  title: item.title,
  detail: item.detail,
  source: item.source,
  emotions: item.emotions,
  pinned: item.pinned,
  notes: item.notes,
  fields: item.fields,
  origin: item.origin,
  foundDate: item.foundDate,
  lifeLogId: item.lifeLogId,
  verdict: item.verdict,
  strength: item.strength,
});

const NONE: StrategyItem[] = [];

export const useStrategyItems = () => {
  const store = useLifeStore();
  const live = useLive(strategiesQ);
  const { saving, error, run } = useSaving();

  const save = (id: string | null, input: StrategyItemInput): Promise<boolean> =>
    run(() => (id ? store.updateStrategyItem(id, input) : store.addStrategyItem(input)));
  const remove = async (id: string): Promise<boolean> =>
    window.confirm("削除しますか？") && (await run(() => store.deleteStrategyItem(id), "削除に失敗しました"));
  /** 「また実感した」を1件足す */
  const addReconfirm = (item: StrategyItem, text: string, date = getTodayString()): Promise<boolean> =>
    save(item.id, { ...toInput(item), notes: [{ id: newId(), date, text }, ...item.notes] });
  const removeReconfirm = (item: StrategyItem, noteId: string): Promise<boolean> =>
    save(item.id, { ...toInput(item), notes: item.notes.filter((n) => n.id !== noteId) });

  return {
    items: live.data ?? NONE,
    loading: live.loading,
    saving,
    error: error ?? (live.error ? "読み込みに失敗しました" : null),
    save,
    remove,
    addReconfirm,
    removeReconfirm,
  };
};
