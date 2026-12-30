// src/components/kiroku/linkedMovies.ts — もうドライブに入れてある動画を、子どもの成長に載せる（2026-12-30 本人「そのリンクも貼れるといい」）
//
// 動画は動かさず、写しも作らず、消さない。記録には「どの動画か」だけを残す。押すとドライブで開く（家族への許しは driveLooks）。

/** 貼られた文字から、ドライブのファイルの id。フォルダや、ほかのサービスのリンクは null */
export const driveIdIn = (text: string): string | null => {
  let url: URL;
  try {
    url = new URL(/https?:\/\/\S+/.exec(text)?.[0] ?? "");
  } catch {
    return null;
  }
  if (!["drive.google.com", "docs.google.com", "drive.usercontent.google.com"].includes(url.hostname)) return null;
  const id = /\/file\/(?:u\/\d+\/)?d\/([\w-]{15,})/.exec(url.pathname)?.[1] ?? (/^\/(?:u\/\d+\/)?(?:open|uc|download)$/.test(url.pathname) ? url.searchParams.get("id") : null);
  return id && /^[\w-]{15,}$/.test(id) ? id : null;
};

/** 貼ったリンクが使えない理由 */
export const linkProblem = (text: string): string =>
  /photos\.(app\.goo\.gl|google\.com)/.test(text)
    ? "それはGoogleフォトのリンクだね。フォトの動画は、スマホに保存してから「写真・動画」で付けてね"
    : /drive\.google\.com\/.*folders\//.test(text)
      ? "それはフォルダのリンクだね。動画そのもののリンクを貼るか、「ドライブの中から選ぶ」を押してね"
      : "ドライブの動画のリンクではないみたい。「ドライブの中から選ぶ」からも選べるよ";
