const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("nordplanner", {
  versjon: "0.1.0",
  api: (req) => ipcRenderer.invoke("np-api", req),
  nyttProsjekt: (navn) => ipcRenderer.invoke("np-nytt", navn),
  aapne: () => ipcRenderer.invoke("np-aapne"),
  importerFil: () => ipcRenderer.invoke("np-importer"),
  liste: () => ipcRenderer.invoke("np-liste"),
  profil: () => ipcRenderer.invoke("np-profil"),
  settProfil: (p) => ipcRenderer.invoke("np-sett-profil", p),
});
