// Confere os ajustes de segurança do aparelho a partir dos dados que o plugin Android entrega.
// Sem tela: devolve uma lista de itens com estado (bom, atencao, ruim ou info) e o que fazer.
// Testado no Node (tests/aparelho.test.cjs).
(function (raiz, fabrica) {
  const modulo = fabrica();
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else (raiz.Seg = raiz.Seg || {}).aparelho = modulo;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Versão do Android pelo nível da API.
  const VERSOES = { 26: "8", 27: "8.1", 28: "9", 29: "10", 30: "11", 31: "12", 32: "12L", 33: "13", 34: "14", 35: "15", 36: "16", 37: "17" };

  function mesesDesde(dataISO, hoje) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dataISO || ""));
    if (!m) return null;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    const h = hoje || new Date();
    return (h.getUTCFullYear() - d.getUTCFullYear()) * 12 + (h.getUTCMonth() - d.getUTCMonth());
  }

  function dataBR(dataISO) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dataISO || ""));
    return m ? `${m[3]}/${m[2]}/${m[1]}` : "desconhecida";
  }

  // dados: { sdk, versao, correcao, fabricante, modelo, bloqueioDeTela, opcoesDev, depuracaoUsb,
  //          sinaisDeRoot: [..], chavesDeTeste, criptografia, appsQueInstalam }
  function analisar(dados, hoje) {
    const itens = [];
    const add = (id, estado, titulo, texto, ajuste) => itens.push({ id, estado, titulo, texto, ajuste: ajuste || null });

    if (dados.bloqueioDeTela === false) {
      add("bloqueio", "ruim", "Sem bloqueio de tela", "Qualquer pessoa que pegar o celular abre tudo. Use PIN, senha, padrão ou digital.", "bloqueio");
    } else if (dados.bloqueioDeTela === true) {
      add("bloqueio", "bom", "Bloqueio de tela ligado", "O celular pede PIN, senha, padrão ou biometria para abrir.");
    }

    const meses = mesesDesde(dados.correcao, hoje);
    if (meses === null) {
      add("correcao", "info", "Atualização de segurança", "Não deu para ler a data da última atualização de segurança.");
    } else if (meses > 12) {
      add("correcao", "ruim", "Atualização de segurança atrasada", `A última é de ${dataBR(dados.correcao)}, há mais de um ano. Procure atualizações do sistema.`, "atualizacao");
    } else if (meses > 3) {
      add("correcao", "atencao", "Atualização de segurança antiga", `A última é de ${dataBR(dados.correcao)}. Veja se há atualização do sistema.`, "atualizacao");
    } else {
      add("correcao", "bom", "Atualização de segurança em dia", `A última é de ${dataBR(dados.correcao)}.`);
    }

    if (dados.sdk) {
      const v = VERSOES[dados.sdk] || dados.versao || String(dados.sdk);
      if (dados.sdk < 31) add("versao", "atencao", `Android ${v}`, "Essa versão já não recebe correções na maioria dos aparelhos.");
      else add("versao", "info", `Android ${v}`, [dados.fabricante, dados.modelo].filter(Boolean).join(" ") || "");
    }

    if (dados.depuracaoUsb) {
      add("usb", "ruim", "Depuração USB ligada", "Um computador ligado por cabo pode instalar e mexer em apps. Desligue se não estiver usando.", "desenvolvedor");
    } else if (dados.opcoesDev) {
      add("dev", "atencao", "Opções do desenvolvedor ligadas", "Se não usa, desligue nas opções do desenvolvedor.", "desenvolvedor");
    } else if (dados.opcoesDev === false) {
      add("dev", "bom", "Opções do desenvolvedor desligadas", "");
    }

    if (Array.isArray(dados.appsQueInstalam) && dados.appsQueInstalam.length) {
      const n = dados.appsQueInstalam.length;
      add("fontes", "atencao", n === 1 ? "1 app pode instalar outros apps" : `${n} apps podem instalar outros apps`,
        "Eles podem instalar apps baixados fora da loja: " + dados.appsQueInstalam.join(", ") + ".", "fontes");
    }

    const root = (dados.sinaisDeRoot || []).length > 0 || dados.chavesDeTeste;
    if (root) {
      add("root", "ruim", "Sinais de root ou sistema modificado", "Com root, um app malicioso pode passar por cima das proteções do Android.");
    } else if (Array.isArray(dados.sinaisDeRoot)) {
      add("root", "bom", "Sem sinais de root", "Não achei os sinais mais comuns de sistema modificado.");
    }

    if (dados.criptografia === false) add("cripto", "ruim", "Armazenamento sem criptografia", "Os dados podem ser lidos se alguém tirar a memória do aparelho.", "seguranca");

    const ordem = { ruim: 0, atencao: 1, info: 2, bom: 3 };
    itens.sort((a, b) => ordem[a.estado] - ordem[b.estado]);
    const resumo = { ruim: 0, atencao: 0, bom: 0, info: 0 };
    for (const i of itens) resumo[i.estado]++;
    return { itens, resumo };
  }

  return { analisar, mesesDesde, dataBR, VERSOES };
});
