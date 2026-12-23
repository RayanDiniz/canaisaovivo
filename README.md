<p align="center">
  <img src="design/icones/seguranca-1024.png" alt="Ícone da Segurança" width="128">
</p>

<h1 align="center">Segurança</h1>

<p align="center">
  Monitoramento de segurança do celular da <b>ZinidTech</b>: confere os apps instalados, compara cada APK com uma lista pública de malware,
  bloqueia sites que espalham vírus e mostra tudo num painel.<br>
  Android, com versão de computador (Linux e Windows) para verificar arquivos. Sem conta e sem anúncios.
</p>

<p align="center">
  <a href="https://github.com/RayanDiniz/seguranca/releases/download/teste-atual/Seguranca-Android-teste.apk"><img src="https://img.shields.io/badge/Android-baixar%20APK-101114?style=flat-square&logo=android&logoColor=3DDC84" alt="Android"></a>
  <a href="https://github.com/RayanDiniz/seguranca/releases/latest/download/Seguranca-Windows-Instalador.exe"><img src="https://img.shields.io/badge/Windows-baixar-101114?style=flat-square&logo=windows&logoColor=white" alt="Windows"></a>
  <a href="https://github.com/RayanDiniz/seguranca/releases/latest/download/Seguranca-Linux.AppImage"><img src="https://img.shields.io/badge/Linux-baixar-101114?style=flat-square&logo=linux&logoColor=white" alt="Linux"></a>
</p>

<p align="center">
  <img src="play-store/captura-1-painel.png" alt="Painel com a nota de segurança, malware encontrado e o que resolver" width="240">
  <img src="play-store/captura-2-apps.png" alt="Lista de apps com o alerta de malware" width="240">
  <img src="play-store/captura-3-detalhes.png" alt="Detalhes de um app, com os motivos e o botão Desinstalar" width="240">
</p>

## Baixar

| Plataforma | Download |
|---|---|
| 🤖 Android | [APK de teste mais novo](https://github.com/RayanDiniz/seguranca/releases/download/teste-atual/Seguranca-Android-teste.apk) |
| 🪟 Windows | [Instalador](https://github.com/RayanDiniz/seguranca/releases/latest/download/Seguranca-Windows-Instalador.exe) · [Portátil, sem instalar](https://github.com/RayanDiniz/seguranca/releases/latest/download/Seguranca-Windows-Portatil.exe) |
| 🐧 Linux | [AppImage](https://github.com/RayanDiniz/seguranca/releases/latest/download/Seguranca-Linux.AppImage) · [.deb (Debian, Ubuntu, Mint)](https://github.com/RayanDiniz/seguranca/releases/latest/download/Seguranca-Linux.deb) |

O APK do Android é sempre o teste mais novo da `main`. Os instaláveis de Windows e Linux saem na versão oficial mais nova;
veja [docs/VERSOES.md](docs/VERSOES.md).

## O que o app faz

- **Painel de monitoramento:** nota de segurança de 0 a 100, malware encontrado, apps de risco, ajustes a revisar, o que resolver
  primeiro e o histórico das verificações. Confere tudo ao abrir o app, ao voltar para ele e no botão **Verificar agora**.
- **Lista pública de malware:** calcula o código SHA-256 de cada app instalado e compara com os códigos de malware para Android da
  [MalwareBazaar](https://bazaar.abuse.ch) (abuse.ch), que vão junto com o app. Se algum bater, avisa e oferece **Desinstalar**
  (o Android pede a confirmação; o app não remove nada sozinho).
- **Permissões estranhas:** dá uma nota para cada app pelas permissões ligadas e pelo tipo dele. Uma lanterna que lê SMS, um jogo que
  lê contatos, um app com acessibilidade, administrador do aparelho ou leitura de notificações, ou instalado por arquivo APK, vai para
  o topo da lista com o motivo explicado.
- **Proteção de links:** com uma VPN que fica só dentro do aparelho, bloqueia em qualquer app (navegador, e-mail, WhatsApp) os sites
  da lista da [URLhaus](https://urlhaus.abuse.ch) (abuse.ch), usados para espalhar malware. Nada do que a pessoa acessa sai do aparelho.
- **Ajustes do aparelho:** bloqueio de tela, data da atualização de segurança, versão do Android, opções do desenvolvedor,
  depuração USB, apps que podem instalar outros apps e sinais de root, cada um com o atalho para o ajuste.
- **Verificar arquivo e link:** código SHA-256 de qualquer arquivo (um APK baixado, por exemplo), comparado com a lista de malware,
  e conferência de um link colado na lista de sites.
- **VirusTotal (opcional):** com a chave grátis da própria pessoa, consulta o código de um app ou arquivo no VirusTotal. Só o código
  vai na consulta, nunca o arquivo. A chave nunca vem embutida.

## O que o Android deixa ver sem root

| Dá para ver ou fazer | Não dá |
|---|---|
| Apps com ícone na tela inicial (sem pedir para ver todos os apps) | O que cada app faz por dentro ou em segundo plano |
| Permissões pedidas e ligadas, quem instalou, versão e datas | Os dados e arquivos de outros apps |
| Quem usa acessibilidade, administrador ou leitura de notificações | Remover um app ou desligar uma permissão sozinho (o app leva ao ajuste) |
| Ler o APK de cada app para calcular o SHA-256 | Vigiar o aparelho em tempo real, como um antivírus completo |
| Bloquear sites pelo nome, com a VPN local | Bloquear um link específico, sites acessados só por número (IP) ou apps com DNS próprio |
| Ler bloqueio de tela, atualização, depuração USB e sinais de root | Saber se o Play Protect está ligado |

**A Segurança não é um antivírus completo.** Ela confere o celular quando é aberta e quando a pessoa pede. Antivírus mais robustos
vigiam o aparelho em tempo real e por isso pegam mais coisas.

## Plano: de monitoramento para antivírus

As análises ficam em módulos separados (`web/js/analise/`), e cada lista tem o mesmo formato, então cada etapa entra sem mexer no resto.
Detalhes em [docs/PLANO.md](docs/PLANO.md).

1. **Feito:** painel, permissões estranhas, lista de malware da MalwareBazaar, proteção de links com a URLhaus, VirusTotal opcional.
2. **Próximo:** Koodous (análise de APKs, com a chave da própria pessoa) e mais listas (ThreatFox).
3. **Depois:** verificação em segundo plano (de tempos em tempos e quando um app é instalado ou atualizado), com notificação.
4. **Mais adiante:** base própria da ZinidTech num servidor, análise do conteúdo dos APKs (permissões e código) e regras YARA,
   chegando perto de um antivírus.

## Estrutura

```
web/            o app em HTML, CSS e JavaScript: a base de todas as plataformas
  js/analise/   regras sem tela: permissões, apps, aparelho, código SHA-256, listas, VirusTotal e painel
  dados/        listas que vão junto com o app (malware da MalwareBazaar e sites da URLhaus)
android/        app Android (Capacitor): plugin que lê apps e ajustes e a VPN local da proteção de links
desktop/        apps de desktop (Electron): verificar arquivos e consultar o VirusTotal
scripts/        geradores das listas a partir das exportações do abuse.ch
play-store/     textos e imagens da página da Play Store
design/icones/  ícone da Segurança e o gerador de todos os tamanhos
tests/          testes das regras (npm test) e o teste de tela no Electron
docs/           documentação
```

Detalhes em [docs/ESTRUTURA.md](docs/ESTRUTURA.md).

## Desenvolvimento

Precisa do Node 24 e do Python 3. O Android pede também o JDK 21 e o Android SDK.

```bash
npm install
npm test                 # regras, listas, painel e scripts das listas
npm run test:tela        # usa o app no Electron, no modo exemplo, e confere tudo (no Linux sem tela: xvfb-run -a npm run test:tela)
npm run desktop          # abre o app de desktop
npm run android:apk      # gera o APK de debug
```

No computador, o botão **Ver um exemplo** mostra o painel e os apps com dados inventados.

## Documentação

- [Estrutura e decisões](docs/ESTRUTURA.md)
- [Listas de malware e de sites](docs/LISTAS.md)
- [Plano das próximas etapas](docs/PLANO.md)
- [Análise de segurança do próprio app](docs/SEGURANCA.md)
- [Versões oficiais e downloads](docs/VERSOES.md)
- [Publicar na Play Store (com as declarações de VPN)](docs/PLAY-STORE.md)
- [Ícone e estilo](design/icones/ESTILO.md)

## Créditos das listas

Os códigos de malware vêm da [MalwareBazaar](https://bazaar.abuse.ch) e os sites da [URLhaus](https://urlhaus.abuse.ch), projetos do
[abuse.ch](https://abuse.ch). Veja os termos de uso em [docs/LISTAS.md](docs/LISTAS.md).

## Ajude o projeto

Para apoiar o trabalho, você pode enviar um Pix pelo link https://livepix.gg/rayandiniz
