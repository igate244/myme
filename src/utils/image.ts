// src/utils/image.ts — 写真を送る前に小さくする（長い辺を max px、JPEG）
export const shrinkImage = async (file: Blob, max = 1600, quality = 0.82): Promise<Blob> => {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  return blob ?? file;
};

/** 動画の最初のほうの1コマを、長い辺 max px の JPEG にする（一覧の小さい絵） */
export const videoPoster = (file: Blob, max = 360, quality = 0.72): Promise<Blob> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const done = (err?: Error, blob?: Blob | null): void => {
      URL.revokeObjectURL(url);
      if (blob) resolve(blob);
      else reject(err ?? new Error("動画の絵を作れませんでした"));
    };
    const timer = setTimeout(() => done(new Error("動画の読み込みに時間がかかりすぎました")), 20000);
    video.onerror = () => {
      clearTimeout(timer);
      done(new Error("この動画は読めませんでした"));
    };
    video.onloadedmetadata = () => {
      video.currentTime = Math.min(0.5, (video.duration || 1) / 2);
    };
    video.onseeked = () => {
      clearTimeout(timer);
      const scale = Math.min(1, max / Math.max(video.videoWidth || max, video.videoHeight || max));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round((video.videoWidth || max) * scale));
      canvas.height = Math.max(1, Math.round((video.videoHeight || max) * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return done(new Error("絵を作れませんでした"));
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((b) => done(undefined, b), "image/jpeg", quality);
    };
    video.src = url;
  });
