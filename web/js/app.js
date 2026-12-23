// Telas da Segurança. As regras ficam em js/analise/ (sem tela, testadas) e o acesso ao aparelho em plataforma.js.
(function () {
  "use strict";

  const { escapar, aviso, icone, carregar, salvar, dataCurta } = window.ZT;
  const { regrasApps, aparelho: regrasAparelho, hash, fontes, listaMalware, listaLinks, painel: regrasPainel } = window.Seg;
  const plat = window.SegPlataforma;
  const $ = (id) => document.getElementById(id);

  const CHAVE_DADOS = "zt-seguranca";
  const dados = Object.assign({ chaveVT: "", cache: {}, historico: [], codigosApps: {}, verificacoes: [] }, carregar(CHAVE_DADOS, {}));
  const guardar = () => salvar(CHAVE_DADOS, dados);
  const base = fontes.virusTotal;
  const fila = fontes.criarFila(base.porMinuto);

  let tela = "painel";
  let itensAparelho = [];
  let verificando = null;
  let apps = [];
  let analise = { resultados: [], resumo: {} };
  let aparelhoCarregado = false;
  const codigos = {}; // pacote -> { codigo, tamanho }
  let achados = {}; // pacote -> { codigo, familia }: apps cujo APK está na lista de malware
  let lista = null;
  let varrendo = false;

  // Lista de malware que vai junto com o app (web/dados/lista-malware.js). No modo exemplo, uma lista inventada.
  function carregarLista() {
    const fonte = plat.recursos().exemplo ? plat.DEMO.lista : window.SegDadosListaMalware;
    lista = listaMalware.criar(fonte || {});
  }

  const NIVEL = { alto: { texto: "Atenção", classe: "alto" }, medio: { texto: "Revise", classe: "medio" }, baixo: { texto: "Sem alerta", classe: "baixo" } };
  const DESENHOS = {
    escudo: '<path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6z"/>',
    alerta: '<path d="M12 4 2.5 20h19z"/><path d="M12 10v4M12 17.5v.01"/>',
    ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16.5 9.5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>',
    externo: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  };
  const desenho = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${DESENHOS[n]}</svg>`;

  // ---------- Ícones fixos ----------
  $("abrir-opcoes").innerHTML = icone("opcoes");
  $("icone-busca").innerHTML = icone("busca");
  document.querySelectorAll("[data-fechar-texto]").forEach((b) => b.addEventListener("click", () => fechar(b.closest(".zt-folha").id)));
  document.querySelectorAll("[data-fechar]").forEach((b) => {
    b.innerHTML = icone("voltar");
    b.addEventListener("click", () => fechar(b.closest(".zt-folha").id));
  });

  // ---------- Abas ----------
  document.querySelectorAll(".aba").forEach((aba) => aba.addEventListener("click", () => mostrarTela(aba.dataset.tela)));
  function mostrarTela(nome) {
    tela = nome;
    document.querySelectorAll(".aba").forEach((a) => a.setAttribute("aria-selected", String(a.dataset.tela === nome)));
    for (const t of ["painel", "apps", "aparelho", "arquivo"]) $("tela-" + t).hidden = t !== nome;
    if (nome === "aparelho" && !aparelhoCarregado) carregarAparelho();
    $("conteudo").scrollTop = 0;
  }

  // ---------- Folhas ----------
  function abrir(id) { $(id).hidden = false; }
  function fechar(id) { $(id).hidden = true; }
  function fecharAberto() {
    const aberta = ["folha-app", "folha-opcoes", "folha-protecao"].find((f) => !$(f).hidden);
    if (aberta) { fechar(aberta); return true; }
    return false;
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") fecharAberto(); });
  if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
    window.Capacitor.Plugins.App.addListener("backButton", () => { if (!fecharAberto()) window.Capacitor.Plugins.App.exitApp(); });
  }

  // ---------- Modo exemplo ----------
  function ligarExemplo(ligado) {
    plat.ligarExemplo(ligado);
    $("faixa-exemplo").hidden = !ligado;
    aparelhoCarregado = false;
    dados.verificacoesExemplo = [];
    mostrarTela("painel");
    iniciar();
  }
  $("ver-exemplo").addEventListener("click", () => ligarExemplo(true));
  $("ver-exemplo-painel").addEventListener("click", () => ligarExemplo(true));
  $("ver-exemplo-aparelho").addEventListener("click", () => { ligarExemplo(true); mostrarTela("aparelho"); });
  $("sair-exemplo").addEventListener("click", () => ligarExemplo(false));

  // ---------- Apps ----------
  async function carregarApps() {
    const r = plat.recursos();
    $("apps-indisponivel").hidden = r.apps;
    $("apps-conteudo").hidden = !r.apps;
    if (!r.apps) return;
    $("apps-carregando").hidden = false;
    try {
      apps = await plat.listarApps($("mostrar-sistema").checked);
    } catch (e) {
      apps = [];
      aviso("Não consegui ler a lista de apps.");
    }
    $("apps-carregando").hidden = true;
    analisar();
    await varrer();
  }

  function analisar() {
    analise = regrasApps.analisarLista(apps);
    // Um APK que está na lista de malware passa na frente de tudo.
    for (const r of analise.resultados) {
      const achado = achados[r.app.pacote];
      if (!achado) continue;
      r.analise.pontos += 100;
      r.analise.nivel = "alto";
      r.analise.motivos.unshift({ gravidade: "alta", texto: textoAchado(achado) });
    }
    analise.resultados.sort((a, b) => b.analise.pontos - a.analise.pontos);
    const resumo = { total: analise.resultados.length, alto: 0, medio: 0, baixo: 0, foraDaLoja: analise.resumo.foraDaLoja };
    for (const r of analise.resultados) resumo[r.analise.nivel]++;
    analise.resumo = resumo;
    renderApps();
  }

  function textoAchado(a) {
    return "O APK está na lista de malware da " + (lista.fonte || "lista pública") + (a.familia ? " (" + a.familia + ")" : "") + ".";
  }

  // Monitoramento: calcula o SHA-256 de cada app instalado (fora os do sistema) e compara com a lista.
  // Guarda o código de cada app com a data da última atualização, para só recalcular o que mudou.
  async function varrer() {
    if (varrendo || !lista || !lista.total) { renderMonitor(); return; }
    varrendo = true;
    const alvos = apps.filter((a) => !a.sistema);
    let feitos = 0;
    const novos = {};
    for (const app of alvos) {
      renderMonitor(`Comparando com a lista de malware: ${feitos + 1} de ${alvos.length}…`);
      const marca = app.pacote + "@" + (app.atualizadoEm || app.versao || "");
      let c = dados.codigosApps[marca];
      if (!c) {
        try {
          const r = await plat.hashApp(app.pacote);
          if (hash.valido(r.codigo)) c = { codigo: r.codigo, tamanho: r.tamanho };
        } catch (e) { /* app sem APK legível: segue */ }
      }
      if (c) {
        novos[marca] = c;
        codigos[app.pacote] = c;
        if (lista.contem(c.codigo)) achados[app.pacote] = { codigo: c.codigo, familia: lista.nome(c.codigo) };
        else delete achados[app.pacote];
      }
      feitos++;
    }
    dados.codigosApps = novos;
    dados.ultimaVarredura = Date.now();
    guardar();
    varrendo = false;
    analisar();
    renderMonitor();
  }

  function renderMonitor(texto) {
    const el = $("monitor-texto");
    if (texto) { el.textContent = texto; return; }
    if (!lista || !lista.total) {
      el.textContent = "A lista de malware ainda não foi baixada nesta versão. Por enquanto, a análise é pelas permissões.";
      return;
    }
    const quando = lista.atualizadaEm ? ` atualizada em ${regrasAparelho.dataBR(lista.atualizadaEm)}` : "";
    const n = lista.total.toLocaleString("pt-BR");
    el.textContent = `Apps comparados com ${n} códigos de malware da ${lista.fonte}${quando}.`;
  }

  function renderApps() {
    const { resumo, resultados } = analise;
    const lista_achados = resultados.filter((r) => achados[r.app.pacote]);
    $("alerta-malware").hidden = !lista_achados.length;
    if (lista_achados.length) {
      $("alerta-titulo").textContent = lista_achados.length === 1 ? "Malware encontrado em 1 app" : `Malware encontrado em ${lista_achados.length} apps`;
      $("alerta-texto").textContent = "O código destes apps está na lista pública de malware. Desinstale cada um. O Android pede a sua confirmação.";
      $("lista-achados").innerHTML = lista_achados.map(({ app }) => `<li>${iconeApp(app)}<span class="item-texto"><strong>${escapar(app.nome || app.pacote)}</strong><small>${escapar(achados[app.pacote].familia || app.pacote)}</small></span>
        <button class="zt-botao zt-botao--principal" type="button" data-desinstalar="${escapar(app.pacote)}">Desinstalar</button></li>`).join("");
    }
    $("n-alto").textContent = resumo.alto || 0;
    $("n-medio").textContent = resumo.medio || 0;
    $("n-baixo").textContent = resumo.baixo || 0;
    const partes = [`${resumo.total || 0} apps conferidos`];
    if (resumo.foraDaLoja) partes.push(resumo.foraDaLoja === 1 ? "1 instalado fora de uma loja" : `${resumo.foraDaLoja} instalados fora de uma loja`);
    $("resumo-texto").textContent = partes.join(", ") + ".";

    const termo = semAcento($("busca").value.trim());
    const lista = resultados.filter(({ app }) => !termo || semAcento(app.nome + " " + app.pacote).includes(termo));
    $("sem-apps").hidden = lista.length > 0 || !resultados.length;
    $("lista-apps").innerHTML = lista.map(({ app, analise: a }) => {
      const n = NIVEL[a.nivel];
      const motivo = a.motivos[0] ? a.motivos[0].texto : a.origem.nome;
      const vt = resultadoGuardado(app.pacote);
      return `<li><button class="zt-cartao item-app" type="button" data-pacote="${escapar(app.pacote)}">
        ${iconeApp(app)}
        <span class="item-texto"><strong>${escapar(app.nome || app.pacote)}</strong><small>${escapar(motivo)}</small></span>
        <span class="etiquetas">${vt ? etiquetaVT(vt) : ""}<span class="zt-etiqueta nivel ${n.classe}">${n.texto}</span></span>
      </button></li>`;
    }).join("");
    const fora = resultados.filter(({ analise: a }) => a.origem.tipo === "arquivo" || a.origem.tipo === "outro");
    $("conferir-fora").hidden = !(fora.length && plat.recursos().consulta);
  }

  function iconeApp(app) {
    if (app.icone && /^[A-Za-z0-9+/=]+$/.test(app.icone)) return `<img class="app-icone" alt="" src="data:image/png;base64,${app.icone}">`;
    const letra = escapar((app.nome || app.pacote || "?").trim().charAt(0).toUpperCase());
    return `<span class="app-icone letra" aria-hidden="true">${letra}</span>`;
  }

  function semAcento(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }

  $("busca").addEventListener("input", renderApps);
  $("mostrar-sistema").addEventListener("change", carregarApps);
  $("lista-achados").addEventListener("click", (e) => {
    const b = e.target.closest("[data-desinstalar]");
    if (b) desinstalar(b.dataset.desinstalar);
  });
  async function desinstalar(pacote) {
    try {
      await plat.desinstalar(pacote);
    } catch (e) {
      aviso("Não consegui abrir a desinstalação. Use Abrir nos ajustes.");
    }
  }
  // Ao voltar para o app (depois de desinstalar), confere a lista de novo.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && plat.recursos().apps && !plat.recursos().exemplo) verificar(false);
  });
  $("lista-apps").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pacote]");
    if (b) abrirApp(b.dataset.pacote);
  });

  // ---------- Detalhes do app ----------
  let appAberto = null;
  function abrirApp(pacote) {
    const item = analise.resultados.find((r) => r.app.pacote === pacote);
    if (!item) return;
    appAberto = pacote;
    const { app, analise: a } = item;
    const n = NIVEL[a.nivel];
    $("app-titulo").textContent = app.nome || app.pacote;
    $("app-icone").innerHTML = iconeApp(app);
    $("app-nivel").textContent = n.texto;
    $("app-nivel").className = "zt-etiqueta nivel " + n.classe;
    $("app-pacote").textContent = app.pacote;
    const achado = achados[app.pacote];
    $("app-malware").hidden = !achado;
    if (achado) $("app-malware-texto").textContent = textoAchado(achado) + " Desinstale o app. O Android pede a sua confirmação.";
    const fatos = [["Origem", a.origem.nome]];
    if (app.versao) fatos.push(["Versão", app.versao]);
    if (app.instaladoEm) fatos.push(["Instalado", dataCurta(app.instaladoEm)]);
    if (app.atualizadoEm && app.atualizadoEm !== app.instaladoEm) fatos.push(["Atualizado", dataCurta(app.atualizadoEm)]);
    $("app-fatos").innerHTML = fatos.map(([k, v]) => `<li><span>${escapar(k)}</span><strong>${escapar(v)}</strong></li>`).join("");
    $("app-motivos-bloco").hidden = !a.motivos.length;
    $("app-motivos").innerHTML = a.motivos.map((m) => `<li class="motivo ${m.gravidade}">${desenho(m.gravidade === "baixa" ? "info" : "alerta")}<span>${escapar(m.texto)}</span></li>`).join("");
    const linhaPerm = (i) => `<li class="peso-${i.peso}"><strong>${escapar(i.nome)}</strong>${i.texto ? `<small>${escapar(i.texto)}</small>` : ""}</li>`;
    const ligadas = a.ligadas.filter((i) => i.peso > 0 || i.grupo === "outras");
    $("app-permissoes").innerHTML = ligadas.length ? ligadas.map(linhaPerm).join("") : `<li><small>Nenhuma permissão sensível ligada.</small></li>`;
    $("app-pedidas-bloco").hidden = !a.pedidas.length;
    $("app-pedidas").innerHTML = a.pedidas.map(linhaPerm).join("");
    renderConsultaApp();
    $("app-corpo").scrollTop = 0;
    abrir("folha-app");
  }

  function renderConsultaApp() {
    const pacote = appAberto;
    const c = codigos[pacote];
    const caixa = $("app-consulta");
    if (!c) {
      caixa.innerHTML = `<button class="zt-botao" id="app-calcular" type="button">Calcular o SHA-256</button>`;
      return;
    }
    caixa.innerHTML = `<code class="codigo">${escapar(c.codigo)}</code><small class="zt-apoio">${escapar(hash.tamanho(c.tamanho))}</small>` + blocoConsulta(c.codigo);
  }

  $("app-consulta").addEventListener("click", async (e) => {
    if (e.target.id === "app-calcular") {
      e.target.disabled = true;
      e.target.textContent = "Calculando…";
      try {
        const r = await plat.hashApp(appAberto);
        if (!hash.valido(r.codigo)) throw new Error("código inválido");
        codigos[appAberto] = r;
      } catch (err) {
        aviso("Não consegui ler o APK desse app.");
      }
      renderConsultaApp();
      return;
    }
    tratarCliqueConsulta(e, () => { renderConsultaApp(); renderApps(); });
  });

  $("app-ajustes").addEventListener("click", () => plat.abrirApp(appAberto));
  $("app-desinstalar").addEventListener("click", () => desinstalar(appAberto));

  // ---------- Consulta ao VirusTotal (comum a apps e arquivos) ----------
  function resultadoGuardado(pacote) {
    const c = codigos[pacote];
    return c ? fontes.lerCache(dados.cache, base.id, c.codigo) : null;
  }

  function etiquetaVT(r) {
    const classe = r.estado === "malicioso" ? "alto" : r.estado === "suspeito" ? "medio" : "neutro";
    return `<span class="zt-etiqueta vt ${classe}">${escapar(fontes.TEXTOS[r.estado])}</span>`;
  }

  function blocoConsulta(codigo) {
    const r = plat.recursos();
    const guardado = fontes.lerCache(dados.cache, base.id, codigo);
    if (guardado) return resultadoHTML(guardado);
    if (!r.consulta) return `<p class="zt-apoio">A consulta ao VirusTotal funciona no app de celular e no de computador. Você pode copiar o código e procurar no site.</p>`;
    if (!dados.chaveVT) return `<p class="zt-apoio">Para consultar este código no VirusTotal, salve a sua chave nas opções.</p><button class="zt-botao zt-botao--texto" type="button" data-acao="opcoes">Abrir opções</button>`;
    return `<button class="zt-botao" type="button" data-acao="consultar" data-codigo="${codigo}">Consultar no VirusTotal</button>`;
  }

  function blocoLista(codigo) {
    if (!lista || !lista.total) return "";
    if (lista.contem(codigo)) {
      const f = lista.nome(codigo);
      return `<div class="resultado-vt alto"><strong>Está na lista de malware</strong><p>Este arquivo aparece na lista da ${escapar(lista.fonte)}${f ? ` como ${escapar(f)}` : ""}. Não instale e apague o arquivo.</p></div>`;
    }
    return `<p class="zt-apoio">Não está na lista de malware que vem com o app (${lista.total.toLocaleString("pt-BR")} códigos).</p>`;
  }

  function resultadoHTML(r) {
    if (r.estado === "erro") return `<p class="erro">${escapar(r.erro)}</p>`;
    let texto;
    if (r.estado === "desconhecido") texto = "O VirusTotal nunca viu este arquivo. Isso é comum em apps novos ou feitos por você, mas não prova que ele é seguro.";
    else if (r.estado === "limpo") texto = `Nenhum dos ${r.total} antivírus apontou problema.`;
    else texto = `${r.deteccoes} de ${r.total} antivírus apontaram problema${r.nomeAmeaca ? ` (${escapar(r.nomeAmeaca)})` : ""}.`;
    const classe = r.estado === "malicioso" ? "alto" : r.estado === "suspeito" ? "medio" : "neutro";
    return `<div class="resultado-vt ${classe}">
      <strong>${escapar(fontes.TEXTOS[r.estado])}</strong><p>${texto}</p>
      ${r.estado === "malicioso" ? "<p>Desinstale o app ou apague o arquivo.</p>" : ""}
      <button class="zt-botao zt-botao--texto" type="button" data-acao="link" data-link="${escapar(r.link || "")}">Ver no VirusTotal ${desenho("externo")}</button>
    </div>`;
  }

  async function consultar(codigo) {
    const espera = fila.espera();
    if (espera > 0) {
      return { estado: "erro", limite: true, erro: `Espere ${Math.ceil(espera / 1000)} segundos: a chave grátis faz ${base.porMinuto} consultas por minuto.` };
    }
    fila.marcar();
    const r = await base.consultar(codigo, dados.chaveVT, plat.pedir);
    if (r.estado !== "erro") {
      dados.cache = fontes.gravarCache(dados.cache, base.id, codigo, r);
      guardar();
    }
    return r;
  }

  async function tratarCliqueConsulta(e, depois) {
    const b = e.target.closest("[data-acao]");
    if (!b) return;
    if (b.dataset.acao === "opcoes") return abrirOpcoes();
    if (b.dataset.acao === "link") return abrirLink(b.dataset.link);
    if (b.dataset.acao === "consultar") {
      b.disabled = true;
      b.textContent = "Consultando…";
      const r = await consultar(b.dataset.codigo);
      if (r.estado === "erro") {
        b.disabled = false;
        b.textContent = "Consultar no VirusTotal";
        aviso(r.erro);
        return;
      }
      depois && depois(r);
    }
  }

  function abrirLink(link) {
    if (!/^https:\/\/www\.virustotal\.com\/gui\/file\/[a-f0-9]{64}$/.test(link)) return;
    if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Seguranca && !plat.recursos().exemplo) {
      window.Capacitor.Plugins.Seguranca.abrirLink({ url: link });
    } else {
      window.open(link, "_blank", "noopener");
    }
  }

  // Conferir em fila os apps de fora da loja (respeita 4 por minuto).
  let conferindo = false;
  $("conferir-fora").addEventListener("click", async () => {
    if (conferindo) return;
    if (!dados.chaveVT) { aviso("Salve a sua chave do VirusTotal nas opções."); abrirOpcoes(); return; }
    const alvos = analise.resultados.filter(({ analise: a }) => a.origem.tipo === "arquivo" || a.origem.tipo === "outro").map((r) => r.app.pacote);
    conferindo = true;
    const botao = $("conferir-fora");
    botao.disabled = true;
    let feitos = 0;
    for (const pacote of alvos) {
      botao.textContent = `Conferindo ${feitos + 1} de ${alvos.length}…`;
      try {
        if (!codigos[pacote]) codigos[pacote] = await plat.hashApp(pacote);
        const codigo = codigos[pacote].codigo;
        if (!fontes.lerCache(dados.cache, base.id, codigo)) {
          let espera;
          while ((espera = fila.espera()) > 0) {
            botao.textContent = `Esperando o limite da chave (${Math.ceil(espera / 1000)} s)…`;
            await new Promise((r) => setTimeout(r, Math.min(espera, 1000)));
          }
          const r = await consultar(codigo);
          if (r.estado === "erro") { aviso(r.erro); break; }
        }
      } catch (err) { /* segue para o próximo */ }
      feitos++;
      renderApps();
    }
    conferindo = false;
    botao.disabled = false;
    botao.textContent = "Conferir no VirusTotal os apps de fora da loja";
    renderApps();
  });

  // ---------- Aparelho ----------
  async function carregarAparelho() {
    const r = plat.recursos();
    $("aparelho-indisponivel").hidden = r.aparelho;
    $("lista-aparelho").hidden = !r.aparelho;
    if (!r.aparelho) return;
    let info;
    try {
      info = await plat.aparelho();
    } catch (e) {
      aviso("Não consegui ler os ajustes do aparelho.");
      return;
    }
    aparelhoCarregado = true;
    const { itens } = regrasAparelho.analisar(info);
    itensAparelho = itens;
    const ICONE = { bom: "ok", atencao: "alerta", ruim: "alerta", info: "info" };
    $("lista-aparelho").innerHTML = itens.map((i) => `<li class="zt-cartao item-aparelho ${i.estado}">
      <span class="estado">${desenho(ICONE[i.estado])}</span>
      <span class="item-texto"><strong>${escapar(i.titulo)}</strong>${i.texto ? `<small>${escapar(i.texto)}</small>` : ""}</span>
      ${i.ajuste ? `<button class="zt-botao zt-botao--texto" type="button" data-ajuste="${escapar(i.ajuste)}">Ajustar</button>` : ""}
    </li>`).join("");
  }
  $("lista-aparelho").addEventListener("click", (e) => {
    const b = e.target.closest("[data-ajuste]");
    if (b) plat.abrirAjuste(b.dataset.ajuste);
  });

  // ---------- Arquivo ----------
  let arquivoAtual = null;
  $("escolher-arquivo").addEventListener("click", () => $("entrada-arquivo").click());
  $("entrada-arquivo").addEventListener("change", async () => {
    const arq = $("entrada-arquivo").files[0];
    $("entrada-arquivo").value = "";
    if (!arq) return;
    if (arq.size > 1024 * 1024 * 1024) { aviso("Arquivo grande demais (mais de 1 GB)."); return; }
    $("escolher-arquivo").disabled = true;
    $("escolher-arquivo").textContent = "Calculando…";
    try {
      const codigo = await hash.sha256(await arq.arrayBuffer());
      arquivoAtual = { nome: arq.name.slice(0, 120), tamanho: arq.size, codigo, em: Date.now() };
      dados.historico = [arquivoAtual].concat(dados.historico.filter((h) => h.codigo !== codigo)).slice(0, 20);
      guardar();
      renderArquivo();
    } catch (e) {
      aviso("Não consegui ler esse arquivo.");
    }
    $("escolher-arquivo").disabled = false;
    $("escolher-arquivo").textContent = "Escolher arquivo";
  });

  function renderArquivo() {
    const a = arquivoAtual;
    $("resultado-arquivo").hidden = !a;
    if (a) {
      $("arq-nome").textContent = a.nome;
      $("arq-tamanho").textContent = hash.tamanho(a.tamanho);
      $("arq-codigo").textContent = a.codigo;
      $("arq-lista").innerHTML = blocoLista(a.codigo);
      $("arq-consulta").innerHTML = blocoConsulta(a.codigo);
    }
    $("historico-bloco").hidden = !dados.historico.length;
    $("historico").innerHTML = dados.historico.map((h) => {
      const r = fontes.lerCache(dados.cache, base.id, h.codigo);
      return `<li><button class="zt-cartao item-historico" type="button" data-codigo="${escapar(h.codigo)}">
        <span class="item-texto"><strong>${escapar(h.nome)}</strong><small>${escapar(hash.curto(h.codigo))} · ${escapar(dataCurta(h.em))}</small></span>
        ${r ? etiquetaVT(r) : ""}</button></li>`;
    }).join("");
  }
  $("arq-consulta").addEventListener("click", (e) => tratarCliqueConsulta(e, renderArquivo));
  $("historico").addEventListener("click", (e) => {
    const b = e.target.closest("[data-codigo]");
    if (!b) return;
    arquivoAtual = dados.historico.find((h) => h.codigo === b.dataset.codigo) || null;
    renderArquivo();
    $("conteudo").scrollTop = 0;
  });
  $("limpar-historico").addEventListener("click", () => {
    const antes = dados.historico;
    dados.historico = [];
    arquivoAtual = null;
    guardar();
    renderArquivo();
    aviso("Lista limpa.", "Desfazer", () => { dados.historico = antes; guardar(); renderArquivo(); });
  });
  $("copiar-codigo").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(arquivoAtual.codigo);
      aviso("Código copiado.");
    } catch (e) {
      aviso("Não consegui copiar.");
    }
  });

  // ---------- Painel de monitoramento ----------
  // Uma verificação completa: apps (com a comparação de códigos) e ajustes do aparelho.
  // Roda ao abrir o app, ao voltar para ele e no botão Verificar agora.
  function historicoAtual() {
    return plat.recursos().exemplo ? (dados.verificacoesExemplo || []) : dados.verificacoes;
  }

  async function verificar(manual) {
    const r = plat.recursos();
    $("painel-indisponivel").hidden = r.apps;
    $("painel-conteudo").hidden = !r.apps;
    if (!r.apps) return;
    if (verificando) return verificando;
    $("verificar-agora").disabled = true;
    $("verificar-agora").textContent = "Verificando…";
    verificando = (async () => {
      await carregarApps();
      await carregarAparelho();
      const p = regrasPainel.calcular({ itensAparelho, resultados: analise.resultados, achados });
      const hist = historicoAtual();
      // O histórico guarda as verificações pedidas e, sozinho, no máximo uma a cada 30 minutos.
      if (manual || !hist.length || Date.now() - hist[0].em > 30 * 60 * 1000) {
        const novo = regrasPainel.registrar(hist, p, { lista: lista.total });
        if (r.exemplo) dados.verificacoesExemplo = novo; else dados.verificacoes = novo;
        guardar();
      }
      renderPainel(p);
      await renderProtecao();
    })();
    try { await verificando; } finally {
      verificando = null;
      $("verificar-agora").disabled = false;
      $("verificar-agora").textContent = "Verificar agora";
    }
  }

  function renderPainel(p) {
    const hist = historicoAtual();
    $("nota-numero").textContent = p.nota;
    $("nota-titulo").textContent = p.titulo;
    $("nota-cartao").className = "zt-cartao nota-cartao " + p.nivel;
    const volta = 2 * Math.PI * 52;
    const progresso = $("nota-progresso");
    progresso.style.setProperty("stroke-dasharray", `${(volta * p.nota) / 100} ${volta}`);
    $("nota-anel").setAttribute("aria-label", `Nota de segurança: ${p.nota} de 100`);
    $("nota-quando").textContent = hist[0] ? "Verificado " + dataCurta(hist[0].em) : "";
    const v = regrasPainel.variacao(hist);
    $("nota-variacao").textContent = v ? (v > 0 ? `${v} pontos a mais que na verificação anterior` : `${-v} pontos a menos que na verificação anterior`) : "";
    $("ind-malware").textContent = p.numeros.malware;
    $("ind-malware").parentElement.classList.toggle("alerta", p.numeros.malware > 0);
    $("ind-risco").textContent = p.numeros.altos + p.numeros.medios;
    $("ind-aparelho").textContent = p.numeros.aparelhoRuim + p.numeros.aparelhoAtencao;

    $("sem-pendencias").hidden = p.pendencias.length > 0;
    $("pendencias").innerHTML = p.pendencias.slice(0, 8).map((x, i) => {
      const botao = x.tipo === "malware" ? `<button class="zt-botao zt-botao--principal" type="button" data-pend="${i}">Desinstalar</button>`
        : x.tipo === "app" ? `<button class="zt-botao" type="button" data-pend="${i}">Ver</button>`
        : x.tipo === "revisar" ? `<button class="zt-botao" type="button" data-pend="${i}">Ver</button>`
        : x.ajuste ? `<button class="zt-botao" type="button" data-pend="${i}">Ajustar</button>` : "";
      const classe = x.tipo === "malware" ? "grave" : x.gravidade <= 1 ? "alta" : "media";
      return `<li class="pendencia ${classe}">${desenho(x.gravidade >= 3 ? "info" : "alerta")}<span class="item-texto"><strong>${escapar(x.titulo)}</strong>${x.texto ? `<small>${escapar(x.texto)}</small>` : ""}</span>${botao}</li>`;
    }).join("");
    pendenciasAtuais = p.pendencias;

    const fora = analise.resumo.foraDaLoja || 0;
    const linhas = [
      ["ok", "Apps conferidos", `${p.numeros.apps} apps instalados${fora ? `, ${fora} de fora da loja` : ""}`],
      [lista && lista.total ? "ok" : "info", "Lista de malware", lista && lista.total
        ? `${lista.total.toLocaleString("pt-BR")} códigos da ${lista.fonte}${lista.atualizadaEm ? `, de ${regrasAparelho.dataBR(lista.atualizadaEm)}` : ""}`
        : "Ainda não baixada nesta versão do app"],
      ["ok", "Ajustes do aparelho", `${itensAparelho.length} itens conferidos`],
      [dados.chaveVT ? "ok" : "info", "Consulta ao VirusTotal", dados.chaveVT ? "Ligada, com a sua chave" : "Desligada (opcional, nas opções)"],
      ["info", "Quando confere", "Ao abrir o app, ao voltar para ele e no botão abaixo"],
    ];
    $("monitoramento").innerHTML = linhas.map(([ic, t, d]) => `<li class="${ic}">${desenho(ic)}<span class="item-texto"><strong>${escapar(t)}</strong><small>${escapar(d)}</small></span></li>`).join("");

    $("historico-verificacoes-bloco").hidden = !hist.length;
    $("historico-verificacoes").innerHTML = hist.slice(0, 10).map((h) => {
      const partes = [`${h.apps} apps`];
      if (h.malware) partes.push(h.malware === 1 ? "1 malware" : `${h.malware} malware`);
      if (h.altos) partes.push(h.altos === 1 ? "1 app de risco" : `${h.altos} apps de risco`);
      if (h.aparelho) partes.push(h.aparelho === 1 ? "1 ajuste" : `${h.aparelho} ajustes`);
      return `<li><span class="nota-mini ${escapar(h.nivel)}">${h.nota | 0}</span><span class="item-texto"><strong>${escapar(dataCurta(h.em))}</strong><small>${escapar(partes.join(", "))}</small></span></li>`;
    }).join("");
  }

  let pendenciasAtuais = [];
  $("pendencias").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pend]");
    if (!b) return;
    const x = pendenciasAtuais[+b.dataset.pend];
    if (!x) return;
    if (x.tipo === "malware") desinstalar(x.pacote);
    else if (x.tipo === "app") abrirApp(x.pacote);
    else if (x.tipo === "revisar") mostrarTela("apps");
    else if (x.ajuste) plat.abrirAjuste(x.ajuste);
  });
  document.querySelectorAll("[data-ir]").forEach((b) => b.addEventListener("click", () => mostrarTela(b.dataset.ir)));
  $("verificar-agora").addEventListener("click", () => verificar(true));

  // ---------- Proteção de links ----------
  const sites = listaLinks.criar(window.SegDadosListaLinks || {});
  let protecaoLigada = false;

  async function renderProtecao() {
    let e;
    try { e = await plat.estadoProtecao(); } catch (err) { $("protecao-cartao").hidden = true; return; }
    $("protecao-cartao").hidden = false;
    protecaoLigada = !!e.ligada;
    $("protecao-interruptor").setAttribute("aria-checked", String(protecaoLigada));
    const semLista = !sites.total && !plat.recursos().exemplo;
    if (semLista) {
      $("protecao-texto").textContent = "A lista de sites ainda não veio nesta versão do app. Assim que vier, a proteção bloqueia esses sites em qualquer app.";
    } else if (protecaoLigada) {
      const n = e.bloqueados || 0;
      $("protecao-texto").textContent = `Ligada. ${n === 1 ? "1 site perigoso bloqueado" : `${n} sites perigosos bloqueados`} até agora${sites.total ? `, de uma lista com ${sites.total.toLocaleString("pt-BR")} sites` : ""}.`;
    } else {
      $("protecao-texto").textContent = "Desligada. Ligue para bloquear sites conhecidos por espalhar vírus em qualquer app: navegador, e-mail, WhatsApp.";
    }
    const recentes = Array.isArray(e.recentes) ? e.recentes.slice(0, 5) : [];
    $("protecao-recentes").innerHTML = recentes.map((r) => `<li><span>${escapar(String(r.site || "").slice(0, 120))}</span><small>${escapar(dataCurta(r.em))}</small></li>`).join("");
  }

  $("protecao-interruptor").addEventListener("click", async () => {
    if (protecaoLigada) {
      try { await plat.desligarProtecao(); } catch (e) { aviso("Não consegui desligar."); }
      setTimeout(renderProtecao, 400);
      return;
    }
    abrir("folha-protecao");
  });
  $("protecao-ligar").addEventListener("click", async () => {
    fechar("folha-protecao");
    try {
      await plat.ligarProtecao();
      aviso("Proteção de links ligada.");
    } catch (e) {
      aviso("A proteção não foi ligada: o Android precisa da sua permissão de VPN.");
    }
    setTimeout(renderProtecao, 600);
  });

  // Verificar um link colado.
  $("form-link").addEventListener("submit", (e) => {
    e.preventDefault();
    const r = sites.verificar($("campo-link").value);
    const caixa = $("resultado-link");
    if (!r.valido) { caixa.innerHTML = `<p class="erro">Esse link não parece válido.</p>`; return; }
    if (r.perigoso) {
      caixa.innerHTML = `<div class="resultado-vt alto"><strong>Site perigoso</strong><p>${escapar(r.site)} está na lista da ${escapar(sites.fonte)} de sites que espalham vírus. Não abra esse link${protecaoLigada ? "; a proteção de links já bloqueia esse site" : ""}.</p></div>`;
    } else if (!sites.total) {
      caixa.innerHTML = `<p class="zt-apoio">A lista de sites ainda não veio nesta versão do app, então não deu para conferir ${escapar(r.site)}.</p>`;
    } else {
      caixa.innerHTML = `<p class="zt-apoio">${escapar(r.site)} não está na lista de ${sites.total.toLocaleString("pt-BR")} sites perigosos.${r.soNumeros ? " Links só com números (IP) merecem mais cuidado." : ""} Isso não garante que o site é seguro.</p>`;
    }
  });

  // ---------- Opções ----------
  function abrirOpcoes() {
    fechar("folha-app");
    $("chave-vt").value = "";
    $("chave-erro").textContent = "";
    renderChave();
    abrir("folha-opcoes");
  }
  function renderChave() {
    const tem = !!dados.chaveVT;
    $("chave-estado").textContent = tem ? "Chave salva, terminando em " + dados.chaveVT.slice(-4) + "." : "Nenhuma chave salva.";
    $("apagar-chave").hidden = !tem;
  }
  $("abrir-opcoes").addEventListener("click", abrirOpcoes);
  $("form-chave").addEventListener("submit", (e) => {
    e.preventDefault();
    const chave = $("chave-vt").value.trim().toLowerCase();
    if (!base.chaveValida(chave)) {
      $("chave-erro").textContent = "A chave do VirusTotal tem 64 letras (a até f) e números.";
      return;
    }
    dados.chaveVT = chave;
    guardar();
    $("chave-vt").value = "";
    $("chave-erro").textContent = "";
    renderChave();
    aviso("Chave salva.");
    renderArquivo();
  });
  $("apagar-chave").addEventListener("click", () => {
    const antes = dados.chaveVT;
    dados.chaveVT = "";
    guardar();
    renderChave();
    renderArquivo();
    aviso("Chave apagada.", "Desfazer", () => { dados.chaveVT = antes; guardar(); renderChave(); renderArquivo(); });
  });

  // ---------- Início ----------
  function iniciar() {
    achados = {};
    carregarLista();
    renderArquivo();
    const r = plat.recursos();
    $("painel-indisponivel").hidden = r.apps;
    $("painel-conteudo").hidden = !r.apps;
    $("apps-indisponivel").hidden = r.apps;
    $("apps-conteudo").hidden = !r.apps;
    if (r.apps) verificar(false);
    else carregarAparelho();
  }
  iniciar();

  // Para os testes de tela.
  window.SegApp = { mostrarTela, ligarExemplo, abrirApp, verificar, estado: () => ({ achados, varrendo, verificando: !!verificando, total: lista && lista.total }) };
})();
