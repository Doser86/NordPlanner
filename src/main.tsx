import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import { App } from "./App";
import { startOversetter } from "./oversett";
import "@fontsource-variable/ibm-plex-sans";
import "./design.css";
import "./styles.css";
import "./tema.css";

// Omdiriger lokale API-kall til Electron (det lokale laget). Alt annet går som vanlig.
const LOKAL = /^\/(prosjekt-plan|prosjekt-fremdrift|prosjekt-kortid|prosjekt-kalender|tilgjengelighet|kunde-auth|tilleggsroller|time-oppsett|prosjekter|bibliotek)\b/;
const npApi = (window as any).nordplanner?.api;
if (npApi) {
  const orig = window.fetch.bind(window);
  window.fetch = async (input: any, init?: any) => {
    const url = (typeof input === "string" ? input : input?.url ?? "").replace(/^https?:\/\/[^/]+/, "");
    if (LOKAL.test(url)) {
      const method = (init?.method || "GET").toUpperCase();
      let body: any = init?.body ?? null;
      if (body instanceof Blob) body = new Uint8Array(await body.arrayBuffer());
      else if (body && typeof body !== "string" && !(body instanceof Uint8Array)) body = String(body);
      const res = await npApi({ method, path: url, body });
      return new Response(res.body ?? "", { status: res.status, headers: { "Content-Type": res.contentType || "application/json" } });
    }
    return orig(input, init);
  };
}

document.documentElement.dataset.theme = new URLSearchParams(location.search).get("tema") || localStorage.getItem("nordplanner.tema") || "light";

// Test: ?sprak=de setter språk før oppstart (brukes bare i test, ufarlig i produksjon).
const sprakParam = new URLSearchParams(location.search).get("sprak");
if (sprakParam) localStorage.setItem("mtn_sprak", sprakParam);

createRoot(document.getElementById("root")!).render(<StrictMode><HashRouter><App /></HashRouter></StrictMode>);

// Oversett DOM-teksten til valgt språk (norsk er kilde og oversettes ikke).
startOversetter();
