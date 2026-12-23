// App de desktop da Segurança (o mesmo para Linux e Windows).
// Abre a versão web (pasta web/) numa janela, com o Electron travado: sem Node na página,
// sem abrir outros sites e sem nenhuma permissão (câmera, microfone, localização, notificações ficam negados).
// No computador o app verifica arquivos: a escolha do arquivo usa a janela do sistema, sem permissão.
// A única coisa que sai para a internet é a consulta de um código SHA-256 no VirusTotal, feita aqui
// no processo principal, só para o endereço do VirusTotal e só com a chave que a pessoa salvou.
const { app, BrowserWindow, session, shell, ipcMain, net } = require("electron");
const path = require("node:path");

// Datas, horas e textos do sistema em português do Brasil.
app.commandLine.appendSwitch("lang", "pt-BR");

const PAGINA = path.join(__dirname, "..", "..", "web", "index.html");
const ICONE = path.join(__dirname, "..", "linux", "icon.png");

function criarJanela() {
  const janela = new BrowserWindow({
    width: 440,
    height: 780,
    minWidth: 360,
    minHeight: 520,
    title: "Segurança",
    backgroundColor: "#101114",
    icon: process.platform === "linux" ? ICONE : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
      preload: path.join(__dirname, "preload.cjs"),
    },
  });
  janela.removeMenu();
  // O título da janela fica "Segurança", mesmo que a página tenha outro.
  janela.on("page-title-updated", (evento) => evento.preventDefault());

  // O app não navega para lugar nenhum: link externo abre no navegador do sistema.
  janela.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) shell.openExternal(url);
    return { action: "deny" };
  });
  janela.webContents.on("will-navigate", (evento, url) => {
    if (url !== janela.webContents.getURL()) evento.preventDefault();
  });

  janela.loadFile(PAGINA);
}

// Consulta no VirusTotal: só GET em /api/v3/files/<sha256>, com uma chave de 64 caracteres.
const ENDERECO_VT = /^https:\/\/www\.virustotal\.com\/api\/v3\/files\/[a-f0-9]{64}$/;
ipcMain.handle("seguranca:consultar", async (_evento, { url, chave }) => {
  if (!ENDERECO_VT.test(url) || !/^[a-f0-9]{64}$/.test(chave)) return { status: 400, dados: null };
  try {
    const resposta = await net.fetch(url, { method: "GET", headers: { "x-apikey": chave, accept: "application/json" }, redirect: "error" });
    const texto = await resposta.text();
    let dados = null;
    try { dados = JSON.parse(texto); } catch (e) { dados = null; }
    return { status: resposta.status, dados };
  } catch (e) {
    return { status: 0, dados: null };
  }
});

app.whenReady().then(() => {
  // O app não pede nenhuma permissão: tudo é negado.
  session.defaultSession.setPermissionRequestHandler((conteudo, permissao, responder) => responder(false));
  session.defaultSession.setPermissionCheckHandler(() => false);

  criarJanela();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) criarJanela();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
