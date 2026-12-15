const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("viddeMeny", {
  status: (s) => ipcRenderer.send("meny.status", s),
  onKommando: (cb) => ipcRenderer.on("meny", (_e, id) => cb(id)),
});
contextBridge.exposeInMainWorld("nordplanner", {
  versjon: "0.1.0",
  api: (req) => ipcRenderer.invoke("np-api", req),
  nyttProsjekt: (navn) => ipcRenderer.invoke("np-nytt", navn),
  aapne: () => ipcRenderer.invoke("np-aapne"),
  lagreSom: (id) => ipcRenderer.invoke("np-lagre-som", id),
  importerFil: () => ipcRenderer.invoke("np-importer"),
  liste: () => ipcRenderer.invoke("np-liste"),
  profil: () => ipcRenderer.invoke("np-profil"),
  settProfil: (p) => ipcRenderer.invoke("np-sett-profil", p),
  update: {
    check: (manual) => ipcRenderer.invoke("update.check", manual),
    install: () => ipcRenderer.invoke("update.install"),
    skip: (v) => ipcRenderer.invoke("update.skip", v),
    onAvailable: (cb) => ipcRenderer.on("update", (_e, i) => cb(i)),
    onProgress: (cb) => ipcRenderer.on("update-progress", (_e, p) => cb(p)),
  },
  mtn: {
    status: () => ipcRenderer.invoke("mtn.status"),
    login: (epost, passord) => ipcRenderer.invoke("mtn.login", epost, passord),
    chooseCustomer: (kontaktId, valgToken) => ipcRenderer.invoke("mtn.chooseCustomer", kontaktId, valgToken),
    link: (localId) => ipcRenderer.invoke("mtn.link", localId),
    sync: (localId, valg) => ipcRenderer.invoke("mtn.sync", localId, valg),
    onLoggedOut: (cb) => ipcRenderer.on("mtn-utlogget", () => cb()),
    logout: () => ipcRenderer.invoke("mtn.logout"),
    projects: () => ipcRenderer.invoke("mtn.projects"),
    pull: (pid) => ipcRenderer.invoke("mtn.pull", pid),
    push: (localId, pid) => ipcRenderer.invoke("mtn.push", localId, pid),
  },
});
