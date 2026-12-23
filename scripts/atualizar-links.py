"""Gera web/dados/lista-links.js a partir da lista de sites da URLhaus (abuse.ch), no formato hostfile.

Uso:
  python3 scripts/atualizar-links.py hostfile.txt
  python3 scripts/atualizar-links.py --vazia

A URLhaus lista sites usados para espalhar malware. Fica só com nomes de site (endereços que são só números,
como 1.2.3.4, ficam de fora, porque a proteção de links funciona pelo nome). A mesma lista serve:
  - à página (verificar um link, em web/js/analise/lista-links.js);
  - à proteção de links no Android (ProtecaoVpnService.java lê este arquivo de dentro do app).
O workflow .github/workflows/listas.yml baixa a lista e roda este script.
"""
import json
import os
import re
import sys
from datetime import datetime, timezone

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DESTINO = os.path.join(RAIZ, "web", "dados", "lista-links.js")
NOME = re.compile(r"^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,62}$")
IP = re.compile(r"^\d{1,3}(\.\d{1,3}){3}$")


def coletar(caminho):
    hosts = set()
    with open(caminho, encoding="utf-8", errors="replace") as f:
        for linha in f:
            linha = linha.split("#", 1)[0].strip()
            if not linha:
                continue
            partes = linha.split()
            host = (partes[1] if len(partes) > 1 else partes[0]).lower().rstrip(".")
            if host in ("localhost", "localhost.localdomain") or IP.match(host) or not NOME.match(host):
                continue
            hosts.add(host)
    return hosts


def gravar(hosts):
    lista = sorted(hosts)
    dados = {
        "fonte": "URLhaus (abuse.ch)",
        "link": "https://urlhaus.abuse.ch",
        "atualizadaEm": datetime.now(timezone.utc).strftime("%Y-%m-%d") if lista else None,
        "total": len(lista),
        "hosts": "\n".join(lista),
    }
    with open(DESTINO, "w", encoding="utf-8") as f:
        f.write("// Gerado por scripts/atualizar-links.py. Não edite à mão.\n")
        f.write("// Sites usados para espalhar malware, da URLhaus (abuse.ch), https://urlhaus.abuse.ch\n")
        f.write("self.SegDadosListaLinks = " + json.dumps(dados, ensure_ascii=False, separators=(",", ":")) + ";\n")
    print(f"{len(lista)} sites -> {os.path.relpath(DESTINO, RAIZ)}")


if __name__ == "__main__":
    args = sys.argv[1:]
    if args == ["--vazia"]:
        gravar(set())
    elif len(args) == 1:
        hosts = coletar(args[0])
        if not hosts:
            print("Nenhum site encontrado. A lista não foi trocada.")
            sys.exit(2)
        gravar(hosts)
    else:
        print(__doc__)
        sys.exit(1)
