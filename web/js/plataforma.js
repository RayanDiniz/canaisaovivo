// Ponte entre as telas e o que cada plataforma consegue fazer.
//  - Android: plugin nativo "Seguranca" (lista apps, lê ajustes, calcula o SHA-256 dos apps) e o
//    CapacitorHttp do próprio Capacitor para consultar o VirusTotal (passa por fora da CSP da página).
//  - Linux e Windows: o app de desktop expõe só a consulta ao VirusTotal (desktop/electron/preload.cjs).
//  - Site: nada disso; só calcula o código de arquivos.
// O modo exemplo usa dados inventados, para conhecer o app no computador e para os testes.
(function () {
  "use strict";

  const cap = window.Capacitor;
  const plugin = cap && cap.Plugins && cap.Plugins.Seguranca;
  const http = cap && cap.Plugins && cap.Plugins.CapacitorHttp;
  const desktop = window.ztDesktop;
  let exemplo = false;

  function android() {
    return !!plugin && !exemplo;
  }

  const recursos = () => ({
    apps: android() || exemplo,
    aparelho: android() || exemplo,
    consulta: !!(http && cap.isNativePlatform && cap.isNativePlatform()) || !!(desktop && desktop.consultar),
    exemplo,
    nativo: !!plugin,
  });

  async function listarApps(comSistema) {
    if (exemplo) return DEMO.apps.filter((a) => comSistema || !a.sistema);
    const r = await plugin.listarApps({ sistema: !!comSistema });
    return r.apps || [];
  }

  async function hashApp(pacote) {
    if (exemplo) {
      const a = DEMO.apps.find((x) => x.pacote === pacote);
      return { codigo: a.codigo, tamanho: a.tamanho };
    }
    return plugin.hashApp({ pacote });
  }

  async function aparelho() {
    if (exemplo) return DEMO.aparelho;
    return plugin.aparelho();
  }

  async function abrirApp(pacote) {
    if (exemplo) return window.ZT.aviso("No celular, isto abre a página do app nos ajustes.");
    return plugin.abrirApp({ pacote });
  }

  // Abre a desinstalação do Android para o app; o próprio sistema pede a confirmação da pessoa.
  async function desinstalar(pacote) {
    if (exemplo) return window.ZT.aviso("No celular, isto abre a desinstalação do Android para o app.");
    return plugin.desinstalar({ pacote });
  }

  // Proteção de links (VPN local no Android). No modo exemplo, só finge.
  let protecaoExemplo = false;
  async function estadoProtecao() {
    if (exemplo) return { ligada: protecaoExemplo, bloqueados: protecaoExemplo ? 3 : 0,
      recentes: protecaoExemplo ? [{ site: "baixar-whatsapp-gold.example", em: Date.now() - 3600000 }, { site: "premio-pix.example", em: Date.now() - 86400000 }] : [] };
    return plugin.estadoProtecao();
  }
  async function ligarProtecao() {
    if (exemplo) { protecaoExemplo = true; return { ligada: true }; }
    return plugin.ligarProtecao();
  }
  async function desligarProtecao() {
    if (exemplo) { protecaoExemplo = false; return { ligada: false }; }
    return plugin.desligarProtecao();
  }

  async function abrirAjuste(qual) {
    if (exemplo) return window.ZT.aviso("No celular, isto abre o ajuste certo do Android.");
    return plugin.abrirAjuste({ qual });
  }

  // Pedido GET só para as bases de fontes.js. Devolve { status, dados }.
  async function pedir({ url, headers }) {
    if (http && cap.isNativePlatform && cap.isNativePlatform()) {
      const r = await http.request({ url, method: "GET", headers, responseType: "json", connectTimeout: 15000, readTimeout: 15000 });
      return { status: r.status, dados: r.data };
    }
    if (desktop && desktop.consultar) return desktop.consultar(url, headers);
    throw new Error("sem consulta nesta plataforma");
  }

  // ---------- Dados de exemplo ----------
  const P = "android.permission.";
  const perm = (lista, concedidas) => lista.map((n) => ({ nome: P + n, concedida: concedidas !== false }));
  const DEMO = {
    // Lista inventada: o código do APK da "Super Lanterna LED" de exemplo está nela.
    lista: { fonte: "lista de exemplo", atualizadaEm: "2026-12-22", total: 4, hashes: "00000000000000000000000000000000000000000000000000000000000000014f1c0a2b9d7e3f6a8b5c2d1e0f9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f107c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7cffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff", familias: ["Android.Banker"], indiceFamilias: "zz00zzzz" },
    aparelho: {
      sdk: 33, versao: "13", correcao: "2025-06-01", fabricante: "Xiaomi", modelo: "Redmi Note 12",
      bloqueioDeTela: true, opcoesDev: true, depuracaoUsb: true, sinaisDeRoot: [], chavesDeTeste: false,
      criptografia: true, appsQueInstalam: ["Super Lanterna LED", "Arquivos"],
    },
    apps: [
      { pacote: "com.superlanterna.led.free", nome: "Super Lanterna LED", versao: "3.2.1", alvoSdk: 26, instalador: "com.google.android.packageinstaller",
        permissoes: perm(["CAMERA", "READ_SMS", "RECEIVE_SMS", "READ_CONTACTS", "ACCESS_FINE_LOCATION", "INTERNET", "REQUEST_INSTALL_PACKAGES", "SYSTEM_ALERT_WINDOW"]),
        acessibilidade: true, instaladoEm: Date.now() - 3 * 86400000, codigo: "4f1c0a2b9d7e3f6a8b5c2d1e0f9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f10", tamanho: 4823117 },
      { pacote: "br.com.jogo.fazendinha", nome: "Fazendinha Feliz", versao: "1.8.0", alvoSdk: 33, categoria: "game", instalador: "com.android.vending",
        permissoes: perm(["INTERNET", "READ_CONTACTS", "ACCESS_FINE_LOCATION", "RECORD_AUDIO"]),
        instaladoEm: Date.now() - 40 * 86400000, codigo: "9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b9c8d7e6f5a4b3c2d1e0f9a8b", tamanho: 98332011 },
      { pacote: "com.whatsapp", nome: "WhatsApp", versao: "2.25.1", alvoSdk: 35, instalador: "com.android.vending",
        permissoes: perm(["CAMERA", "RECORD_AUDIO", "READ_CONTACTS", "WRITE_CONTACTS", "ACCESS_FINE_LOCATION", "READ_PHONE_STATE", "INTERNET", "READ_MEDIA_IMAGES"]),
        instaladoEm: Date.now() - 400 * 86400000, codigo: "1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c", tamanho: 61203344 },
      { pacote: "com.nu.production", nome: "Nubank", versao: "2025.12.1", alvoSdk: 35, instalador: "com.android.vending",
        permissoes: perm(["CAMERA", "USE_BIOMETRIC", "INTERNET", "ACCESS_COARSE_LOCATION"]),
        instaladoEm: Date.now() - 200 * 86400000, codigo: "2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d", tamanho: 72011203 },
      { pacote: "com.rayandiniz.calculadora", nome: "Calculadora", versao: "1.0.0", alvoSdk: 37, instalador: "com.android.vending",
        permissoes: perm(["INTERNET"]), instaladoEm: Date.now() - 2 * 86400000, codigo: "3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e", tamanho: 3120044 },
      { pacote: "com.google.android.apps.messaging", nome: "Mensagens", versao: "2025.11", alvoSdk: 35, sistema: true, smsPadrao: true,
        permissoes: perm(["READ_SMS", "RECEIVE_SMS", "SEND_SMS", "READ_CONTACTS", "CAMERA", "RECORD_AUDIO"]),
        notificacoes: false, instaladoEm: Date.now() - 900 * 86400000, codigo: "4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f", tamanho: 40220190 },
      { pacote: "com.mi.android.globalFileexplorer", nome: "Arquivos", versao: "5.1", alvoSdk: 33, sistema: true,
        permissoes: perm(["MANAGE_EXTERNAL_STORAGE", "REQUEST_INSTALL_PACKAGES", "INTERNET"]),
        instaladoEm: Date.now() - 900 * 86400000, codigo: "5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a", tamanho: 15200100 },
    ],
  };

  window.SegPlataforma = {
    recursos,
    listarApps,
    hashApp,
    aparelho,
    abrirApp,
    abrirAjuste,
    desinstalar,
    estadoProtecao,
    ligarProtecao,
    desligarProtecao,
    pedir,
    ligarExemplo(ligado) { exemplo = !!ligado; },
    DEMO,
  };
})();
