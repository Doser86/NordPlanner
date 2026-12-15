const { app, BrowserWindow, ipcMain, dialog, safeStorage } = require("electron");
const { settOppMeny } = require("./meny.cjs");
const path = require("node:path");
const fs = require("node:fs");
const local = require("./local.cjs");
const updater = require("./updater.cjs");
const mtnreg = require("./mtnreg.cjs");
const mtnsynk = require("./mtnsynk.cjs");
let mainWin = null;

// --- MTN-reg: innlogging (e-post og passord, samme som i portalen) og synk ---
// Nøkkelen lagres kryptert med operativsystemets nøkkelring når det er mulig (safeStorage), og vises aldri i vinduet.
function lagreNokkel(t) {
  if (!t) { local.settProfil({ mtnNokkel: null, mtnToken: null }); return; }
  let v = { ren: t };
  try { if (safeStorage.isEncryptionAvailable()) v = { kryptert: safeStorage.encryptString(t).toString("base64") }; } catch { /* lagres uten kryptering */ }
  local.settProfil({ mtnNokkel: v, mtnToken: null });
}
function lesNokkel() {
  const v = local.profil().mtnNokkel;
  if (!v) return null;
  try { if (v.kryptert) return safeStorage.decryptString(Buffer.from(v.kryptert, "base64")); } catch { return null; }
  return v.ren || null;
}
mtnreg.narUtlogget(() => { lagreNokkel(null); if (mainWin) mainWin.webContents.send("mtn-utlogget"); });
const feil = (e) => ({ feil: String((e && e.message) || e) });

ipcMain.handle("mtn.status", async () => {
  if (!mtnreg.harToken()) return { connected: false, user: null, portal: mtnreg.PORTAL };
  const user = await mtnreg.meg();
  return { connected: mtnreg.harToken(), user, portal: mtnreg.PORTAL };
});
ipcMain.handle("mtn.login", async (_e, epost, passord) => {
  try { const r = await mtnreg.loggInn(String(epost || ""), String(passord || "")); if (r.velg) return { velg: r.velg, valgToken: r.valgToken }; lagreNokkel(r.token); return { ok: true, user: await mtnreg.meg() }; }
  catch (e) { return feil(e); }
});
ipcMain.handle("mtn.chooseCustomer", async (_e, kontaktId, valgToken) => {
  try { const r = await mtnreg.velgKunde(String(kontaktId || ""), String(valgToken || "")); lagreNokkel(r.token); return { ok: true, user: await mtnreg.meg() }; }
  catch (e) { return feil(e); }
});
ipcMain.handle("mtn.logout", async () => { await mtnreg.loggUt(); lagreNokkel(null); return true; });
ipcMain.handle("mtn.projects", async () => { try { return await mtnreg.prosjekter(); } catch (e) { return feil(e); } });
ipcMain.handle("mtn.link", (_e, localId) => local.kobletTil(localId));
// Hent et portalprosjekt hit som nytt ViddePlanner-prosjekt (koblet, så det kan synkes videre)
ipcMain.handle("mtn.pull", async (_e, pid) => {
  try {
    const pr = await mtnreg.planer(pid); if (!pr) return { feil: "Fant ikke prosjektet i portalen" };
    const full = []; for (const pl of pr.planer) { const x = await mtnreg.hentPlan(pl.id); if (x && !x.slettet) full.push({ id: x.id, navn: x.navn, data: x.data, basis: x.basis, revisjon: x.revisjon, mtnProsjektId: pid }); }
    const ny = local.leggInnProsjekt(pr.prosjekt && pr.prosjekt.navn || "MTN-reg-prosjekt", full);
    local.kobleTil(ny.id, pid);
    const s = await mtnsynk.synk(syncLocal, ny.id, {}); // tar med 3-ukers planen
    return { ...ny, synk: s };
  } catch (e) { return feil(e); }
});
// Koble et ViddePlanner-prosjekt til et portalprosjekt og synk
ipcMain.handle("mtn.push", async (_e, localId, pid) => {
  try { local.kobleTil(localId, pid); return await mtnsynk.synk(syncLocal, localId, {}); } catch (e) { return feil(e); }
});
// Synk: valg = { [konfliktnøkkel]: "min" | "portal" } når brukeren har svart på konflikter
ipcMain.handle("mtn.sync", async (_e, localId, valg) => {
  try { return await mtnsynk.synk(syncLocal, localId, valg || {}); } catch (e) { return feil(e); }
});
const syncLocal = { ra: (id) => local.ra(id), lagre: (p) => local.lagreRa(p), nyId: () => local.nyId() };

ipcMain.handle("update.check", async (_e, manual) => { try { const u = await updater.check(); if (u && (manual || local.profil().updateSkip !== u.version)) return u; } catch (e) { console.log("update-check", e.message); } return null; });
ipcMain.handle("update.install", () => updater.install((p) => mainWin && mainWin.webContents.send("update-progress", p)));
ipcMain.handle("update.skip", (_e, v) => { local.settProfil({ updateSkip: v }); return true; });

ipcMain.handle("np-api", async (_e, req) => {
  try { return await local.rut(req.method || "GET", req.path, req.body); }
  catch (e) { return { status: 500, body: JSON.stringify({ feil: String(e && e.message || e) }), contentType: "application/json" }; }
});
ipcMain.handle("np-nytt", (_e, navn) => local.nyttProsjekt(navn || "Nytt prosjekt"));
ipcMain.handle("np-importer", async () => {
  const r = await dialog.showOpenDialog({ title: "Importer fra MS Project / Primavera", filters: [{ name: "MS Project / Primavera", extensions: ["xml", "pmxml", "mpp", "mpx", "xer", "pp", "mpt"] }], properties: ["openFile"] });
  if (r.canceled || !r.filePaths[0]) return null; try { return local.importerMsFil(r.filePaths[0]); } catch (e) { return { feil: String(e.message || e) }; }
});
ipcMain.handle("np-aapne", async () => {
  const r = await dialog.showOpenDialog({ title: "Åpne plan", filters: [{ name: "ViddePlanner", extensions: ["nplan"] }], properties: ["openFile"] });
  if (r.canceled || !r.filePaths[0]) return null; try { return local.aapneFil(r.filePaths[0]); } catch (e) { return { feil: String(e.message || e) }; }
});
ipcMain.handle("np-liste", () => local.listProsjekter());
ipcMain.handle("np-lagre-som", async (_e, id) => {
  const p = local.listProsjekter().find((x) => x.id === id); if (!p || !p.fil) return null;
  const r = await dialog.showSaveDialog({ title: "Lagre en kopi som", defaultPath: p.fil, filters: [{ name: "ViddePlanner", extensions: ["nplan"] }] });
  if (r.canceled || !r.filePath) return null; try { fs.copyFileSync(p.fil, r.filePath); return { fil: r.filePath }; } catch (e) { return { feil: String(e.message || e) }; }
});
ipcMain.handle("np-profil", () => { const { mtnNokkel, mtnToken, ...pr } = local.profil(); return pr; }); // nøkkelen til MTN-reg blir i hovedprosessen
ipcMain.handle("np-sett-profil", (_e, p) => { const { mtnNokkel, mtnToken, ...inn } = p || {}; const { mtnNokkel: _n, mtnToken: _t, ...pr } = local.settProfil(inn); return pr; });

function lagVindu() {
  const w = new BrowserWindow({
    width: 1500, height: 940, backgroundColor: "#0f172a",
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, nodeIntegration: false },
    title: "ViddePlanner",
  });
  w.webContents.on("console-message", (_e, lvl, msg) => console.log(`[r${lvl}] ${msg}`));
  w.webContents.on("did-fail-load", (_e, c, d) => console.log("DID-FAIL-LOAD", c, d));
  w.webContents.on("did-finish-load", () => console.log("DID-FINISH-LOAD"));
  w.webContents.on("render-process-gone", (_e, d) => console.log("RENDER-GONE", JSON.stringify(d)));
  let search = "";
  if (process.env.NORDPLANNER_SEED) { try { const sid = local.seedDemo(); if (!process.env.NORDPLANNER_NOOPEN) search = `?open=${sid}`; } catch (e) { console.log("seed-feil", e.message); } }
  if (process.env.NORDPLANNER_FANE) search += (search ? "&" : "?") + "fane=" + process.env.NORDPLANNER_FANE;
  if (process.env.NORDPLANNER_NY) search += (search ? "&" : "?") + "ny=1";
  if (process.env.NORDPLANNER_MTN) search += (search ? "&" : "?") + "mtn=1";
  if (process.env.NORDPLANNER_PLANVIS) search += (search ? "&" : "?") + "planvis=" + process.env.NORDPLANNER_PLANVIS;
  if (process.env.NORDPLANNER_TEMA) search += (search ? "&" : "?") + "tema=" + process.env.NORDPLANNER_TEMA;
  if (process.env.NORDPLANNER_SPRAK) search += (search ? "&" : "?") + "sprak=" + process.env.NORDPLANNER_SPRAK;
  if (process.env.NORDPLANNER_DEV) w.loadURL(process.env.NORDPLANNER_DEV + search);
  else w.loadFile(path.join(__dirname, "..", "dist", "index.html"), { search });
  if (process.env.NORDPLANNER_SHOT) setTimeout(async () => {
    try { const img = await w.webContents.capturePage(); fs.writeFileSync(process.env.NORDPLANNER_SHOT, img.toPNG()); console.log("SHOT-OK"); } catch (e) { console.log("shot-feil", e.message); }
    app.quit();
  }, Number(process.env.NORDPLANNER_SHOT_MS || 4000));
  mainWin = w;
  const sjekk = () => updater.check().then((u) => { if (u && local.profil().updateSkip !== u.version) w.webContents.send("update", u); }).catch((e) => console.log("upd", e.message));
  if (process.env.NORDPLANNER_UPDATE_URL) setTimeout(sjekk, 800);
  else if (!process.env.NORDPLANNER_SHOT && !process.env.NORDPLANNER_NOUPDATE) { setTimeout(sjekk, 8000); setInterval(sjekk, 6 * 3600 * 1000); }
  return w;
}
app.whenReady().then(() => {
  try {
    const t = lesNokkel();
    if (t && mtnreg.erNordNokkel(t)) mtnreg.settToken(t);
    else if (t || local.profil().mtnToken) lagreNokkel(null); // gammel innlogging (portalvinduet): må logge inn på nytt
  } catch {}
  if (process.env.NORDPLANNER_TESTIMPORT) { try { console.log("IMPORTTEST", JSON.stringify(local.importerMsFil(process.env.NORDPLANNER_TESTIMPORT))); } catch (e) { console.log("IMPORTTEST-FEIL", e.message); } app.quit(); return; }
  settOppMeny({
    navn: "ViddePlanner", nettside: "https://github.com/Doser86/ViddePlanner", oppdater: updater,
    visOppdatering: (u) => mainWin && mainWin.webContents.send("update", u),
    fil: [{ id: "ny", tekst: "Nytt prosjekt …", tast: "CmdOrCtrl+N" }, { id: "aapne", tekst: "Åpne plan …", tast: "CmdOrCtrl+O" },
      { id: "importer", tekst: "Importer fra MS Project / Primavera …", tast: "CmdOrCtrl+I" }, { id: "mtnHent", tekst: "Hent fra MTN-reg …" }, "-",
      { id: "lagre", tekst: "Lagre", tast: "CmdOrCtrl+S" }, { id: "revisjon", tekst: "Lagre som revisjon …" }, { id: "lagreSom", tekst: "Lagre en kopi som …", tast: "Shift+CmdOrCtrl+S" }, "-",
      { id: "eksporter", tekst: "Eksporter til MS Project (XML) …", tast: "CmdOrCtrl+E" }, { id: "skrivUt", tekst: "Skriv ut …", tast: "CmdOrCtrl+P" }, "-",
      { id: "lukk", tekst: "Lukk prosjektet", tast: "CmdOrCtrl+W" }],
    vis: [{ id: "plan", tekst: "Planlegger", tast: "CmdOrCtrl+1" }, { id: "kortid", tekst: "3-ukers plan", tast: "CmdOrCtrl+2" }],
    ord: {
      "Nytt prosjekt …": { en: "New project …", sv: "Nytt projekt …", da: "Nyt projekt …", de: "Neues Projekt …", pl: "Nowy projekt …" },
      "Åpne plan …": { en: "Open plan …", sv: "Öppna plan …", da: "Åbn plan …", de: "Plan öffnen …", pl: "Otwórz plan …" },
      "Importer fra MS Project / Primavera …": { en: "Import from MS Project / Primavera …", sv: "Importera från MS Project / Primavera …", da: "Importér fra MS Project / Primavera …", de: "Aus MS Project / Primavera importieren …", pl: "Importuj z MS Project / Primavera …" },
      "Hent fra MTN-reg …": { en: "Get from MTN-reg …", sv: "Hämta från MTN-reg …", da: "Hent fra MTN-reg …", de: "Aus MTN-reg holen …", pl: "Pobierz z MTN-reg …" },
      Lagre: { en: "Save", sv: "Spara", da: "Gem", de: "Speichern", pl: "Zapisz" },
      "Lagre som revisjon …": { en: "Save as revision …", sv: "Spara som revision …", da: "Gem som revision …", de: "Als Revision speichern …", pl: "Zapisz jako rewizję …" },
      "Lagre en kopi som …": { en: "Save a copy as …", sv: "Spara en kopia som …", da: "Gem en kopi som …", de: "Kopie speichern unter …", pl: "Zapisz kopię jako …" },
      "Eksporter til MS Project (XML) …": { en: "Export to MS Project (XML) …", sv: "Exportera till MS Project (XML) …", da: "Eksportér til MS Project (XML) …", de: "Nach MS Project exportieren (XML) …", pl: "Eksportuj do MS Project (XML) …" },
      "Skriv ut …": { en: "Print …", sv: "Skriv ut …", da: "Udskriv …", de: "Drucken …", pl: "Drukuj …" },
      "Lukk prosjektet": { en: "Close project", sv: "Stäng projektet", da: "Luk projektet", de: "Projekt schließen", pl: "Zamknij projekt" },
      Planlegger: { en: "Planner", sv: "Planerare", da: "Planlægger", de: "Planer", pl: "Planer" },
      "3-ukers plan": { en: "3-week plan", sv: "3-veckorsplan", da: "3-ugers plan", de: "3-Wochen-Plan", pl: "Plan 3-tygodniowy" },
    },
  });
  lagVindu(); app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) lagVindu(); }); });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
