// src/components/search/SearchButton.tsx — 見出しの右の虫めがね（全部まとめて検索）
import React from "react";
import { secondaryButtonStyle } from "../uiStyles";
import { openSearch, type SearchTab } from "./openSearch";

const SearchButton: React.FC<{ tab?: SearchTab; style?: React.CSSProperties }> = ({ tab, style }) => (
  <button
    type="button"
    aria-label="検索"
    onClick={() => openSearch(tab)}
    style={{ ...secondaryButtonStyle, width: 40, height: 30, padding: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0, alignSelf: "center", ...style }}
  >
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-4-4" />
    </svg>
  </button>
);

export default SearchButton;
