"""Gera web/dados/lista-malware.js a partir da exportação CSV da MalwareBazaar (abuse.ch).

Uso:
  python3 scripts/atualizar-lista.py ARQUIVO.csv [ARQUIVO2.csv.zip ...]
  python3 scripts/atualizar-lista.py --vazia          (lista sem nenhum código)

Fica só com as amostras de Android (tipo apk), sem repetir, em ordem. Cada código ocupa 64 caracteres,
um atrás do outro, para o arquivo ser pequeno e a busca no app ser binária (web/js/analise/lista-malware.js).
A família do malware (coluna signature) vai junto quando existe.

O workflow .github/workflows/listas.yml baixa a exportação com a chave do secret
ABUSECH_AUTH_KEY e roda este script. Sem a chave, a lista fica como está no repositório.
"""
import csv
import io
import json
import os
import re
import sys
import zipfile
from datetime import datetime, timezone

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DESTINO = os.path.join(RAIZ, "web", "dados", "lista-malware.js")
HEX64 = re.compile(r"^[a-f0-9]{64}$")
NOME_OK = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._ -]{0,39}$")
TIPOS_ANDROID = {"apk"}
MAX_FAMILIAS = 36 * 36 - 1  # "zz" fica para "sem nome"


def linhas(caminho):
    """Lê um .csv ou um .zip com um .csv dentro. A MalwareBazaar põe linhas de comentário com #."""
    if caminho.endswith(".zip"):
        with zipfile.ZipFile(caminho) as z:
            nome = next(n for n in z.namelist() if n.endswith(".csv"))
            texto = z.read(nome).decode("utf-8", "replace")
    else:
        with open(caminho, encoding="utf-8", errors="replace") as f:
            texto = f.read()
    util = [l for l in texto.splitlines() if l.strip() and not l.lstrip().startswith("#")]
    leitor = csv.reader(io.StringIO("\n".join(util)), skipinitialspace=True)
    for campos in leitor:
        yield [c.strip().strip('"').strip() for c in campos]


def coletar(caminhos):
    codigos = {}
    for caminho in caminhos:
        cab = None
        for campos in linhas(caminho):
            # Sem cabeçalho no arquivo: usa a ordem conhecida da exportação.
            if cab is None:
                baixo = [c.lower() for c in campos]
                if "sha256_hash" in baixo:
                    cab = {n: i for i, n in enumerate(baixo)}
                    continue
                cab = {"first_seen_utc": 0, "sha256_hash": 1, "md5_hash": 2, "sha1_hash": 3, "reporter": 4,
                       "file_name": 5, "file_type_guess": 6, "mime_type": 7, "signature": 8}
            try:
                codigo = campos[cab["sha256_hash"]].lower()
                tipo = campos[cab["file_type_guess"]].lower()
            except (IndexError, KeyError):
                continue
            if tipo not in TIPOS_ANDROID or not HEX64.match(codigo):
                continue
            assinatura = campos[cab["signature"]] if cab.get("signature") is not None and len(campos) > cab["signature"] else ""
            assinatura = assinatura if NOME_OK.match(assinatura or "") and assinatura.lower() not in ("n/a", "none") else ""
            if codigo not in codigos or (assinatura and not codigos[codigo]):
                codigos[codigo] = assinatura
    return codigos


def gravar(codigos, fonte_ok=True):
    ordem = sorted(codigos)
    contagem = {}
    for c in ordem:
        if codigos[c]:
            contagem[codigos[c]] = contagem.get(codigos[c], 0) + 1
    familias = [n for n, _ in sorted(contagem.items(), key=lambda x: (-x[1], x[0]))][:MAX_FAMILIAS]
    indice = {n: i for i, n in enumerate(familias)}

    def b36(i):
        d = "0123456789abcdefghijklmnopqrstuvwxyz"
        return d[i // 36] + d[i % 36]

    dados = {
        "fonte": "MalwareBazaar (abuse.ch)",
        "link": "https://bazaar.abuse.ch",
        "atualizadaEm": datetime.now(timezone.utc).strftime("%Y-%m-%d") if ordem else None,
        "total": len(ordem),
        "hashes": "".join(ordem),
        "familias": familias,
        "indiceFamilias": "".join(b36(indice[codigos[c]]) if codigos[c] in indice else "zz" for c in ordem),
    }
    with open(DESTINO, "w", encoding="utf-8") as f:
        f.write("// Gerado por scripts/atualizar-lista.py. Não edite à mão.\n")
        f.write("// Códigos SHA-256 de amostras de malware para Android da MalwareBazaar (abuse.ch), https://bazaar.abuse.ch\n")
        f.write("self.SegDadosListaMalware = " + json.dumps(dados, ensure_ascii=False, separators=(",", ":")) + ";\n")
    print(f"{len(ordem)} códigos, {len(familias)} famílias -> {os.path.relpath(DESTINO, RAIZ)}")


if __name__ == "__main__":
    args = sys.argv[1:]
    if args == ["--vazia"]:
        gravar({})
    elif not args:
        print(__doc__)
        sys.exit(1)
    else:
        codigos = coletar(args)
        if not codigos:
            print("Nenhuma amostra de Android encontrada. A lista não foi trocada.")
            sys.exit(2)
        gravar(codigos)
