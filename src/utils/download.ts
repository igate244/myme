// src/utils/download.ts

/**
 * ファイルとして保存させる（スマホでは「ダウンロード」に入る）。
 * 以前は a 要素を document に追加せず、URL も即座に解放していたため、
 * ブラウザによってはダウンロードが始まらないことがあった。
 */
export const downloadBlob = (fileName: string, blob: Blob): void => {
  const url = URL.createObjectURL(blob);

  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};

export const downloadJson = (fileName: string, data: unknown): void => downloadBlob(fileName, new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));

/** 文字のファイル。先頭の印（BOM）は、スマホの中で開いて見るときに文字化けしないように */
export const textFile = (fileName: string, text: string): File => new File([`\uFEFF${text}`], fileName, { type: "text/plain" });
/** 共有の画面からほかのアプリに送れるか */
export const canShareFile = (file: File): boolean => {
  try {
    return typeof navigator.share === "function" && navigator.canShare?.({ files: [file] }) === true;
  } catch {
    return false;
  }
};
