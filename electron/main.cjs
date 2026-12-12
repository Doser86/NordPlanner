const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const local = require("./local.cjs");
const updater = require("./updater.cjs");
let mainWin = null;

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
  const r = await dialog.showOpenDialog({ title: "Åpne plan", filters: [{ name: "NordPlanner", extensions: ["nplan"] }], properties: ["openFile"] });
  if (r.canceled || !r.filePaths[0]) return null; try { return local.aapneFil(r.filePaths[0]); } catch (e) { return { feil: String(e.message || e) }; }
});
ipcMain.handle("np-liste", () => local.listProsjekter());
ipcMain.handle("np-profil", () => local.profil());
ipcMain.handle("np-sett-profil", (_e, p) => local.settProfil(p || {}));

function lagVindu() {
  const w = new BrowserWindow({
    width: 1500, height: 940, backgroundColor: "#0f172a",
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, nodeIntegration: false },
    title: "NordPlanner",
  });
  w.webContents.on("console-message", (_e, lvl, msg) => console.log(`[r${lvl}] ${msg}`));
  w.webContents.on("did-fail-load", (_e, c, d) => console.log("DID-FAIL-LOAD", c, d));
  w.webContents.on("did-finish-load", () => console.log("DID-FINISH-LOAD"));
  w.webContents.on("render-process-gone", (_e, d) => console.log("RENDER-GONE", JSON.stringify(d)));
  let search = "";
  if (process.env.NORDPLANNER_SEED) { try { const sid = local.seedDemo(); if (!process.env.NORDPLANNER_NOOPEN) search = `?open=${sid}`; } catch (e) { console.log("seed-feil", e.message); } }
  if (process.env.NORDPLANNER_FANE) search += (search ? "&" : "?") + "fane=" + process.env.NORDPLANNER_FANE;
  if (process.env.NORDPLANNER_NY) search += (search ? "&" : "?") + "ny=1";
  if (process.env.NORDPLANNER_PLANVIS) search += (search ? "&" : "?") + "planvis=" + process.env.NORDPLANNER_PLANVIS;
  if (process.env.NORDPLANNER_TEMA) search += (search ? "&" : "?") + "tema=" + process.env.NORDPLANNER_TEMA;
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
  if (process.env.NORDPLANNER_TESTIMPORT) { try { console.log("IMPORTTEST", JSON.stringify(local.importerMsFil(process.env.NORDPLANNER_TESTIMPORT))); } catch (e) { console.log("IMPORTTEST-FEIL", e.message); } app.quit(); return; }
  lagVindu(); app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) lagVindu(); }); });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
