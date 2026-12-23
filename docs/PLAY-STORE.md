# Publicar a Segurança na Play Store

Conta pessoal criada depois de 13/11/2023 só publica em produção depois de um **teste fechado com pelo menos 12 testadores, por 14 dias seguidos**
([ajuda do Google](https://support.google.com/googleplay/android-developer/answer/14151465)). Então a primeira publicação é no teste fechado.

## 1. Criar a chave de envio (uma vez, no seu PC)

A Play Store exige que o app seja assinado. Com a Assinatura de apps do Google Play, o Google guarda a chave final e você só usa uma
**chave de envio**. A mesma chave pode servir para todos os apps do pacote ZinidTech.

```bash
keytool -genkeypair -v -keystore zinidtech-envio.jks -alias zinidtech -keyalg RSA -keysize 2048 -validity 10000
```

O `keytool` vem com o Java (JDK) ou com o Android Studio. Ele pede uma senha e alguns dados (nome, cidade); escolha a senha você mesmo.
Guarde o arquivo `zinidtech-envio.jks` e a senha num lugar seguro e **nunca** coloque no repositório.

## 2. Guardar a chave nos secrets do GitHub

No repositório: **Settings → Secrets and variables → Actions → New repository secret**. Crie estes quatro:

| Secret | Valor |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | a saída de `base64 -w0 zinidtech-envio.jks` |
| `ANDROID_KEYSTORE_PASSWORD` | a senha que você escolheu |
| `ANDROID_KEY_ALIAS` | `zinidtech` |
| `ANDROID_KEY_PASSWORD` | a mesma senha (o keytool usa a mesma por padrão) |

## 3. Gerar o AAB assinado

**Actions → AAB para a Play Store → Run workflow**. No fim, baixe o artefato `seguranca-play-store-aab`.
Cada execução tem um número maior, e ele vira o `versionCode` (a Play Store não aceita repetir).

## 4. Criar o app no Play Console

1. **Criar app**: nome "Segurança ZinidTech: Scanner", idioma Português (Brasil), tipo App, Gratuito, e as declarações que o próprio Console pede.
2. No painel, em **Configurar o app**:
   - **Política de privacidade**: o endereço público da página `web/politica-de-privacidade.html`. Este repositório ainda não tem site
     ligado (o projeto `webtvcanais` da Netlify foi ligado ao `rplay`), então é preciso publicar a pasta `web/` num site antes,
     como os outros apps do pacote (`seguranca-zinidtech.netlify.app`, por exemplo).
   - **Acesso ao app**: tudo disponível sem login.
   - **Anúncios**: não tem anúncios.
   - **Classificação do conteúdo**: responda o questionário (sem violência, sexo, apostas ou compras).
   - **Público-alvo**: 13 anos ou mais evita as regras extras do programa para famílias; a escolha é sua.
   - **Segurança dos dados**: veja a seção 7 abaixo.
   - **Categoria**: Ferramentas, e um e-mail de contato.
3. **Permissões sensíveis**: o Console pede a declaração da VPN (seção 8) antes de aceitar a versão.
4. **Página principal da loja**: textos e imagens da pasta `play-store/` (veja `play-store/textos.md`).

## 5. Teste fechado

1. **Testar → Teste fechado → Criar faixa** (ou usar a faixa "Alpha").
2. Em **Testadores**, crie uma lista com os e-mails das contas Google de pelo menos 12 pessoas.
3. **Criar versão**: envie o AAB do passo 3 e escreva as notas da versão.
4. **Enviar para revisão**. Depois de aprovado, mande o link de participação para os testadores. Eles precisam aceitar e
   ficar no teste por 14 dias seguidos.

## 6. Produção

Quando o teste fechado completar os requisitos, aparece no painel a opção **Solicitar acesso à produção**. Depois da aprovação,
dá para promover a versão do teste para produção.

## 7. Segurança dos dados (formulário do Play Console)

- **O app coleta ou compartilha dados?** Não. Tudo é analisado no aparelho.
- A lista de apps instalados é lida e analisada só no aparelho, então não conta como "coleta" pela definição do Google
  (dado que sai do aparelho). Vale responder "não coletado".
- A consulta ao VirusTotal envia o código SHA-256 de um arquivo só quando a pessoa salva a própria chave e toca em consultar.
  O código não identifica a pessoa. Se o Google pedir, declare como "Arquivos e documentos: outros, opcional, não vinculado à identidade,
  para segurança" e explique que é só o código, nunca o arquivo.
- **Os dados são criptografados em trânsito?** Sim (HTTPS, na consulta ao VirusTotal).
- **A pessoa pode pedir para apagar?** Os dados ficam no aparelho: apagar os dados do app apaga tudo.

## 8. Declarações de permissões

### VPN (VpnService)

O Google aceita VPN em "apps de segurança do aparelho (por exemplo, antivírus, gerenciamento de dispositivos móveis, firewall)"
([política](https://support.google.com/googleplay/android-developer/answer/12564964)). O formulário pede o uso, a categoria e
às vezes um vídeo. Texto sugerido:

> **Categoria:** Segurança do dispositivo (firewall/filtro de sites maliciosos).
>
> **Como o app usa o VpnService:** a Segurança tem uma função opcional, "Proteção de links", desligada por padrão. Antes de ligar, o app
> mostra uma tela explicando o uso da VPN, e o Android pede a permissão. A VPN é local: ela não envia o tráfego para nenhum servidor
> remoto, nosso ou de terceiros. Só as consultas de DNS passam pelo túnel. O app compara o nome do site de cada consulta com uma lista
> de sites que distribuem malware (URLhaus, do abuse.ch), que vem dentro do app. Se o site está na lista, a consulta é respondida como
> inexistente e o site não abre. Se não está, a consulta segue para o servidor DNS da própria rede da pessoa, sem alteração.
> O app não lê o conteúdo do tráfego, não coleta histórico de navegação, não mexe em anúncios e não redireciona tráfego para ganhar
> dinheiro. Guarda só a contagem de bloqueios e os últimos 20 sites bloqueados, no aparelho, para mostrar à pessoa.
>
> **Criptografia:** não há túnel até um servidor remoto; nenhum dado sai do aparelho pela VPN. As consultas que seguem para o DNS
> da rede saem como sairiam sem o app.
>
> **Página da loja:** a descrição explica a proteção de links e o uso da VPN.

**Vídeo:** grave a tela do celular mostrando: abrir o app, tocar no interruptor da proteção de links, a tela de explicação, a permissão
do Android, o ícone de chave, e um site da lista sendo bloqueado no navegador. Publique no YouTube como "não listado" e cole o link.

### Ver os apps instalados

O app **não** pede `QUERY_ALL_PACKAGES`. Ele declara no manifesto só os apps com ícone na tela inicial e os que oferecem
acessibilidade, leitura de notificações ou administrador (`<queries>`), o que o Google permite sem formulário. Por isso apps sem
ícone, como serviços escondidos, podem não aparecer. Se um dia o app passar a pedir `QUERY_ALL_PACKAGES`, o formulário tem a opção
"antivírus e segurança do aparelho".

### Pedir para desinstalar apps

`REQUEST_DELETE_PACKAGES` é uma permissão normal, sem formulário. O app só abre a tela de desinstalação do Android, e quem confirma é a pessoa.

## Cuidados com a descrição

- Não chamar de antivírus nem prometer "proteção total" ou "remove vírus". O texto de `play-store/textos.md` diz que não é um antivírus completo.
- Não citar marcas de antivírus nem recursos futuros.
- As capturas usam dados de exemplo inventados (sem marcas de terceiros na lista de malware).
