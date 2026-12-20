// src/utils/locate.ts — 今の場所（県 市）と気温を調べる（2026-12-20、日記の「📍今の場所」を押したときだけ）
//
// 位置はスマホの位置情報。県と市は OpenStreetMap の Nominatim、気温は Open-Meteo（どちらも無料・登録なし）に
// 緯度と経度だけを送って調べる。押したときにしか動かない。

export interface Here {
  place: string;
  temp?: number;
}

export class LocateError extends Error {}

const position = (): Promise<GeolocationPosition> =>
  new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new LocateError("この端末では位置情報が使えません"));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, (e) => {
      reject(new LocateError(e.code === e.PERMISSION_DENIED ? "位置情報が許可されていません。Chromeのサイトの設定で位置情報を許可してね" : "今の場所がわかりませんでした"));
    }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 5 * 60_000 });
  });

/** Nominatim の答えから「宮崎県 日向市」の形を作る（名前の終わりの字で県と市町村を見分ける） */
export const placeFromNominatim = (data: unknown): string => {
  const d = (data ?? {}) as { address?: Record<string, string>; display_name?: string };
  const a = d.address ?? {};
  const parts = [a.province, a.state, a.city, a.town, a.village, a.county, ...(d.display_name ?? "").split(",").map((x) => x.trim())].filter(
    (x): x is string => typeof x === "string" && x.length > 0,
  );
  const pref = parts.find((x) => /[都道府県]$/.test(x));
  const city = [a.city, a.town, a.village].find((x) => typeof x === "string" && /[市区町村]$/.test(x)) ?? parts.find((x) => /[市町村]$/.test(x)) ?? parts.find((x) => /区$/.test(x));
  return [pref, city].filter(Boolean).join(" ");
};

export const locateHere = async (): Promise<Here> => {
  const pos = await position();
  const lat = pos.coords.latitude.toFixed(4);
  const lon = pos.coords.longitude.toFixed(4);
  const [geo, weather] = await Promise.allSettled([
    fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=ja&lat=${lat}&lon=${lon}`).then((r) => (r.ok ? r.json() : null)),
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m`).then((r) => (r.ok ? r.json() : null)),
  ]);
  const place = geo.status === "fulfilled" ? placeFromNominatim(geo.value) : "";
  if (!place) throw new LocateError("場所の名前がわかりませんでした。電波のあるところでもう一度試してね");
  const t = weather.status === "fulfilled" ? (weather.value as { current?: { temperature_2m?: unknown } } | null)?.current?.temperature_2m : undefined;
  return typeof t === "number" ? { place, temp: Math.round(t) } : { place };
};
