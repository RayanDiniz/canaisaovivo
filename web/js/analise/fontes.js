// Bases públicas de reputação de arquivos, consultadas pelo código SHA-256.
// Cada base é um objeto com id, nome, se precisa de chave e uma função consultar(codigo, chave, http).
// Hoje só existe o VirusTotal; outra base entra aqui sem mexer nas telas.
//
// A chave é sempre da própria pessoa, digitada no app. Nada vem embutido, e o arquivo nunca é enviado:
// só o código SHA-256 vai na consulta.
// Testado no Node (tests/fontes.test.cjs), com um http falso.
(function (raiz, fabrica) {
  const modulo = fabrica();
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else (raiz.Seg = raiz.Seg || {}).fontes = modulo;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Resultado comum de qualquer base:
  // { estado: "malicioso" | "suspeito" | "limpo" | "desconhecido" | "erro", deteccoes, total, nome, erro, link }
  const virusTotal = {
    id: "virustotal",
    nome: "VirusTotal",
    precisaChave: true,
    site: "https://www.virustotal.com",
    // Conta gratuita: 4 consultas por minuto e 500 por dia.
    porMinuto: 4,
    chaveValida(chave) {
      return /^[a-f0-9]{64}$/.test(String(chave || "").trim());
    },
    endereco(codigo) {
      return "https://www.virustotal.com/api/v3/files/" + codigo;
    },
    link(codigo) {
      return "https://www.virustotal.com/gui/file/" + codigo;
    },
    async consultar(codigo, chave, http) {
      if (!/^[a-f0-9]{64}$/.test(codigo)) return { estado: "erro", erro: "Código SHA-256 inválido." };
      if (!this.chaveValida(chave)) return { estado: "erro", erro: "A chave do VirusTotal tem 64 letras e números. Confira nas opções." };
      let resposta;
      try {
        resposta = await http({ url: this.endereco(codigo), headers: { "x-apikey": chave.trim(), accept: "application/json" } });
      } catch (e) {
        return { estado: "erro", erro: "Sem conexão com o VirusTotal." };
      }
      const link = this.link(codigo);
      if (!resposta || !resposta.status) return { estado: "erro", erro: "Sem conexão com o VirusTotal." };
      if (resposta.status === 404) return { estado: "desconhecido", link, texto: "O VirusTotal nunca viu esse arquivo." };
      if (resposta.status === 401 || resposta.status === 403) return { estado: "erro", erro: "O VirusTotal recusou a chave. Confira nas opções." };
      if (resposta.status === 429) return { estado: "erro", limite: true, erro: "Passou do limite de consultas da chave. Tente de novo em um minuto." };
      if (resposta.status !== 200) return { estado: "erro", erro: "O VirusTotal respondeu com erro " + resposta.status + "." };
      let dados = resposta.dados;
      if (typeof dados === "string") {
        try { dados = JSON.parse(dados); } catch (e) { return { estado: "erro", erro: "Resposta estranha do VirusTotal." }; }
      }
      const atr = (dados && dados.data && dados.data.attributes) || {};
      const s = atr.last_analysis_stats || {};
      const maliciosos = s.malicious | 0;
      const suspeitos = s.suspicious | 0;
      const total = maliciosos + suspeitos + (s.harmless | 0) + (s.undetected | 0);
      const estado = maliciosos >= 3 ? "malicioso" : maliciosos + suspeitos > 0 ? "suspeito" : total > 0 ? "limpo" : "desconhecido";
      return {
        estado,
        deteccoes: maliciosos + suspeitos,
        total,
        nome: typeof atr.meaningful_name === "string" ? atr.meaningful_name.slice(0, 120) : "",
        nomeAmeaca: atr.popular_threat_classification && typeof atr.popular_threat_classification.suggested_threat_label === "string"
          ? atr.popular_threat_classification.suggested_threat_label.slice(0, 80) : "",
        analisadoEm: atr.last_analysis_date ? atr.last_analysis_date * 1000 : null,
        link,
      };
    },
  };

  const BASES = { virustotal: virusTotal };

  // Guarda resultados por 7 dias, para não gastar consultas com o mesmo arquivo.
  const VALIDADE = 7 * 24 * 60 * 60 * 1000;
  function lerCache(cache, base, codigo, agora) {
    const item = cache && cache[base + ":" + codigo];
    if (!item || (agora !== undefined ? agora : Date.now()) - item.em > VALIDADE) return null;
    return item.resultado;
  }
  function gravarCache(cache, base, codigo, resultado, agora) {
    if (resultado.estado === "erro") return cache;
    const novo = Object.assign({}, cache, { [base + ":" + codigo]: { em: agora !== undefined ? agora : Date.now(), resultado } });
    // Guarda no máximo 300 resultados, os mais novos.
    const chaves = Object.keys(novo);
    if (chaves.length > 300) {
      chaves.sort((a, b) => novo[a].em - novo[b].em).slice(0, chaves.length - 300).forEach((c) => delete novo[c]);
    }
    return novo;
  }

  // Fila que respeita o limite por minuto da base: devolve quanto esperar (ms) antes da próxima consulta.
  function criarFila(porMinuto) {
    const feitas = [];
    return {
      espera(agora) {
        const t = agora !== undefined ? agora : Date.now();
        while (feitas.length && t - feitas[0] >= 60000) feitas.shift();
        return feitas.length < porMinuto ? 0 : 60000 - (t - feitas[0]) + 50;
      },
      marcar(agora) { feitas.push(agora !== undefined ? agora : Date.now()); },
    };
  }

  const TEXTOS = {
    malicioso: "Perigoso",
    suspeito: "Suspeito",
    limpo: "Nenhum alerta",
    desconhecido: "Nunca visto",
    erro: "Não consultado",
  };

  return { BASES, virusTotal, lerCache, gravarCache, criarFila, TEXTOS, VALIDADE };
});
