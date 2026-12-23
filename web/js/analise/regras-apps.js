// Regras que dão nota de risco a cada app instalado. Sem tela: recebe os dados que o plugin Android
// entrega (ou os dados de exemplo) e devolve nível, pontos e motivos em linguagem simples.
// Testado no Node (tests/regras-apps.test.cjs).
//
// A nota não diz que o app é vírus. Ela aponta o que merece uma olhada: permissões fortes ligadas,
// permissões que não combinam com o tipo do app e apps instalados por arquivo, fora de uma loja.
(function (raiz, fabrica) {
  const modulo = fabrica(typeof module === "object" && module.exports ? require("./permissoes.js") : raiz.Seg.permissoes);
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else (raiz.Seg = raiz.Seg || {}).regrasApps = modulo;
})(typeof self !== "undefined" ? self : this, function (permissoes) {
  "use strict";

  const P = "android.permission.";
  const PROPRIO = "com.rayandiniz.seguranca";

  // Lojas conhecidas. Qualquer outro instalador (ou nenhum) quer dizer que o app veio de um arquivo APK
  // ou de outro app.
  const LOJAS = {
    "com.android.vending": "Google Play",
    "com.sec.android.app.samsungapps": "Galaxy Store",
    "com.huawei.appmarket": "AppGallery",
    "com.xiaomi.market": "GetApps",
    "com.xiaomi.mipicks": "GetApps",
    "com.heytap.market": "App Market",
    "com.oppo.market": "App Market",
    "com.bbk.appstore": "V-Appstore",
    "com.amazon.venezia": "Amazon Appstore",
    "org.fdroid.fdroid": "F-Droid",
    "com.motorola.ccc.ota": "Motorola",
  };
  const INSTALADOR_ARQUIVO = ["com.google.android.packageinstaller", "com.android.packageinstaller", "com.samsung.android.packageinstaller", "com.miui.packageinstaller"];

  // Tipos simples de app, achados pelo nome, pelo pacote ou pela categoria do Android,
  // com os grupos de permissão que fazem sentido para cada um. O resto é "não combina".
  const TIPOS = [
    { id: "lanterna", nome: "lanterna", palavras: ["lanterna", "flashlight", "torch", "flash light"], esperado: ["camera"] },
    { id: "calculadora", nome: "calculadora", palavras: ["calculadora", "calculator", "calc"], esperado: [] },
    { id: "relogio", nome: "relógio ou alarme", palavras: ["relogio", "alarme", "alarm", "clock", "despertador", "cronometro", "timer"], esperado: [] },
    { id: "papel", nome: "papel de parede", palavras: ["wallpaper", "papel de parede", "papeis de parede", "fundo de tela"], esperado: ["arquivos"] },
    { id: "bateria", nome: "economia de bateria", palavras: ["bateria", "battery", "booster", "cleaner", "limpador", "limpeza", "acelerador"], esperado: ["apps", "arquivos"] },
    { id: "qr", nome: "leitor de QR", palavras: ["qr code", "qrcode", "leitor qr", "qr scanner", "barcode"], esperado: ["camera", "arquivos"] },
    { id: "jogo", nome: "jogo", palavras: [], categorias: ["game"], esperado: ["arquivos", "microfone", "proximidade"] },
    { id: "foto", nome: "editor de fotos", palavras: ["editor de foto", "photo editor", "filtro", "beauty", "selfie"], categorias: ["image"], esperado: ["camera", "arquivos"] },
  ];
  // Grupos que contam quando não combinam com o tipo do app.
  const GRUPOS_SENSIVEIS = ["sms", "chamadas", "contatos", "localizacao", "microfone", "camera", "agenda", "controle", "telefone", "instalar", "saude"];

  function semAcento(texto) {
    return String(texto || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  }

  function tipoDoApp(app) {
    const nome = " " + semAcento(app.nome) + " " + semAcento(app.pacote).replace(/[._]/g, " ") + " ";
    for (const tipo of TIPOS) {
      if (tipo.categorias && tipo.categorias.includes(app.categoria)) return tipo;
      if (tipo.palavras.some((p) => new RegExp("(^|[^a-z])" + p.replace(/ /g, "\\s*") + "([^a-z]|$)").test(nome))) return tipo;
    }
    return null;
  }

  function origem(app) {
    if (app.sistema) return { tipo: "sistema", nome: "Veio com o aparelho" };
    if (app.instalador && LOJAS[app.instalador]) return { tipo: "loja", nome: LOJAS[app.instalador], playStore: app.instalador === "com.android.vending" };
    if (!app.instalador || INSTALADOR_ARQUIVO.includes(app.instalador)) return { tipo: "arquivo", nome: "Instalado por arquivo APK" };
    return { tipo: "outro", nome: "Instalado por outro app (" + app.instalador + ")" };
  }

  // Permissões ligadas (concedidas) e só pedidas, mais as especiais que o plugin informa.
  function permissoesDoApp(app) {
    const ligadas = new Set();
    const pedidas = new Set();
    for (const p of app.permissoes || []) {
      const nome = typeof p === "string" ? p : p.nome;
      const concedida = typeof p === "string" ? true : !!p.concedida;
      (concedida ? ligadas : pedidas).add(nome);
    }
    const esp = permissoes.ESPECIAIS;
    if (app.acessibilidade) ligadas.add(esp.acessibilidade);
    if (app.administrador) ligadas.add(esp.administrador);
    if (app.notificacoes) ligadas.add(esp.notificacoes);
    if (app.sobreposicao) ligadas.add(P + "SYSTEM_ALERT_WINDOW");
    for (const p of ligadas) pedidas.delete(p);
    return { ligadas, pedidas };
  }

  function analisarApp(app) {
    const motivos = [];
    let pontos = 0;
    const add = (n, gravidade, texto) => { pontos += n; motivos.push({ gravidade, texto }); };
    const { ligadas, pedidas } = permissoesDoApp(app);
    const tem = (p) => ligadas.has(P + p);
    const org = origem(app);
    const tipo = tipoDoApp(app);

    // 1) Controle do aparelho: os pontos mais fortes.
    if (app.acessibilidade) add(6, "alta", "Está com o serviço de acessibilidade ligado: consegue ler a tela e tocar por você.");
    if (app.administrador) add(5, "alta", "É administrador do aparelho: pode travar a tela e dificultar a desinstalação.");
    if (app.notificacoes) add(4, "alta", "Lê todas as notificações, inclusive códigos que chegam por mensagem.");
    if (tem("SYSTEM_ALERT_WINDOW")) add(3, "media", "Pode desenhar por cima de outros apps.");
    if (tem("REQUEST_INSTALL_PACKAGES")) add(2, "media", "Pode instalar outros apps baixados fora da loja.");

    // 2) SMS e chamadas sem ser o app de mensagens ou de telefone.
    const sms = ["READ_SMS", "RECEIVE_SMS", "SEND_SMS"].filter(tem);
    if (sms.length && !app.smsPadrao) add(sms.includes("SEND_SMS") ? 4 : 3, "alta", "Mexe nos seus SMS sem ser o app de mensagens.");
    const chamadas = ["READ_CALL_LOG", "PROCESS_OUTGOING_CALLS"].filter(tem);
    if (chamadas.length && !app.discadorPadrao) add(2, "media", "Vê o seu histórico de chamadas.");

    // 3) Permissões que não combinam com o tipo do app (a lanterna que lê SMS).
    if (tipo) {
      const estranhas = new Set();
      for (const p of ligadas) {
        const i = permissoes.info(p);
        if (GRUPOS_SENSIVEIS.includes(i.grupo) && !tipo.esperado.includes(i.grupo)) estranhas.add(i.grupo);
      }
      if (estranhas.size) {
        const lista = juntarTexto([...estranhas].map((g) => permissoes.NOMES_GRUPO[g]));
        add(2 + Math.min(3, estranhas.size), "alta", `Parece ${artigo(tipo)} ${tipo.nome}, mas tem acesso a ${lista}.`);
      }
    }

    // 4) Dados pessoais ligados (pontos menores, somados). O que combina com o tipo do app não conta.
    const ignorar = ["sms", "chamadas", "controle", "instalar"].concat(tipo ? tipo.esperado : []);
    let pessoais = 0;
    for (const p of ligadas) {
      const i = permissoes.info(p);
      if (ignorar.includes(i.grupo)) continue; // já contados acima ou esperados
      if (i.peso >= 2) pessoais += i.peso === 3 ? 1.5 : 0.75;
    }
    if (pessoais >= 1) {
      const n = Math.min(3, Math.floor(pessoais));
      add(n, n >= 2 ? "media" : "baixa", "Tem acesso a dados pessoais: " + juntarTexto(gruposPessoais(ligadas, ignorar)) + ".");
    }

    // 5) De onde o app veio e como foi feito.
    if (org.tipo === "arquivo") add(pontos >= 3 ? 3 : 1, pontos >= 3 ? "alta" : "baixa", "Foi instalado por arquivo APK, fora de uma loja.");
    else if (org.tipo === "outro") add(1, "baixa", "Foi instalado por outro app, não por uma loja conhecida.");
    if (app.depuravel) add(2, "media", "É uma versão de teste (depurável), que não deveria estar na loja.");
    if (app.alvoSdk && app.alvoSdk < 28 && !app.sistema) add(1, "baixa", "Foi feito para um Android antigo e escapa de proteções novas.");

    // Pedidas mas não ligadas: só informam, sem pontos.
    const fortesPedidas = [...pedidas].map(permissoes.info).filter((i) => i.peso >= 3);

    // Apps do sistema e este próprio app pesam menos: vieram com o aparelho ou são confiáveis.
    if (app.sistema) pontos = Math.floor(pontos / 2);
    if (app.pacote === PROPRIO) { pontos = 0; motivos.length = 0; }

    const nivel = pontos >= 8 ? "alto" : pontos >= 4 ? "medio" : "baixo";
    const ordem = { alta: 0, media: 1, baixa: 2 };
    motivos.sort((a, b) => ordem[a.gravidade] - ordem[b.gravidade]);
    return {
      pacote: app.pacote,
      nivel,
      pontos,
      motivos,
      origem: org,
      tipo: tipo ? tipo.id : null,
      ligadas: [...ligadas].map(permissoes.info).sort((a, b) => b.peso - a.peso),
      pedidas: fortesPedidas,
    };
  }

  function artigo(tipo) {
    return ["lanterna", "calculadora", "economia de bateria"].includes(tipo.nome) ? "uma" : "um";
  }

  function juntarTexto(itens) {
    return itens.length <= 1 ? itens.join("") : itens.slice(0, -1).join(", ") + " e " + itens[itens.length - 1];
  }

  function gruposPessoais(ligadas, ignorar) {
    const grupos = [];
    for (const p of ligadas) {
      const i = permissoes.info(p);
      if (i.peso >= 2 && !ignorar.includes(i.grupo)) {
        const nome = permissoes.NOMES_GRUPO[i.grupo] || i.grupo;
        if (!grupos.includes(nome)) grupos.push(nome);
      }
    }
    return grupos;
  }

  function analisarLista(apps) {
    const resultados = apps.map((app) => ({ app, analise: analisarApp(app) }));
    resultados.sort((a, b) => b.analise.pontos - a.analise.pontos || String(a.app.nome).localeCompare(String(b.app.nome), "pt-BR"));
    const resumo = { total: resultados.length, alto: 0, medio: 0, baixo: 0, foraDaLoja: 0 };
    for (const r of resultados) {
      resumo[r.analise.nivel]++;
      if (r.analise.origem.tipo === "arquivo" || r.analise.origem.tipo === "outro") resumo.foraDaLoja++;
    }
    return { resultados, resumo };
  }

  return { analisarApp, analisarLista, tipoDoApp, origem, LOJAS };
});
