// Ponte mínima entre a página e o app de desktop: só a consulta de um código SHA-256 no VirusTotal.
// A página não ganha acesso ao Node nem à internet; o processo principal confere tudo antes de pedir.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("ztDesktop", {
  consultar: (url, headers) => ipcRenderer.invoke("seguranca:consultar", { url: String(url), chave: String((headers && headers["x-apikey"]) || "") }),
});
