# Listas de malware e de sites

O app leva duas listas dentro dele, em `web/dados/`. As duas vêm do [abuse.ch](https://abuse.ch) e são atualizadas pelo workflow
**Listas de malware e de sites (abuse.ch)** (`.github/workflows/listas.yml`), toda segunda de madrugada ou quando você mandar rodar.

| Arquivo | O que tem | De onde vem | Quem usa |
|---|---|---|---|
| `web/dados/lista-malware.js` | códigos SHA-256 de amostras de malware para Android (tipo apk) e o nome da família | exportação da [MalwareBazaar](https://bazaar.abuse.ch/export/) | painel, aba Apps e aba Arquivo |
| `web/dados/lista-links.js` | nomes de sites usados para espalhar malware | exportação da [URLhaus](https://urlhaus.abuse.ch) | proteção de links (VPN local) e "Verificar um link" |

Nesta primeira versão as duas listas estão **vazias**: o app funciona, mostra que a lista ainda não veio e analisa pelas permissões.
Elas enchem na primeira vez que o workflow rodar com a chave.

## O que falta fazer (com você)

A MalwareBazaar pede uma chave (Auth-Key) grátis, ligada a uma conta sua no abuse.ch.

1. Crie a conta em [auth.abuse.ch](https://auth.abuse.ch) e copie a sua Auth-Key.
2. No GitHub: **Settings → Secrets and variables → Actions → New repository secret**, nome `ABUSECH_AUTH_KEY`, valor a chave.
3. **Actions → Listas de malware e de sites (abuse.ch) → Run workflow.** Ele baixa as listas, grava na `main` e pede um APK novo.

Sem a chave, o workflow não baixa nada e as listas ficam como estão. A URLhaus também pede a chave: o endereço antigo
sem chave (`/downloads/hostfile/`) foi desligado pelo abuse.ch e responde 410.

O workflow avisa no resumo da execução quando não encontra o secret. O nome tem que ser exatamente `ABUSECH_AUTH_KEY`, em
**Repository secrets** (não em Environments, Variables, Dependabot ou Codespaces).

## Termos de uso

Os termos do abuse.ch pedem que a autoria seja sempre citada (o app e o README citam a MalwareBazaar e a URLhaus) e dizem que
o uso para fins comerciais precisa de licença deles. Enquanto a Segurança for gratuita e sem anúncios, o uso é o mesmo de
outros apps comunitários; **antes de cobrar pelo app ou de usar as listas num produto pago, fale com o abuse.ch** sobre a licença.
Os termos também proíbem usar os dados para treinar IA, o que este projeto não faz.

A consulta ao VirusTotal é feita com a chave da própria pessoa. A API pública do VirusTotal tem limites (4 por minuto, 500 por dia)
e os termos deles também restringem uso comercial da API pública: isso fica para ver junto com o plano de cobrar ou não pelo app.

## Como as listas são montadas

- `scripts/atualizar-lista.py` lê a exportação CSV da MalwareBazaar (também em .zip), fica só com as linhas de tipo `apk`,
  tira repetidos, põe em ordem e grava os códigos colados um atrás do outro (64 caracteres cada). No app, a busca é binária,
  rápida mesmo com centenas de milhares de códigos. A família (coluna `signature`) vai num índice de 2 caracteres por código.
- `scripts/atualizar-links.py` lê a exportação da URLhaus (hostfile, lista de links ou CSV, também em .zip). No CSV, fica só com os links
  que estão no ar. Tira endereços que são só números (IP), nomes inválidos e grandes sites de hospedagem (GitHub, Google Drive,
  Discord, Dropbox e outros, na lista `NUNCA` do script): a URLhaus lista links de malware dentro deles, mas bloquear o site inteiro
  quebraria o uso normal do celular. Grava um nome por linha.
- Os dois arquivos são JavaScript (`self.SegDados... = {...}`), porque a página do app não pode buscar arquivos (a política de
  segurança dela bloqueia). O serviço de VPN do Android lê o mesmo arquivo de dentro do APK.

## Outra lista no futuro

`web/js/analise/lista-malware.js` aceita qualquer lista no formato `{ fonte, atualizadaEm, total, hashes, familias, indiceFamilias }`
e tem `juntar()` para usar várias ao mesmo tempo. Uma base própria da ZinidTech num servidor pode entregar uma lista nesse
formato, baixada pelo app de tempos em tempos (veja `PLANO.md`).
