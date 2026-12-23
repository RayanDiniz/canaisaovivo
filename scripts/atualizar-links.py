"""Gera web/dados/lista-links.js a partir de uma exportação da URLhaus (abuse.ch).

Uso:
  python3 scripts/atualizar-links.py ARQUIVO   (hostfile, lista de links em texto, CSV ou .zip com CSV)
  python3 scripts/atualizar-links.py --vazia

Na exportação em CSV, fica só com os links que estão no ar (url_status = online), quando a coluna existe.
Sites grandes de hospedagem (GitHub, Google Drive, Discord, Dropbox...) nunca entram: a URLhaus lista links
de malware dentro deles, mas bloquear o site inteiro quebraria o uso normal do celular.

A URLhaus lista sites usados para espalhar malware. Fica só com nomes de site (endereços que são só números,
como 1.2.3.4, ficam de fora, porque a proteção de links funciona pelo nome). A mesma lista serve:
  - à página (verificar um link, em web/js/analise/lista-links.js);
  - à proteção de links no Android (ProtecaoVpnService.java lê este arquivo de dentro do app).
O workflow .github/workflows/listas.yml baixa a lista e roda este script.
"""
import csv
import io
import json
import os
import re
import sys
import zipfile
from urllib.parse import urlsplit
from datetime import datetime, timezone

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DESTINO = os.path.join(RAIZ, "web", "dados", "lista-links.js")
NOME = re.compile(r"^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,62}$")
IP = re.compile(r"^\d{1,3}(\.\d{1,3}){3}$")

# Sites (e tudo debaixo deles) que nunca entram na lista, mesmo com links de malware hospedados neles.
NUNCA = (
    "github.com", "githubusercontent.com", "github.io", "gitlab.com", "bitbucket.org", "sourceforge.net",
    "google.com", "googleusercontent.com", "googleapis.com", "googledrive.com", "gstatic.com", "youtube.com", "blogspot.com",
    "amazonaws.com", "cloudfront.net", "windows.net", "azureedge.net", "microsoft.com", "live.com", "1drv.ms", "sharepoint.com",
    "office.com", "dropbox.com", "dropboxusercontent.com", "discord.com", "discordapp.com", "discordapp.net", "telegram.org",
    "t.me", "whatsapp.com", "whatsapp.net", "facebook.com", "fbcdn.net", "instagram.com", "apple.com", "icloud.com",
    "mediafire.com", "mega.nz", "box.com", "wetransfer.com", "pastebin.com", "archive.org", "jsdelivr.net", "unpkg.com",
    "cloudflare.com", "workers.dev", "pages.dev", "r2.dev", "netlify.app", "vercel.app", "herokuapp.com", "firebaseapp.com",
    "web.app", "bit.ly", "tinyurl.com", "linktr.ee", "wordpress.com", "wixsite.com", "weebly.com", "000webhostapp.com",
)


def protegido(host):
    return any(host == d or host.endswith("." + d) for d in NUNCA)


def aceitar(host, hosts):
    host = (host or "").lower().strip().rstrip(".")
    if host.startswith("[") or host in ("localhost", "localhost.localdomain") or IP.match(host) or not NOME.match(host):
        return
    if protegido(host):
        return
    hosts.add(host)


def texto_do_arquivo(caminho):
    if caminho.endswith(".zip"):
        with zipfile.ZipFile(caminho) as z:
            nome = next(n for n in z.namelist() if not n.endswith("/"))
            return z.read(nome).decode("utf-8", "replace")
    with open(caminho, encoding="utf-8", errors="replace") as f:
        return f.read()


def coletar(caminho):
    hosts = set()
    texto = texto_do_arquivo(caminho)
    linhas = [l for l in texto.splitlines() if l.strip() and not l.lstrip().startswith("#")]
    cabecalho = next((l for l in texto.splitlines() if "url_status" in l or '"url"' in l or ",url," in l), None)
    if cabecalho or (linhas and linhas[0].count(",") >= 3):
        # CSV da URLhaus: id, dateadded, url, url_status, last_online, threat, tags, urlhaus_link, reporter
        campos_cab = [c.strip().strip('"').strip().lstrip("#").strip().lower() for c in next(csv.reader([cabecalho]))] if cabecalho else []
        i_url = campos_cab.index("url") if "url" in campos_cab else 2
        i_st = campos_cab.index("url_status") if "url_status" in campos_cab else (3 if not campos_cab else None)
        for campos in csv.reader(io.StringIO("\n".join(linhas)), skipinitialspace=True):
            if len(campos) <= i_url:
                continue
            if i_st is not None and len(campos) > i_st and campos[i_st].strip().lower() not in ("online", ""):
                continue
            aceitar(urlsplit(campos[i_url].strip()).hostname, hosts)
        return hosts
    for linha in linhas:
        linha = linha.split("#", 1)[0].strip()
        if not linha:
            continue
        if "://" in linha:  # lista de links em texto
            aceitar(urlsplit(linha).hostname, hosts)
            continue
        partes = linha.split()  # hostfile: "127.0.0.1 nome"
        aceitar(partes[1] if len(partes) > 1 else partes[0], hosts)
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
