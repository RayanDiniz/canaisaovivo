// Painel de monitoramento: junta o resultado dos apps, da lista de malware e dos ajustes do aparelho
// numa nota de 0 a 100, numa lista do que resolver primeiro e no histórico das verificações.
// Sem tela; testado no Node (tests/analise.test.cjs).
(function (raiz, fabrica) {
  const modulo = fabrica();
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else (raiz.Seg = raiz.Seg || {}).painel = modulo;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // entrada: { itensAparelho: [{ id, estado, titulo, texto, ajuste }], resultados: [{ app, analise }], achados: { pacote: {familia} } }
  function calcular(entrada) {
    const itens = entrada.itensAparelho || [];
    const resultados = entrada.resultados || [];
    const achados = entrada.achados || {};
    let nota = 100;
    const pendencias = [];

    const malware = resultados.filter((r) => achados[r.app.pacote]);
    nota -= 40 * malware.length;
    for (const r of malware) {
      pendencias.push({ tipo: "malware", gravidade: 0, pacote: r.app.pacote, titulo: `Malware: ${r.app.nome || r.app.pacote}`, texto: "Está na lista pública de malware. Desinstale." });
    }

    const altos = resultados.filter((r) => r.analise.nivel === "alto" && !achados[r.app.pacote] && !r.app.sistema);
    const medios = resultados.filter((r) => r.analise.nivel === "medio" && !r.app.sistema);
    nota -= Math.min(32, 8 * altos.length);
    nota -= Math.min(15, 3 * medios.length);
    for (const r of altos) {
      pendencias.push({ tipo: "app", gravidade: 1, pacote: r.app.pacote, titulo: r.app.nome || r.app.pacote, texto: r.analise.motivos[0] ? r.analise.motivos[0].texto : "" });
    }

    for (const i of itens) {
      if (i.estado === "ruim") { nota -= 15; pendencias.push({ tipo: "aparelho", gravidade: 1, id: i.id, ajuste: i.ajuste, titulo: i.titulo, texto: i.texto }); }
      else if (i.estado === "atencao") { nota -= 5; pendencias.push({ tipo: "aparelho", gravidade: 2, id: i.id, ajuste: i.ajuste, titulo: i.titulo, texto: i.texto }); }
    }
    if (medios.length) {
      pendencias.push({ tipo: "revisar", gravidade: 3, titulo: medios.length === 1 ? "1 app para revisar" : `${medios.length} apps para revisar`, texto: "Têm permissões fortes, mas nada grave sozinho." });
    }

    nota = Math.max(0, Math.min(100, Math.round(nota)));
    if (malware.length) nota = Math.min(nota, 30);
    const nivel = nota >= 80 ? "bom" : nota >= 50 ? "medio" : "ruim";
    const NOMES = { bom: "Tudo certo por aqui", medio: "Dá para melhorar", ruim: "Precisa de atenção" };
    pendencias.sort((a, b) => a.gravidade - b.gravidade);
    return {
      nota,
      nivel,
      titulo: NOMES[nivel],
      pendencias,
      numeros: { malware: malware.length, altos: altos.length, medios: medios.length, aparelhoRuim: itens.filter((i) => i.estado === "ruim").length,
        aparelhoAtencao: itens.filter((i) => i.estado === "atencao").length, apps: resultados.filter((r) => !r.app.sistema).length },
    };
  }

  // Guarda as últimas 30 verificações, a mais nova primeiro.
  function registrar(historico, painel, extra, agora) {
    const item = Object.assign({
      em: agora !== undefined ? agora : Date.now(),
      nota: painel.nota,
      nivel: painel.nivel,
      malware: painel.numeros.malware,
      altos: painel.numeros.altos,
      apps: painel.numeros.apps,
      aparelho: painel.numeros.aparelhoRuim + painel.numeros.aparelhoAtencao,
    }, extra || {});
    return [item].concat(Array.isArray(historico) ? historico : []).slice(0, 30);
  }

  // Compara com a verificação anterior: "+12 desde ontem", por exemplo.
  function variacao(historico) {
    if (!Array.isArray(historico) || historico.length < 2) return null;
    return historico[0].nota - historico[1].nota;
  }

  return { calcular, registrar, variacao };
});
