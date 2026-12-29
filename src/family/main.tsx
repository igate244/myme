import React from "react";
import ReactDOM from "react-dom/client";
import { AuthProvider } from "../auth/AuthContext";
import FamilyApp from "./FamilyApp";
import "./family.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <AuthProvider>
      <FamilyApp />
    </AuthProvider>
  </React.StrictMode>,
);

// ホーム画面に置いて、電波が無くても前に見た分を開けるように。新しい版は、次に開いた時に変わる
if ("serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .then((reg) => document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && void reg?.update()?.catch(() => undefined)))
      .catch(() => undefined);
  });
}
