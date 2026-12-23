// Teste de tela no Electron: abre web/index.html, usa o app como uma pessoa usaria e confere o resultado.
// Uso: npm run test:tela   (no Linux sem tela: xvfb-run -a npm run test:tela)
// Com CAPTURAS=pasta, salva capturas de tela 1080 x 2160 para a Play Store (modo exemplo).
const { app, BrowserWindow } = require("electron");
const path = require("node:path");
const fs = require("node:fs");

const PAGINA = path.join(__dirname, "..", "web", "index.html");
const CAPTURAS = process.env.CAPTURAS || "";
let falhas = 0, ok = 0;

function confere(cond, texto) {
  if (cond) { ok++; console.log("ok  " + texto); }
  else { falhas++; console.log("ERRO " + texto); }
}

app.commandLine.appendSwitch("lang", "pt-BR");
if (CAPTURAS) app.commandLine.appendSwitch("force-device-scale-factor", "3");
app.setPath("userData", fs.mkdtempSync(path.join(require("node:os").tmpdir(), "seguranca-teste-")));

app.whenReady().then(async () => {
  const janela = new BrowserWindow({
    width: 412, height: 860, show: false, backgroundColor: "#101114",
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  const erros = [];
  janela.webContents.on("console-message", (e) => { if (e.level === "error") erros.push(e.message); });
  await janela.loadFile(PAGINA);
  const js = (codigo) => janela.webContents.executeJavaScript(`(async () => { ${codigo} })()`);
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const texto = (id) => js(`return document.getElementById(${JSON.stringify(id)}).textContent`);
  const visivel = (id) => js(`const el = document.getElementById(${JSON.stringify(id)}); if (!el || el.closest('[hidden]')) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0`);
  const clica = (id) => js(`document.getElementById(${JSON.stringify(id)}).click()`);
  async function ateTerminar() {
    for (let i = 0; i < 100; i++) {
      const e = await js("return window.SegApp.estado()");
      if (!e.verificando && !e.varrendo) return;
      await espera(50);
    }
  }
  async function captura(nome) {
    if (!CAPTURAS) return;
    fs.mkdirSync(CAPTURAS, { recursive: true });
    await espera(900);
    janela.webContents.invalidate();
    await espera(300);
    const img = await janela.webContents.capturePage();
    fs.writeFileSync(path.join(CAPTURAS, nome + ".png"), img.toPNG());
  }
  if (CAPTURAS) {
    janela.setContentSize(360, 720);
    await janela.webContents.insertCSS("* { scrollbar-width: none !important; } ::-webkit-scrollbar { display: none; } .zt-aviso { display: none !important; } .faixa-exemplo { display: none !important; } .zt-folha { animation: none !important; }");
  }

  try {
    // 1) No computador, sem o Android: painel e apps explicam e oferecem o exemplo.
    confere(await visivel("painel-indisponivel"), "sem Android, o painel explica que o monitoramento é no celular");
    confere(!(await visivel("painel-conteudo")), "sem Android, o painel não mostra números inventados");
    confere((await texto("nota-titulo")) !== null, "a página carregou");

    // 2) Modo exemplo: verificação completa.
    await clica("ver-exemplo-painel");
    await espera(100);
    await ateTerminar();
    if (!CAPTURAS) confere(await visivel("faixa-exemplo"), "a faixa de dados de exemplo aparece");
    confere(await visivel("painel-conteudo"), "o painel aparece no modo exemplo");
    const nota = Number(await texto("nota-numero"));
    confere(nota >= 0 && nota <= 30, `com malware, a nota fica baixa (${nota})`);
    confere((await texto("nota-titulo")) === "Precisa de atenção", "o título da nota pede atenção");
    confere((await texto("ind-malware")) === "1", "1 malware encontrado no indicador");
    const pend = await js(`return [...document.querySelectorAll('#pendencias .pendencia')].map(li => li.textContent)`);
    confere(pend.length >= 3 && /Malware: Super Lanterna LED/.test(pend[0]), "a primeira pendência é o malware da lanterna");
    confere(pend.some((p) => /Depuração USB ligada/.test(p)), "a depuração USB aparece como pendência");
    confere(await js(`return !!document.querySelector('#pendencias [data-pend="0"]') && document.querySelector('#pendencias [data-pend="0"]').textContent === 'Desinstalar'`), "o malware tem o botão Desinstalar no painel");
    const hist = await js(`return document.querySelectorAll('#historico-verificacoes li').length`);
    confere(hist === 1, "a verificação entrou no histórico");
    const monitor = await js(`return document.getElementById('monitoramento').textContent`);
    confere(/Lista de malware/.test(monitor) && /4 códigos da lista de exemplo/.test(monitor), "o monitoramento mostra a lista usada");
    confere(await visivel("protecao-cartao"), "o cartão da proteção de links aparece");
    await captura("captura-1-painel");

    // Verificar de novo registra outra entrada.
    await clica("verificar-agora");
    await espera(50);
    await ateTerminar();
    confere(await js(`return document.querySelectorAll('#historico-verificacoes li').length`) === 2, "Verificar agora soma outra entrada ao histórico");

    // Proteção de links: o aviso aparece antes de ligar.
    await clica("protecao-interruptor");
    confere(await visivel("folha-protecao"), "antes de ligar a proteção, o app explica o uso da VPN");
    const aviso = await texto("folha-protecao");
    confere(/Nada do que você acessa é enviado/.test(aviso) && /não substitui um antivírus completo/.test(aviso), "o aviso diz que nada sai do aparelho e não promete demais");
    await clica("protecao-ligar");
    await espera(800);
    confere(await js(`return document.getElementById('protecao-interruptor').getAttribute('aria-checked')`) === "true", "a proteção fica ligada");
    confere(/sites perigosos bloqueados/.test(await texto("protecao-texto")), "o painel mostra a contagem de bloqueios");
    confere(await js(`return document.querySelectorAll('#protecao-recentes li').length`) === 2, "os últimos sites bloqueados aparecem");

    // 3) Apps: alerta de malware no topo, lista ordenada e detalhes.
    await js(`document.getElementById('aba-apps').click()`);
    await espera(100);
    confere(await visivel("alerta-malware"), "a aba Apps mostra o alerta de malware");
    confere(/Malware encontrado em 1 app/.test(await texto("alerta-titulo")), "o alerta conta 1 app");
    const nomes = await js(`return [...document.querySelectorAll('#lista-apps .item-app strong')].map(e => e.textContent)`);
    confere(nomes[0] === "Super Lanterna LED", "a lanterna aparece primeiro na lista");
    confere(!nomes.includes("Mensagens"), "apps do sistema ficam escondidos por padrão");
    confere(await js(`return document.querySelector('#lista-apps .item-app .nivel').textContent`) === "Atenção", "a lanterna fica em Atenção");
    await captura("captura-2-apps");
    await js(`document.getElementById('busca').value = 'whats'; document.getElementById('busca').dispatchEvent(new Event('input'))`);
    confere(await js(`return document.querySelectorAll('#lista-apps .item-app').length`) === 1, "a busca filtra a lista");
    await js(`document.getElementById('busca').value = ''; document.getElementById('busca').dispatchEvent(new Event('input'))`);
    await js(`document.getElementById('mostrar-sistema').click()`);
    await espera(100);
    await ateTerminar();
    confere(await js(`return [...document.querySelectorAll('#lista-apps .item-app strong')].some(e => e.textContent === 'Mensagens')`), "com a opção marcada, os apps do sistema aparecem");

    await js(`document.querySelector('[data-pacote="com.superlanterna.led.free"]').click()`);
    await espera(100);
    confere(await visivel("folha-app"), "tocar no app abre os detalhes");
    confere(await visivel("app-malware"), "os detalhes avisam que o app está na lista de malware");
    confere(await visivel("app-desinstalar"), "os detalhes têm o botão Desinstalar");
    const motivos = await js(`return [...document.querySelectorAll('#app-motivos li')].map(l => l.textContent)`);
    confere(/lista de malware/.test(motivos[0]), "o primeiro motivo é a lista de malware");
    confere(motivos.some((m) => /acessibilidade/.test(m)), "a acessibilidade aparece nos motivos");
    confere(motivos.some((m) => /Parece uma lanterna, mas tem acesso a/.test(m)), "permissões que não combinam com a lanterna aparecem");
    confere(await js(`return document.querySelectorAll('#app-permissoes li.peso-3').length`) >= 2, "as permissões fortes ficam marcadas");
    confere(/Android\.Banker/.test(await texto("app-malware-texto")), "o nome da família do malware aparece");
    await captura("captura-3-detalhes");
    confere(await visivel("folha-app"), "os detalhes continuam abertos depois de um tempo");
    await js(`document.querySelector('#folha-app [data-fechar]').click()`);

    // 4) Aparelho.
    await js(`document.getElementById('aba-aparelho').click()`);
    await espera(200);
    const itens = await js(`return [...document.querySelectorAll('#lista-aparelho .item-aparelho')].map(l => l.className + '|' + l.textContent)`);
    confere(itens.length >= 4, "a aba Aparelho lista os ajustes");
    confere(/ruim/.test(itens[0]), "os itens ruins vêm primeiro");
    confere(itens.some((i) => /Depuração USB ligada/.test(i)), "a depuração USB aparece");
    confere(itens.some((i) => /Atualização de segurança atrasada/.test(i)), "a atualização de segurança atrasada aparece");

    // 5) Arquivo: código SHA-256 de um arquivo e verificar link.
    await js(`document.getElementById('aba-arquivo').click()`);
    await js(`const dt = new DataTransfer(); dt.items.add(new File(['ZinidTech'], 'teste.apk')); const e = document.getElementById('entrada-arquivo'); e.files = dt.files; e.dispatchEvent(new Event('change'))`);
    await espera(300);
    const esperado = require("node:crypto").createHash("sha256").update("ZinidTech").digest("hex");
    confere((await texto("arq-codigo")) === esperado, "o código SHA-256 do arquivo está certo");
    confere(/Não está na lista de malware/.test(await texto("arq-lista")), "o arquivo é comparado com a lista de malware");
    confere(/salve a sua chave/.test(await texto("arq-consulta")) || /funciona no app/.test(await texto("arq-consulta")), "sem chave, o app explica a consulta ao VirusTotal");
    confere(await js(`return document.querySelectorAll('#historico li').length`) === 1, "o arquivo entra na lista de verificados");
    await js(`document.getElementById('campo-link').value = 'https://exemplo.com/a'; document.getElementById('form-link').requestSubmit()`);
    confere(/lista de sites ainda não veio/.test(await texto("resultado-link")), "sem a lista de sites, o app diz que não deu para conferir");

    // 6) Opções: chave do VirusTotal.
    await clica("abrir-opcoes");
    await js(`document.getElementById('chave-vt').value = 'curta'; document.getElementById('form-chave').requestSubmit()`);
    confere(/64 letras/.test(await texto("chave-erro")), "chave inválida mostra erro");
    await js(`document.getElementById('chave-vt').value = '${"a1".repeat(32)}'; document.getElementById('form-chave').requestSubmit()`);
    confere(/terminando em a1a1/.test(await texto("chave-estado")), "a chave é salva e só o fim aparece");
    const salvo = await js(`return localStorage.getItem('zt-seguranca')`);
    confere(salvo.includes("a1a1"), "a chave fica no armazenamento do app");
    await js(`document.querySelector('#folha-opcoes [data-fechar]').click()`);

    // 7) Sair do exemplo volta ao aviso.
    await clica("sair-exemplo");
    await espera(200);
    confere(await visivel("painel-indisponivel"), "sair do exemplo volta ao aviso do computador");

    confere(erros.length === 0, "sem erros no console" + (erros.length ? ": " + erros.join(" | ") : ""));
  } catch (e) {
    falhas++;
    console.log("ERRO inesperado: " + (e && e.stack || e));
  }
  console.log(`\n${ok} ok, ${falhas} com erro`);
  app.exit(falhas ? 1 : 0);
});
