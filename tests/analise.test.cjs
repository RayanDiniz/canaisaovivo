// Testes das regras sem tela: permissões, nota dos apps, ajustes do aparelho, código SHA-256,
// consulta ao VirusTotal (com http falso) e lista de malware. Uso: npm test
const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const { execFileSync } = require("node:child_process");

const permissoes = require("../web/js/analise/permissoes.js");
const regras = require("../web/js/analise/regras-apps.js");
const aparelho = require("../web/js/analise/aparelho.js");
const hash = require("../web/js/analise/hash.js");
const fontes = require("../web/js/analise/fontes.js");
const listaMalware = require("../web/js/analise/lista-malware.js");

const P = "android.permission.";
const perm = (...nomes) => nomes.map((n) => ({ nome: P + n, concedida: true }));
const PLAY = "com.android.vending";
const APK = "com.google.android.packageinstaller";

test("permissões: catálogo e desconhecidas", () => {
  assert.equal(permissoes.info(P + "READ_SMS").peso, 3);
  assert.equal(permissoes.info(P + "READ_SMS").grupo, "sms");
  const outra = permissoes.info("com.exemplo.permission.COISA_NOVA");
  assert.equal(outra.peso, 0);
  assert.equal(outra.nome, "coisa nova");
});

test("lanterna que lê SMS e contatos fica em Atenção", () => {
  const r = regras.analisarApp({ pacote: "com.lanterna.top", nome: "Lanterna Top", instalador: PLAY, permissoes: perm("CAMERA", "READ_SMS", "READ_CONTACTS") });
  assert.equal(r.tipo, "lanterna");
  assert.equal(r.nivel, "alto");
  assert.ok(r.motivos.some((m) => /Parece uma lanterna, mas tem acesso a SMS e contatos\./.test(m.texto)), JSON.stringify(r.motivos));
  // A câmera combina com lanterna (flash), então não aparece como estranha.
  assert.ok(!r.motivos.some((m) => /câmera/.test(m.texto)));
});

test("lanterna só com câmera fica sem alerta", () => {
  const r = regras.analisarApp({ pacote: "com.flashlight.simple", nome: "Flashlight", instalador: PLAY, permissoes: perm("CAMERA") });
  assert.equal(r.nivel, "baixo");
});

test("acessibilidade + instalado por arquivo é Atenção", () => {
  const r = regras.analisarApp({ pacote: "com.atualizador.sistema", nome: "Atualizador", instalador: APK, acessibilidade: true, permissoes: perm("INTERNET") });
  assert.equal(r.nivel, "alto");
  assert.equal(r.origem.tipo, "arquivo");
  assert.ok(r.motivos[0].gravidade === "alta");
  assert.ok(r.motivos.some((m) => /arquivo APK/.test(m.texto)));
});

test("app de mensagens padrão pode ler SMS", () => {
  const r = regras.analisarApp({ pacote: "com.google.android.apps.messaging", nome: "Mensagens", instalador: PLAY, smsPadrao: true, permissoes: perm("READ_SMS", "SEND_SMS", "RECEIVE_SMS") });
  assert.ok(!r.motivos.some((m) => /SMS sem ser/.test(m.texto)));
});

test("permissão pedida mas desligada não soma pontos", () => {
  const r = regras.analisarApp({ pacote: "com.x.y", nome: "Coisa", instalador: PLAY, permissoes: [{ nome: P + "READ_SMS", concedida: false }] });
  assert.equal(r.pontos, 0);
  assert.equal(r.pedidas.length, 1);
});

test("apps do sistema pesam metade e o próprio app não recebe nota", () => {
  const base = { nome: "Coisa", instalador: APK, acessibilidade: true, permissoes: perm("READ_SMS") };
  const normal = regras.analisarApp(Object.assign({ pacote: "a.b.c" }, base));
  const sistema = regras.analisarApp(Object.assign({ pacote: "a.b.c", sistema: true }, base));
  assert.ok(sistema.pontos < normal.pontos);
  assert.equal(regras.analisarApp(Object.assign({ pacote: "com.rayandiniz.seguranca" }, base)).pontos, 0);
});

test("jogo pela categoria do Android, com acesso a contatos", () => {
  const r = regras.analisarApp({ pacote: "br.jogo.x", nome: "Fazenda", categoria: "game", instalador: PLAY, permissoes: perm("READ_CONTACTS", "INTERNET") });
  assert.equal(r.tipo, "jogo");
  assert.ok(r.motivos.some((m) => /um jogo, mas tem acesso a contatos/.test(m.texto)));
});

test("origem: lojas conhecidas, arquivo e outro app", () => {
  assert.equal(regras.origem({ instalador: PLAY }).playStore, true);
  assert.equal(regras.origem({ instalador: "com.sec.android.app.samsungapps" }).nome, "Galaxy Store");
  assert.equal(regras.origem({ instalador: null }).tipo, "arquivo");
  assert.equal(regras.origem({ instalador: "com.whatsapp" }).tipo, "outro");
  assert.equal(regras.origem({ sistema: true }).tipo, "sistema");
});

test("lista ordenada pela nota e resumo", () => {
  const { resultados, resumo } = regras.analisarLista([
    { pacote: "a.a", nome: "Calculadora", instalador: PLAY, permissoes: perm("INTERNET") },
    { pacote: "b.b", nome: "Calculadora Pro", instalador: APK, permissoes: perm("READ_SMS", "READ_CONTACTS", "ACCESS_FINE_LOCATION") },
  ]);
  assert.equal(resultados[0].app.pacote, "b.b");
  assert.equal(resumo.total, 2);
  assert.equal(resumo.alto, 1);
  assert.equal(resumo.foraDaLoja, 1);
});

test("aparelho: itens ruins primeiro e datas", () => {
  const hoje = new Date(Date.UTC(2026, 11, 23));
  const { itens, resumo } = aparelho.analisar({ sdk: 33, correcao: "2026-06-01", bloqueioDeTela: false, opcoesDev: true, depuracaoUsb: true, sinaisDeRoot: [] }, hoje);
  assert.equal(itens[0].estado, "ruim");
  assert.ok(itens.some((i) => i.id === "bloqueio" && i.estado === "ruim"));
  assert.ok(itens.some((i) => i.id === "usb" && i.estado === "ruim"));
  assert.ok(itens.some((i) => i.id === "correcao" && i.estado === "atencao" && /01\/06\/2026/.test(i.texto)));
  assert.ok(itens.some((i) => i.id === "root" && i.estado === "bom"));
  assert.ok(resumo.ruim >= 2);
  assert.equal(aparelho.mesesDesde("2025-01-10", hoje), 23);
  const velho = aparelho.analisar({ correcao: "2024-01-01" }, hoje);
  assert.equal(velho.itens[0].estado, "ruim");
});

test("SHA-256 confere com o Node", async () => {
  const texto = "ZinidTech";
  const esperado = require("node:crypto").createHash("sha256").update(texto).digest("hex");
  assert.equal(await hash.sha256(new TextEncoder().encode(texto)), esperado);
  assert.equal(await hash.sha256(""), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  assert.ok(hash.valido(esperado));
  assert.ok(!hash.valido("xyz"));
  assert.equal(hash.tamanho(2.5 * 1024 * 1024), "2,5 MB");
});

const CODIGO = "a".repeat(64);
const CHAVE = "b".repeat(64);

test("VirusTotal: malicioso, limpo, desconhecido e erros", async () => {
  const vt = fontes.virusTotal;
  let pedido;
  const http = (status, dados) => async (req) => { pedido = req; return { status, dados }; };
  const ruim = await vt.consultar(CODIGO, CHAVE, http(200, { data: { attributes: { last_analysis_stats: { malicious: 30, suspicious: 2, harmless: 0, undetected: 40 },
    meaningful_name: "app.apk", popular_threat_classification: { suggested_threat_label: "trojan.banker/anatsa" } } } }));
  assert.equal(ruim.estado, "malicioso");
  assert.equal(ruim.deteccoes, 32);
  assert.equal(ruim.total, 72);
  assert.equal(ruim.nomeAmeaca, "trojan.banker/anatsa");
  assert.equal(pedido.url, "https://www.virustotal.com/api/v3/files/" + CODIGO);
  assert.equal(pedido.headers["x-apikey"], CHAVE);
  assert.equal((await vt.consultar(CODIGO, CHAVE, http(200, JSON.stringify({ data: { attributes: { last_analysis_stats: { harmless: 5, undetected: 60 } } } })))).estado, "limpo");
  assert.equal((await vt.consultar(CODIGO, CHAVE, http(200, { data: { attributes: { last_analysis_stats: { malicious: 1, undetected: 60 } } } }))).estado, "suspeito");
  assert.equal((await vt.consultar(CODIGO, CHAVE, http(404, null))).estado, "desconhecido");
  assert.match((await vt.consultar(CODIGO, CHAVE, http(401, null))).erro, /recusou a chave/);
  assert.equal((await vt.consultar(CODIGO, CHAVE, http(429, null))).limite, true);
  assert.match((await vt.consultar(CODIGO, CHAVE, http(0, null))).erro, /Sem conexão/);
  assert.match((await vt.consultar(CODIGO, "curta", http(200, {}))).erro, /64 letras/);
  assert.match((await vt.consultar("nao-e-codigo", CHAVE, http(200, {}))).erro, /inválido/);
  assert.match((await vt.consultar(CODIGO, CHAVE, async () => { throw new Error("rede"); })).erro, /Sem conexão/);
});

test("cache de 7 dias e fila de 4 por minuto", () => {
  let cache = fontes.gravarCache({}, "virustotal", CODIGO, { estado: "limpo" }, 1000);
  assert.equal(fontes.lerCache(cache, "virustotal", CODIGO, 2000).estado, "limpo");
  assert.equal(fontes.lerCache(cache, "virustotal", CODIGO, 1000 + fontes.VALIDADE + 1), null);
  assert.equal(Object.keys(fontes.gravarCache(cache, "virustotal", "c".repeat(64), { estado: "erro" })).length, 1);
  const fila = fontes.criarFila(4);
  for (let i = 0; i < 4; i++) { assert.equal(fila.espera(i * 1000), 0); fila.marcar(i * 1000); }
  assert.ok(fila.espera(5000) > 50000);
  assert.equal(fila.espera(61000), 0);
});

test("lista de malware: busca binária, família e lista vazia", () => {
  const codigos = ["0".repeat(64), "5".repeat(64), "c".repeat(64), "f".repeat(64)];
  const lista = listaMalware.criar({ fonte: "teste", total: 4, hashes: codigos.join(""), familias: ["Anatsa", "Joker"], indiceFamilias: "zz0001zz" });
  assert.equal(lista.total, 4);
  for (const c of codigos) assert.ok(lista.contem(c), c);
  assert.ok(lista.contem("C".repeat(64)));
  assert.ok(!lista.contem("1".repeat(64)));
  assert.ok(!lista.contem("abc"));
  assert.equal(lista.nome("5".repeat(64)), "Anatsa");
  assert.equal(lista.nome("c".repeat(64)), "Joker");
  assert.equal(lista.nome("0".repeat(64)), "");
  const vazia = listaMalware.criar({});
  assert.equal(vazia.total, 0);
  assert.ok(!vazia.contem(codigos[0]));
  const juntas = listaMalware.juntar([lista, vazia]);
  assert.equal(juntas.total, 4);
  assert.equal(juntas.contem(codigos[1]).fonte, "teste");
});

test("script da lista: lê o CSV da MalwareBazaar e só guarda os APKs", () => {
  const raiz = path.join(__dirname, "..");
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "lista-"));
  // Cópia do repositório só com o necessário, para não trocar a lista de verdade.
  fs.mkdirSync(path.join(pasta, "scripts"));
  fs.mkdirSync(path.join(pasta, "web", "dados"), { recursive: true });
  fs.copyFileSync(path.join(raiz, "scripts", "atualizar-lista.py"), path.join(pasta, "scripts", "atualizar-lista.py"));
  const a = "d".repeat(64), b = "1".repeat(64), c = "9".repeat(64);
  const csv = [
    "################################################################",
    "# MalwareBazaar full malware samples dump (CSV)                  #",
    '# "first_seen_utc","sha256_hash","md5_hash","sha1_hash","reporter","file_name","file_type_guess","mime_type","signature","clamav","vtpercent","imphash","ssdeep","tlsh"',
    `"2026-12-01 10:00:00", "${a}", "x", "y", "r", "banco.apk", "apk", "application/vnd.android.package-archive", "Anatsa", "n/a", "50", "n/a", "n/a", "n/a"`,
    `"2026-12-01 10:00:00", "${b}", "x", "y", "r", "nota.exe", "exe", "application/x-dosexec", "AgentTesla", "n/a", "50", "n/a", "n/a", "n/a"`,
    `"2026-12-02 10:00:00", "${c}", "x", "y", "r", "jogo.apk", "apk", "application/vnd.android.package-archive", "n/a", "n/a", "50", "n/a", "n/a", "n/a"`,
    `"2026-12-03 10:00:00", "${a}", "x", "y", "r", "banco2.apk", "apk", "application/vnd.android.package-archive", "Anatsa", "n/a", "50", "n/a", "n/a", "n/a"`,
  ].join("\n");
  fs.writeFileSync(path.join(pasta, "full.csv"), csv);
  execFileSync("python3", ["-I", path.join(pasta, "scripts", "atualizar-lista.py"), path.join(pasta, "full.csv")], { stdio: "pipe" });
  const js = fs.readFileSync(path.join(pasta, "web", "dados", "lista-malware.js"), "utf8");
  const contexto = {};
  new (require("node:vm").Script)(js).runInNewContext({ self: contexto });
  const dados = contexto.SegDadosListaMalware;
  assert.equal(dados.total, 2);
  const lista = listaMalware.criar(dados);
  assert.ok(lista.contem(a));
  assert.ok(lista.contem(c));
  assert.ok(!lista.contem(b));
  assert.equal(lista.nome(a), "Anatsa");
  assert.equal(lista.nome(c), "");
});

test("a lista que vai no app é válida", () => {
  const js = fs.readFileSync(path.join(__dirname, "..", "web", "dados", "lista-malware.js"), "utf8");
  const contexto = {};
  new (require("node:vm").Script)(js).runInNewContext({ self: contexto });
  const dados = contexto.SegDadosListaMalware;
  assert.equal(typeof dados.hashes, "string");
  assert.equal(dados.hashes.length % 64, 0);
  assert.equal(dados.total, dados.hashes.length / 64);
  assert.match(dados.hashes, /^[a-f0-9]*$/);
  // Em ordem, para a busca binária funcionar.
  for (let i = 1; i < dados.total; i++) assert.ok(dados.hashes.substr((i - 1) * 64, 64) < dados.hashes.substr(i * 64, 64));
});

const painel = require("../web/js/analise/painel.js");
const listaLinks = require("../web/js/analise/lista-links.js");

test("painel: nota, pendências e histórico", () => {
  const apps = regras.analisarLista([
    { pacote: "a.a", nome: "Lanterna X", instalador: APK, acessibilidade: true, permissoes: perm("READ_SMS") },
    { pacote: "b.b", nome: "Notas", instalador: PLAY, permissoes: perm("INTERNET") },
  ]);
  const itens = aparelho.analisar({ bloqueioDeTela: false, correcao: "2026-12-01", opcoesDev: true }, new Date(Date.UTC(2026, 11, 23))).itens;
  const limpo = painel.calcular({ itensAparelho: [], resultados: apps.resultados.slice(1), achados: {} });
  assert.equal(limpo.nota, 100);
  assert.equal(limpo.nivel, "bom");
  const p = painel.calcular({ itensAparelho: itens, resultados: apps.resultados, achados: {} });
  assert.ok(p.nota < 80);
  assert.equal(p.numeros.altos, 1);
  assert.equal(p.pendencias[0].gravidade, 1);
  const comMalware = painel.calcular({ itensAparelho: [], resultados: apps.resultados, achados: { "a.a": { familia: "Joker" } } });
  assert.ok(comMalware.nota <= 30);
  assert.equal(comMalware.nivel, "ruim");
  assert.equal(comMalware.pendencias[0].tipo, "malware");
  let hist = painel.registrar([], p, {}, 1000);
  hist = painel.registrar(hist, limpo, {}, 2000);
  assert.equal(hist[0].nota, 100);
  assert.equal(painel.variacao(hist), 100 - p.nota);
  for (let i = 0; i < 40; i++) hist = painel.registrar(hist, limpo, {}, i);
  assert.equal(hist.length, 30);
});

test("lista de sites: nome do site e conferência", () => {
  assert.equal(listaLinks.nomeDoSite("https://WWW.Exemplo.com:8080/a?b=1"), "www.exemplo.com");
  assert.equal(listaLinks.nomeDoSite("exemplo.com/caminho"), "exemplo.com");
  assert.equal(listaLinks.nomeDoSite(""), "");
  const lista = listaLinks.criar({ fonte: "URLhaus", hosts: "perigo.example\nmal.test" });
  assert.equal(lista.total, 2);
  assert.ok(lista.verificar("http://perigo.example/baixar.apk").perigoso);
  assert.ok(lista.verificar("www.perigo.example").perigoso);
  assert.ok(!lista.verificar("https://sub.perigo.example").perigoso); // só o nome exato
  assert.ok(!lista.verificar("https://google.com").perigoso);
  assert.ok(lista.verificar("http://1.2.3.4/x").soNumeros);
});

test("script da lista de sites: tira IPs e nomes inválidos", () => {
  const raiz = path.join(__dirname, "..");
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "links-"));
  fs.mkdirSync(path.join(pasta, "scripts"));
  fs.mkdirSync(path.join(pasta, "web", "dados"), { recursive: true });
  fs.copyFileSync(path.join(raiz, "scripts", "atualizar-links.py"), path.join(pasta, "scripts", "atualizar-links.py"));
  fs.writeFileSync(path.join(pasta, "hostfile.txt"), "# URLhaus Host file\n127.0.0.1\tlocalhost\n127.0.0.1\tMal.Example\n127.0.0.1\t1.2.3.4\n127.0.0.1\tbad_host!\n127.0.0.1\tmal.example\n127.0.0.1\toutro.test.\n");
  execFileSync("python3", ["-I", path.join(pasta, "scripts", "atualizar-links.py"), path.join(pasta, "hostfile.txt")], { stdio: "pipe" });
  const contexto = {};
  new (require("node:vm").Script)(fs.readFileSync(path.join(pasta, "web", "dados", "lista-links.js"), "utf8")).runInNewContext({ self: contexto });
  assert.equal(contexto.SegDadosListaLinks.total, 2);
  assert.equal(contexto.SegDadosListaLinks.hosts, "mal.example\noutro.test");
});

test("script da lista de sites: CSV da URLhaus, só no ar e sem grandes sites de hospedagem", () => {
  const raiz = path.join(__dirname, "..");
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "links-csv-"));
  fs.mkdirSync(path.join(pasta, "scripts"));
  fs.mkdirSync(path.join(pasta, "web", "dados"), { recursive: true });
  fs.copyFileSync(path.join(raiz, "scripts", "atualizar-links.py"), path.join(pasta, "scripts", "atualizar-links.py"));
  const csv = [
    "################################################################",
    "# abuse.ch URLhaus Database Dump (CSV)                         #",
    "# id,dateadded,url,url_status,last_online,threat,tags,urlhaus_link,reporter",
    '"1","2026-12-22 10:00:00","http://perigo.example/a.apk","online","2026-12-22","malware_download","apk","https://urlhaus.abuse.ch/url/1/","r"',
    '"2","2026-12-22 10:00:00","http://antigo.example/b","offline","2026-11-01","malware_download","","https://urlhaus.abuse.ch/url/2/","r"',
    '"3","2026-12-22 10:00:00","https://raw.githubusercontent.com/x/y/z.apk","online","2026-12-22","malware_download","","https://urlhaus.abuse.ch/url/3/","r"',
    '"4","2026-12-22 10:00:00","https://drive.google.com/uc?id=1","online","2026-12-22","malware_download","","https://urlhaus.abuse.ch/url/4/","r"',
    '"5","2026-12-22 10:00:00","http://1.2.3.4:8080/x","online","2026-12-22","malware_download","","https://urlhaus.abuse.ch/url/5/","r"',
    '"6","2026-12-22 10:00:00","https://Sub.Mal.Test/p","online","2026-12-22","malware_download","","https://urlhaus.abuse.ch/url/6/","r"',
  ].join("\n");
  fs.writeFileSync(path.join(pasta, "online.csv"), csv);
  execFileSync("python3", ["-I", path.join(pasta, "scripts", "atualizar-links.py"), path.join(pasta, "online.csv")], { stdio: "pipe" });
  const contexto = {};
  new (require("node:vm").Script)(fs.readFileSync(path.join(pasta, "web", "dados", "lista-links.js"), "utf8")).runInNewContext({ self: contexto });
  assert.equal(contexto.SegDadosListaLinks.hosts, "perigo.example\nsub.mal.test");
});
