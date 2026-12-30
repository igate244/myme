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

/**
 * 元の写真から一覧用の小さい写真を作る。w・h は元の大きさ（向きを直したもの）。元のファイルには触らない。
 * createImageBitmap は1枚を丸ごとメモリに広げるので、1億画素のような写真で落ちることがある。
 * <img> から小さいキャンバスに描くと、ブラウザが小さく読みながら描くので軽い。
 */
export const smallOf = async (file: Blob, max: number, quality = 0.8): Promise<{ small: Blob; w: number; h: number }> => {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("このブラウザでは開けない形の写真です"));
      img.src = url;
    });
    const [w, h] = [img.naturalWidth, img.naturalHeight];
    if (!w || !h) throw new Error("写真の大きさが分かりません");
    const scale = Math.min(1, max / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("写真を小さくできませんでした");
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#fff"; // 透けている PNG の背景
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const small = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    canvas.width = 0; // すぐメモリを返す
    if (!small) throw new Error("写真を小さくできませんでした");
    return { small, w, h };
  } finally {
    URL.revokeObjectURL(url);
  }
};

/** 動画の最初のほうの1コマを、長い辺 max px の JPEG にする（一覧の小さい絵） */
export const videoPoster = (file: Blob | string, max = 360, quality = 0.72): Promise<Blob> =>
  new Promise((resolve, reject) => {
    const url = typeof file === "string" ? file : URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const done = (err?: Error, blob?: Blob | null): void => {
      if (typeof file !== "string") URL.revokeObjectURL(url);
      video.removeAttribute("src"); // 続きを読みに行かせない
      if (blob) resolve(blob);
      else reject(err ?? new Error("動画の絵を作れませんでした"));
    };
    const timer = setTimeout(() => done(new Error("動画の読み込みに時間がかかりすぎました")), 20000);
    video.onerror = () => {
      clearTimeout(timer);
      done(new Error("この動画は読めませんでした"));
    };
    video.onloadedmetadata = () => {
      // 再生するまで中身を読まない端末（iPhone など）では、音を消して一瞬だけ動かす
      setTimeout(() => !drawn && void video.play().then(() => (video.pause(), setTimeout(draw, 200)), () => undefined), 4000);
      video.currentTime = Math.min(0.5, (video.duration || 1) / 2);
    };
    const draw = (): void => {
      if (drawn) return;
      drawn = true;
      clearTimeout(timer);
      if (!video.videoWidth) return done(new Error("音しか読めない動画でした"));
      const scale = Math.min(1, max / Math.max(video.videoWidth || max, video.videoHeight || max));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round((video.videoWidth || max) * scale));
      canvas.height = Math.max(1, Math.round((video.videoHeight || max) * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return done(new Error("絵を作れませんでした"));
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((b) => done(undefined, b), "image/jpeg", quality);
    };
    let drawn = false;
    video.onseeked = () => {
      // 「動いた」の知らせより後に絵が出るブラウザ（Safari など）がある。絵が出たのを待ってから写す
      const tells = "requestVideoFrameCallback" in HTMLVideoElement.prototype;
      if (tells) video.requestVideoFrameCallback(draw);
      setTimeout(draw, tells ? 700 : 150);
    };
    video.src = url;
  });

/** 動画の1コマを作れなかった時の、暗い1枚 */
export const plainPoster = (): Promise<Blob> =>
  new Promise((resolve, reject) => {
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = 270;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#24211d";
      ctx.fillRect(0, 0, 480, 270);
    }
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("絵を作れませんでした"))), "image/jpeg", 0.8);
  });
