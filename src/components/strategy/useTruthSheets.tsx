// src/components/strategy/useTruthSheets.tsx — 真理を1つ開く・書く・直すシート（真理図鑑と CORE の「考え方」の箱で共用）
import { useMemo, useState } from "react";
import { useBackClose } from "../../hooks/useBackClose";
import type { LifeLog, StrategyItem, StrategyKind } from "../../domain/models";
import { lifeLogsQ } from "../../store/queries";
import { useLiveOr } from "../../store/useLive";
import FieldSettings from "./FieldSettings";
import TruthDetail from "./TruthDetail";
import TruthEditor from "./TruthEditor";
import { isTruth, isUnfound, numberTruths, useTruthFields } from "./common";
import type { useStrategyItems } from "./useStrategyItems";

const NO_LOGS: LifeLog[] = [];

export const useTruthSheets = (data: ReturnType<typeof useStrategyItems>) => {
  const { items, saving, save, remove, addReconfirm, removeReconfirm } = data;
  const { fields, save: saveFields, fieldsOf } = useTruthFields();
  const lifeLogs = useLiveOr(lifeLogsQ, NO_LOGS);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ item: StrategyItem | null; kind?: StrategyKind } | null>(null);
  const [showFields, setShowFields] = useState(false);
  useBackClose(openId !== null, () => setOpenId(null));
  useBackClose(editing !== null, () => setEditing(null));
  useBackClose(showFields, () => setShowFields(false));

  const numbers = useMemo(() => numberTruths(items), [items]);
  const fieldCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of items) if (isTruth(t) && !isUnfound(t)) for (const f of t.fields) counts.set(f, (counts.get(f) ?? 0) + 1);
    return counts;
  }, [items]);
  const openItem = items.find((i) => i.id === openId) ?? null;

  const node = (
    <>
      {openItem && !editing && (
        <TruthDetail
          item={openItem}
          no={numbers.get(openItem.id)}
          lifeLog={lifeLogs.find((l) => l.id === openItem.lifeLogId)}
          fields={fieldsOf(openItem)}
          saving={saving}
          onReconfirm={(text) => addReconfirm(openItem, text)}
          onRemoveReconfirm={(noteId) => void removeReconfirm(openItem, noteId)}
          onEdit={() => setEditing({ item: openItem })}
          onClose={() => setOpenId(null)}
        />
      )}
      {editing && (
        <TruthEditor
          item={editing.item}
          defaultKind={editing.kind}
          lifeLogs={lifeLogs}
          fields={fields}
          onEditFields={() => setShowFields(true)}
          saving={saving}
          onSave={(input) => void save(editing.item?.id ?? null, input).then((ok) => ok && setEditing(null))}
          onDelete={
            editing.item
              ? () =>
                  void remove(editing.item!.id).then((ok) => {
                    if (!ok) return;
                    setEditing(null);
                    setOpenId(null);
                  })
              : undefined
          }
          onClose={() => setEditing(null)}
        />
      )}
      {showFields && <FieldSettings fields={fields} counts={fieldCounts} onSave={saveFields} onClose={() => setShowFields(false)} />}
    </>
  );
  return {
    node,
    numbers,
    fields,
    fieldsOf,
    fieldCounts,
    /** 中身のあるものは詳しく、まだ見つけてないものは書く画面で開く */
    open: (item: StrategyItem) => (isUnfound(item) ? setEditing({ item }) : setOpenId(item.id)),
    write: (kind?: StrategyKind) => setEditing({ item: null, kind }),
    editFields: () => setShowFields(true),
  };
};
