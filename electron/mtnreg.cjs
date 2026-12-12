// Synk mot MTN-reg-portalen: logg inn i portalens eget vindu (passordet går aldri via NordPlanner),
// hent tokenet portalen lagrer, og bruk portalens API til å hente og sende planer.
const { BrowserWindow, net } = require("electron");
const API = process.env.MTN_API || "https://api.mtn-reg.no";
const PORTAL = process.env.MTN_PORTAL || "https://portal.mtn-reg.no";
let token = null;
const settToken = (t) => { token = t || null; };
const harToken = () => !!token;

// Åpner portalens innlogging og venter til portalen har lagret et token (mtn_portal_token).
function loggInn() {
  return new Promise((resolve, reject) => {
    const win = new BrowserWindow({ width: 480, height: 720, title: "Logg inn på MTN-reg", autoHideMenuBar: true, webPreferences: { partition: "persist:mtnreg" } });
    win.loadURL(PORTAL);
    let ferdig = false;
    const les = async () => {
      if (win.isDestroyed()) return null;
      try { return await win.webContents.executeJavaScript('localStorage.getItem("mtn_portal_token") || sessionStorage.getItem("mtn_portal_token") || ""'); } catch { return ""; }
    };
    const poll = setInterval(async () => {
      const t = await les();
      if (t) { ferdig = true; clearInterval(poll); token = t; if (!win.isDestroyed()) win.close(); resolve({ ok: true, token: t }); }
    }, 1000);
    win.on("closed", () => { clearInterval(poll); if (!ferdig) reject(new Error("Innloggingen ble avbrutt")); });
  });
}

async function api(path, opts = {}) {
  if (!token) throw new Error("Ikke innlogget på MTN-reg");
  const headers = { Authorization: `Bearer ${token}`, ...(opts.body ? { "Content-Type": "application/json" } : {}), ...(opts.headers || {}) };
  return net.fetch(API + path, { ...opts, headers });
}
const ja = async (r) => (r.ok ? r.json().catch(() => null) : null);

async function meg() { try { return await ja(await api("/kunde-auth/meg")); } catch { return null; } }
async function prosjekter() { const x = await ja(await api("/prosjekter")); return Array.isArray(x) ? x.map((p) => ({ id: p.id, navn: p.navn, nummer: p.nummer ?? null })) : []; }
// Planene i et portalprosjekt
async function planer(pid) { const x = await ja(await api(`/prosjekt-plan/prosjekt/${encodeURIComponent(pid)}`)); return x ? { styrer: x.styrer, prosjekt: x.prosjekt, planer: x.planer ?? [] } : null; }
async function hentPlan(id) { return ja(await api(`/prosjekt-plan/${encodeURIComponent(id)}`)); } // { id, navn, data, basis, revisjon, ... }
// Oppdater en portalplan (autolagring), eller lag en ny i prosjektet
async function lagrePlan(id, data, navn) { const r = await api(`/prosjekt-plan/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify({ data, navn }) }); return r.ok; }
async function nyPlan(pid, data, navn) { const r = await api(`/prosjekt-plan/prosjekt/${encodeURIComponent(pid)}`, { method: "POST", body: JSON.stringify({ data, navn: navn || "Fremdriftsplan" }) }); const x = await ja(r); return r.ok ? x.id : null; }

module.exports = { settToken, harToken, loggInn, meg, prosjekter, planer, hentPlan, lagrePlan, nyPlan, API, PORTAL };
