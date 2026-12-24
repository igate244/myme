import { test } from "node:test";
import assert from "node:assert/strict";
import { placeFromNominatim } from "../src/utils/locate.ts";

test("場所：Nominatim の答えから「県 市」", () => {
  assert.equal(placeFromNominatim({ address: { province: "福岡県", city: "福岡市", country: "日本" } }), "福岡県 福岡市");
  assert.equal(placeFromNominatim({ address: { state: "東京都", city: "港区" } }), "東京都 港区");
  assert.equal(placeFromNominatim({ address: { province: "福岡県", city: "福岡市", suburb: "中央区" } }), "福岡県 福岡市");
  assert.equal(placeFromNominatim({ address: { province: "福岡県", town: "志免町" } }), "福岡県 志免町");
  assert.equal(placeFromNominatim({ display_name: "久留米市, 福岡県, 830-0000, 日本" }), "福岡県 久留米市");
  assert.equal(placeFromNominatim(null), "");
});
