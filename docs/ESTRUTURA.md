# Estrutura do repositório

A Segurança é um app web feito com HTML, CSS e JavaScript puro. Esse mesmo código vira o app Android e os apps de desktop.
O que precisa do aparelho (lista de apps, ajustes, VPN) fica no plugin Android. É o mesmo modelo dos outros apps simples da ZinidTech.

```
seguranca/
├── web/                          Base de tudo: o conteúdo dos apps
│   ├── index.html                abas Painel, Apps, Aparelho e Arquivo; folhas de detalhes do app, proteção de links e opções
│   ├── css/zt-apps.css           padrão visual dos apps ZinidTech
│   ├── css/style.css             o que é só da Segurança
│   ├── js/zt-comum.js            funções comuns dos apps ZinidTech
│   ├── js/analise/               regras sem tela, testadas no Node (uma por arquivo, para crescer sem mexer nas outras)
│   │   ├── permissoes.js         catálogo das permissões do Android, com peso e explicação
│   │   ├── regras-apps.js        nota de risco de cada app: permissões, tipo do app, acessibilidade, origem
│   │   ├── aparelho.js           ajustes do aparelho: bloqueio, atualização, depuração USB, root
│   │   ├── hash.js               SHA-256 com a WebCrypto
│   │   ├── lista-malware.js      busca binária nos códigos de malware (MalwareBazaar)
│   │   ├── lista-links.js        lista de sites perigosos (URLhaus) e "verificar um link"
│   │   ├── fontes.js             bases consultadas pela internet com a chave da pessoa (VirusTotal), cache e limite por minuto
│   │   └── painel.js             nota de 0 a 100, o que resolver e histórico das verificações
│   ├── js/plataforma.js          ponte com o Android, o desktop e o modo exemplo
│   ├── js/app.js                 telas
│   ├── dados/                    lista-malware.js e lista-links.js, geradas pelos scripts
│   ├── fontes/                   fonte Inter e a licença dela
│   └── politica-de-privacidade.html
├── android/app/src/main/java/com/rayandiniz/seguranca/
│   ├── MainActivity.java         registra o plugin
│   ├── SegurancaPlugin.java      lista apps e permissões, SHA-256 dos APKs, ajustes, abrir ajustes e desinstalação, ligar a proteção
│   └── ProtecaoVpnService.java   VPN local da proteção de links (só DNS, confere a lista da URLhaus)
├── desktop/electron/             main.cjs (janela travada) e preload.cjs (só a consulta ao VirusTotal)
├── scripts/                      atualizar-lista.py (MalwareBazaar) e atualizar-links.py (URLhaus)
├── play-store/                   textos, ícone, destaque e capturas
├── design/icones/                ícone (escudo com o visto vermelho) e o gerador de todos os tamanhos
├── tests/                        analise.test.cjs (npm test) e tela.e2e.cjs (npm run test:tela)
├── docs/                         esta documentação
└── .github/workflows/            builds, APK de teste, AAB da loja, versões oficiais e atualização das listas
```

## Como funciona

- **Verificação:** ao abrir o app, ao voltar para ele e no botão Verificar agora, o app lista os apps (só os de fora do sistema,
  a não ser que a pessoa marque "Mostrar apps do sistema"), dá a nota de cada um, calcula o SHA-256 dos APKs que mudaram desde a
  última vez (os códigos ficam guardados com a data da atualização do app) e compara com a lista de malware. Depois lê os ajustes
  do aparelho e monta o painel. O histórico guarda as verificações pedidas e, sozinho, no máximo uma a cada 30 minutos.
- **Nota do app:** acessibilidade (6), administrador (5), leitura de notificações (4), sobreposição (3), SMS sem ser o app de mensagens (3 a 4),
  permissões que não combinam com o tipo (lanterna, calculadora, relógio, papel de parede, limpador, leitor de QR, jogo, editor de foto)
  (3 a 5), dados pessoais (até 3), instalado por arquivo (1 a 3), depurável (2), alvo antigo (1). Apps do sistema pesam metade.
  8 ou mais é Atenção, 4 a 7 é Revise. Um APK na lista de malware vai sempre para o topo.
- **Nota do painel:** começa em 100; cada malware tira 40 (e a nota fica em no máximo 30), cada app em Atenção tira 8 (até 32),
  em Revise 3 (até 15), cada ajuste ruim 15 e cada ajuste de atenção 5.
- **Proteção de links:** veja `ProtecaoVpnService.java`. O Android usa um DNS falso (10.111.222.2) que só existe dentro do túnel;
  o resto da internet não passa pela VPN. Site na lista: responde que não existe. Fora da lista: repassa ao DNS da rede.

## Onde os dados ficam

| Onde | O que guarda |
|---|---|
| `localStorage` `zt-seguranca` | chave do VirusTotal, resultados de consultas (7 dias), códigos SHA-256 dos apps, arquivos verificados, histórico das verificações |
| `SharedPreferences` `protecao` (Android) | se a proteção está ligada, quantos sites bloqueou e os últimos 20 bloqueados |

## Decisões

- **Sem `QUERY_ALL_PACKAGES`.** O manifesto declara em `<queries>` os apps com ícone na tela inicial e os que oferecem acessibilidade,
  notificações ou administrador. Cobre o que a pessoa vê e os serviços que mais pesam, sem o formulário da Play Store para ver todos os apps.
- **Comparação por código SHA-256.** É o que as listas públicas oferecem e não precisa mandar nada para fora. Uma versão nova de um malware
  tem outro código; por isso as permissões continuam na análise.
- **Listas dentro do app.** Funcionam sem internet e sem servidor; o workflow semanal mantém as listas novas e pede um APK novo.
- **VPN só de DNS.** É o jeito de bloquear em todos os apps sem root e sem tirar o tráfego do aparelho. Não abre o conteúdo das conexões.
- **VirusTotal com a chave da pessoa.** Nenhuma chave no código. No Android a consulta usa o `CapacitorHttp` (a página continua com
  `connect-src 'none'`); no desktop, o processo principal só aceita o endereço do VirusTotal com um código e uma chave válidos.
- **O app não remove nada.** O Android não deixa um app comum desinstalar outro; o botão abre a confirmação do sistema.
- **Scripts clássicos, sem módulos.** Os apps abrem a página como arquivo local, e módulos JavaScript não carregam assim em todos os ambientes.

## Antes deste app

Este repositório era o `canaisaovivo` (Web TV, React com uma API em Node), que já estava fora do ar. Ele foi renomeado para `seguranca`
e o histórico dos commits antigos continua no Git. A ideia de streaming segue no repositório `rplay`.

Veja também `LISTAS.md`, `PLANO.md`, `SEGURANCA.md`, `VERSOES.md` e `PLAY-STORE.md`.
