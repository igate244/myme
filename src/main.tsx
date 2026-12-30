import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { watchAppUpdate } from "./infrastructure/appUpdate";
import { startAt } from "./startAt";
import "./index.css";

startAt();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

// PWA：オフラインでも開けるようにする。新しい版への切り替えは infrastructure/appUpdate.ts
if ("serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", watchAppUpdate);
}
