import { test } from "node:test";
import assert from "node:assert/strict";
import { placeFromNominatim } from "../src/utils/locate.ts";

test("場所：Nominatim の答えから「県 市」", () => {
  assert.equal(placeFromNominatim({ address: { province: "宮崎県", city: "日向市", country: "日本" } }), "宮崎県 日向市");
  assert.equal(placeFromNominatim({ address: { state: "東京都", city: "港区" } }), "東京都 港区");
  assert.equal(placeFromNominatim({ address: { province: "福岡県", city: "福岡市", suburb: "中央区" } }), "福岡県 福岡市");
  assert.equal(placeFromNominatim({ address: { province: "宮崎県", town: "高千穂町" } }), "宮崎県 高千穂町");
  assert.equal(placeFromNominatim({ display_name: "延岡市, 宮崎県, 882-0000, 日本" }), "宮崎県 延岡市");
  assert.equal(placeFromNominatim(null), "");
});
