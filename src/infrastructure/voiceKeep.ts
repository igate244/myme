// src/infrastructure/voiceKeep.ts — 「話す」の録音を、文章になるまで端末に取っておく（2026-12-25）
//
// 前は録音をその場で Gemini に送るだけだったので、電波が悪い・Gemini が答えない・途中で閉じると、話した分が丸ごと消えていた。
// 録り終わったらまずここに置き、日記の文章に入ったら消す。残っていれば日記を書く画面に出て、もう一度文章にできる。
import Dexie, { type Table } from "dexie";
import type { VoiceTodo } from "../domain/aiDiary";

export interface KeptVoice {
  id: string;
  /** 録音した日 YYYY-MM-DD（「明日までに」などを、話した日で読むため） */
  date: string;
  sec: number;
  type: string;
  blob: Blob;
  createdAt: number;
  /** 文章にはできたが、入れる前に画面が閉じられたとき（もう一度送らなくて済む） */
  done?: { diary: string; todos: VoiceTodo[] };
}

const vdb = new Dexie("MymeVoices") as Dexie & { voices: Table<KeptVoice, string> };
vdb.version(1).stores({ voices: "id, createdAt" });

export const keepVoice = (v: KeptVoice): Promise<unknown> => vdb.voices.put(v);
export const dropVoice = (id: string): Promise<void> => vdb.voices.delete(id);
export const keptVoices = (): Promise<KeptVoice[]> => vdb.voices.orderBy("createdAt").toArray();
