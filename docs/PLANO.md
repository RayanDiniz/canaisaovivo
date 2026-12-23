# Plano da Segurança

A Segurança começa como app de **monitoramento e verificação** e foi montada para crescer até algo mais perto de um antivírus.
Cada análise é um módulo sem tela em `web/js/analise/` (testado no Node), e o acesso ao aparelho fica no plugin Android
(`SegurancaPlugin.java`) e na VPN local (`ProtecaoVpnService.java`). Uma etapa nova entra como módulo novo, sem mexer nas outras.

## Fase 1: feito nesta versão

- Painel com nota de 0 a 100, o que resolver primeiro e histórico das verificações.
- Nota de risco por app: permissões ligadas, permissões que não combinam com o tipo do app, acessibilidade, administrador,
  leitura de notificações, instalação fora da loja, app depurável e alvo antigo.
- Comparação do SHA-256 de cada APK instalado com a lista da MalwareBazaar, com aviso e botão Desinstalar.
- Proteção de links com VPN local e a lista da URLhaus; verificar um link colado.
- Ajustes do aparelho que pesam na segurança.
- VirusTotal opcional com a chave da pessoa.

## Fase 2: Koodous e mais listas

**Koodous** ([koodous.com](https://koodous.com)) é uma base comunitária de análise de APKs. Ela pede conta e chave de API.

- Mesmo modelo do VirusTotal: a pessoa informa a própria chave nas opções; nada embutido.
- Módulo novo em `web/js/analise/fontes.js`, ao lado de `virusTotal`: `koodous.consultar(codigo, chave, http)` devolvendo o mesmo
  resultado (`malicioso`, `suspeito`, `limpo`, `desconhecido`).
- No Android a consulta usa o `CapacitorHttp`; no desktop, uma regra nova no `preload.cjs`/`main.cjs` liberando só o endereço da Koodous.
- Antes de começar: conferir os termos da API da Koodous e o limite de consultas da conta grátis.

**ThreatFox** (abuse.ch): indicadores de ameaça (sites e IPs de servidores de comando). Pode somar à lista de sites da proteção de links,
com o mesmo workflow e a mesma chave do abuse.ch.

## Fase 3: verificação em segundo plano

- `WorkManager` no Android para verificar de tempos em tempos (por exemplo, uma vez por dia) com o app fechado.
- Avisar quando um app é instalado ou atualizado (`ACTION_PACKAGE_ADDED`/`REPLACED`) e conferir só esse app na hora.
- Notificação quando algo bater com a lista. Pede a permissão de notificações (Android 13+).
- Ligar a proteção de links sozinha depois de reiniciar o celular (ou orientar a pessoa a usar a "VPN sempre ativa" do Android).

## Fase 4: rumo a antivírus

- Base própria da ZinidTech num servidor: juntar listas, tirar falsos positivos e entregar atualizações menores para o app.
- Analisar o conteúdo dos APKs (manifesto, permissões, certificados de assinatura, regras YARA), não só o código SHA-256.
- Lista de certificados de assinatura usados por malware (a MalwareBazaar também publica uma).
- Comparar o certificado de apps conhecidos (bancos, WhatsApp) para achar cópias falsas.

## URLhaus como verificador de links

A integração com a URLhaus já entrou na fase 1, em dois lugares:
- **Proteção de links:** a VPN local bloqueia, em qualquer app, os sites da lista. O limite é que ela bloqueia o site inteiro pelo
  nome, não um link específico, e não pega sites acessados só por número (IP) nem apps com DNS próprio criptografado.
- **Verificar um link:** na aba Arquivo, a pessoa cola um link e vê se o site está na lista.

Melhorias futuras: abrir o app pelo menu "Compartilhar" do Android com um link e conferir na hora; consultar a API da URLhaus para
links completos (não só o site), com a chave do abuse.ch.
