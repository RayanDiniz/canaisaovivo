// Lista de sites usados para espalhar malware (URLhaus, do abuse.ch), que vai junto com o app em
// web/dados/lista-links.js. Serve para verificar um link na tela; no Android, a mesma lista é usada pela
// proteção de links (ProtecaoVpnService.java), que bloqueia esses sites em qualquer app.
// Testado no Node (tests/analise.test.cjs).
(function (raiz, fabrica) {
  const modulo = fabrica();
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else (raiz.Seg = raiz.Seg || {}).listaLinks = modulo;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Tira o nome do site de um link: "https://Exemplo.com:8080/a?b" -> "exemplo.com".
  function nomeDoSite(texto) {
    let t = String(texto || "").trim();
    if (!t) return "";
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) t = "http://" + t;
    try {
      return new URL(t).hostname.toLowerCase().replace(/\.$/, "").replace(/^\[|\]$/g, "");
    } catch (e) {
      return "";
    }
  }

  function criar(dados) {
    const hosts = new Set(((dados && dados.hosts) || "").split("\n").filter(Boolean));
    function contem(site) {
      const n = String(site || "").toLowerCase().replace(/\.$/, "");
      return hosts.has(n) || (n.startsWith("www.") && hosts.has(n.slice(4)));
    }
    return {
      fonte: (dados && dados.fonte) || "",
      atualizadaEm: (dados && dados.atualizadaEm) || null,
      total: hosts.size,
      contem,
      // { site, perigoso } para um link digitado ou colado.
      verificar(link) {
        const site = nomeDoSite(link);
        return { site, valido: !!site, perigoso: !!site && contem(site), soNumeros: /^\d{1,3}(\.\d{1,3}){3}$/.test(site) };
      },
    };
  }

  return { criar, nomeDoSite };
});
