// Kobling til MTN-reg-portalen («Logg inn med MTN-reg»): e-post og passord (samme som i portalen) sendes én gang til
// /nord/logg-inn. Portalen gir tilbake en nøkkel som bare gjelder denne PC-en, dette programmet og én kunde.
// Nøkkelen kan fjernes i portalen (Min profil → Vidde-programmer); da blir ViddePlanner logget ut med en gang.
const { app, net } = require("electron");
const os = require("node:os");
const API = process.env.MTN_API || "https://api.mtn-reg.no";
const PORTAL = process.env.MTN_PORTAL || "https://portal.mtn-reg.no";
let token = null;
let vedUtlogging = () => {};
const settToken = (t) => { token = t || null; };
const harToken = () => !!token;
const narUtlogget = (fn) => { vedUtlogging = fn; };

// Nøkler fra den gamle innloggingen (portalvinduet) er ikke knyttet til en kobling og kan ikke fjernes i portalen – de godtas ikke lenger
function erNordNokkel(t) {
  try { const p = JSON.parse(Buffer.from(String(t).split(".")[1], "base64url").toString("utf8")); return !!p.nord; } catch { return false; }
}

const OS = { win32: "Windows", darwin: "Mac", linux: "Linux" };
const enhet = () => ({ program: "nordplanner", enhetNavn: (os.hostname() || "PC").slice(0, 60), os: OS[process.platform] || process.platform, versjon: app.getVersion() });

async function post(path, body, medToken) {
  const headers = { "Content-Type": "application/json", ...(medToken && token ? { Authorization: `Bearer ${token}` } : {}) };
  const r = await net.fetch(API + path, { method: "POST", headers, body: JSON.stringify(body || {}) });
  const x = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, x };
}
const feilTekst = (x, standard) => (typeof x?.feil === "string" ? x.feil : standard);

// Svar: { token, navn, kunde } når koblet, eller { velg: [{kontaktId, kundeNavn}], valgToken } når brukeren har flere kunder
async function loggInn(epost, passord) {
  let r;
  try { r = await post("/nord/logg-inn", { epost, passord, ...enhet() }); } catch { throw new Error("Får ikke kontakt med MTN-reg. Sjekk nettet."); }
  if (!r.ok) throw new Error(feilTekst(r.x, "Kunne ikke logge inn"));
  if (r.x.token) token = r.x.token;
  return r.x;
}
async function velgKunde(kontaktId, valgToken) {
  let r;
  try { r = await post("/nord/velg-kunde", { kontaktId, valgToken }); } catch { throw new Error("Får ikke kontakt med MTN-reg. Sjekk nettet."); }
  if (!r.ok || !r.x.token) throw new Error(feilTekst(r.x, "Kunne ikke logge inn"));
  token = r.x.token;
  return r.x;
}
async function loggUt() {
  if (token) { try { await post("/nord/logg-ut", {}, true); } catch { /* frakoblet: koblingen kan fjernes i portalen */ } }
  token = null;
}

class IkkeInnlogget extends Error {}
async function api(path, opts = {}) {
  if (!token) throw new IkkeInnlogget("Ikke innlogget på MTN-reg");
  const headers = { Authorization: `Bearer ${token}`, ...(opts.body ? { "Content-Type": "application/json" } : {}), ...(opts.headers || {}) };
  const r = await net.fetch(API + path, { ...opts, headers });
  if (r.status === 401) { token = null; vedUtlogging(); throw new IkkeInnlogget("Du er logget ut av MTN-reg (koblingen er fjernet eller utløpt). Logg inn på nytt."); }
  return r;
}
const ja = async (r) => (r.ok ? r.json().catch(() => null) : null);

async function meg() { try { return await ja(await api("/nord/meg")); } catch { return null; } }
async function prosjekter() { const x = await ja(await api("/prosjekter")); return Array.isArray(x) ? x.map((p) => ({ id: p.id, navn: p.navn, nummer: p.nummer ?? null })) : []; }
// Planene i et portalprosjekt
async function planer(pid) { const r = await api(`/prosjekt-plan/prosjekt/${encodeURIComponent(pid)}`); if (r.status === 404) return null; const x = await ja(r); return x ? { styrer: x.styrer, prosjekt: x.prosjekt, planer: x.planer ?? [] } : null; }
async function hentPlan(id) { const r = await api(`/prosjekt-plan/${encodeURIComponent(id)}`); if (r.status === 404) return { slettet: true }; return ja(r); } // { id, navn, data, styrer, ... }
async function lagrePlan(id, data, navn) { const r = await api(`/prosjekt-plan/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify({ data, navn }) }); return r.ok; }
async function nyPlan(pid, data, navn) { const r = await api(`/prosjekt-plan/prosjekt/${encodeURIComponent(pid)}`, { method: "POST", body: JSON.stringify({ data, navn: navn || "Fremdriftsplan" }) }); const x = await ja(r); return r.ok && x ? x.id : null; }
// 3-ukers plan
async function hentKortid(pid) { const r = await api(`/prosjekt-kortid/${encodeURIComponent(pid)}`); return ja(r); }
async function lagreKortid(pid, d) { const r = await api(`/prosjekt-kortid/${encodeURIComponent(pid)}`, { method: "PUT", body: JSON.stringify({ ...d, revisjon: false }) }); return r.ok; }

module.exports = { settToken, harToken, narUtlogget, erNordNokkel, loggInn, velgKunde, loggUt, meg, prosjekter, planer, hentPlan, lagrePlan, nyPlan, hentKortid, lagreKortid, IkkeInnlogget, API, PORTAL };
