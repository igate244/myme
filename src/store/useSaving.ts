// src/store/useSaving.ts — 保存ボタンの「保存中」と失敗の言葉をまとめて持つ
import { useCallback, useState } from "react";

export const useSaving = () => {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** うまくいったら true */
  const run = useCallback(async (work: () => Promise<unknown>, message = "保存に失敗しました"): Promise<boolean> => {
    setSaving(true);
    try {
      await work();
      setError(null);
      return true;
    } catch (e) {
      console.error(e);
      setError(message);
      return false;
    } finally {
      setSaving(false);
    }
  }, []);
  return { saving, error, run };
};
