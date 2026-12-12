// Firmaets logo og navn til utskrifter (plakater, planer, rapporter) – hentes fra kundens egen konto, som data-URL så den kommer med i utskriftsvinduet
import { api, API_URL, hentToken } from "./api";
let lagret: Promise<{ logo: string | null; navn: string }> | null = null;
export function hentLogoData(): Promise<{ logo: string | null; navn: string }> {
  if (!lagret) lagret = (async () => {
    try {
      const k = await api("/kunde-auth/meg").then((r) => (r.ok ? r.json() : null)); const navn = String(k?.navn ?? ""); const u: string | null = k?.logoUrl ?? null;
      if (!u) return { logo: null, navn };
      if (u.startsWith("data:")) return { logo: u, navn };
      const url = /^https?:/.test(u) ? u : `${API_URL}${u.startsWith("/") ? "" : "/"}${u}`;
      const b = await fetch(url, { headers: url.startsWith(API_URL) ? { Authorization: `Bearer ${hentToken()}` } : {} }).then((r) => (r.ok ? r.blob() : null));
      if (!b) return { logo: null, navn };
      return { logo: await new Promise<string>((ok, feil) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result)); fr.onerror = feil; fr.readAsDataURL(b); }), navn };
    } catch { lagret = null; return { logo: null, navn: "" }; }
  })();
  return lagret;
}
// <img>-tagg til HTML i utskriftsvinduet (tom tekst uten logo)
export const logoHtml = (logo: string | null, stil = "max-width:60%;max-height:110px;margin-bottom:8px") => (logo ? `<img src="${logo}" alt="" style="width:auto;${stil}"/>` : "");
