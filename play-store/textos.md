# Página da Play Store: Segurança

Texto escrito para passar na revisão do Google: app de **monitoramento e verificação**, sem chamar de antivírus, sem prometer
proteção total e sem citar recursos futuros. O plano de evoluir para antivírus fica só no README.

**Nome do app** (até 30 caracteres): Segurança ZinidTech: Scanner

**Descrição curta** (até 80 caracteres):
Confira os apps do celular, permissões estranhas e sites perigosos.

**Descrição completa** (até 4.000 caracteres):

A Segurança faz um raio-x do seu celular e mostra, num painel simples, o que merece atenção.

• Painel de monitoramento: uma nota de segurança de 0 a 100, os apps que merecem uma olhada, os ajustes do aparelho a revisar e o histórico das verificações.
• Apps com permissões estranhas: o app confere as permissões de cada app instalado e explica o que chama atenção, como uma lanterna que lê SMS ou um app com acesso à acessibilidade.
• Comparação com uma lista pública de malware: o código de cada app instalado é comparado com códigos de malware para Android conhecidos (MalwareBazaar, do abuse.ch). Se algum bater, o app avisa e leva você à desinstalação.
• Proteção de links: bloqueia, em qualquer app, sites conhecidos por espalhar vírus (lista da URLhaus, do abuse.ch). Usa a função de VPN do Android só dentro do aparelho: nada do que você acessa é enviado para servidores.
• Ajustes do aparelho: bloqueio de tela, data da atualização de segurança, depuração USB, opções do desenvolvedor e apps que podem instalar outros apps, com atalho para cada ajuste.
• Verificar arquivo e link: confira um APK baixado ou um link antes de abrir.
• Consulta opcional ao VirusTotal com a sua própria chave.

A Segurança confere o celular quando você abre o app ou toca em Verificar agora. Ela não é um antivírus completo: apps de antivírus mais robustos vigiam o aparelho em tempo real e por isso conseguem pegar mais coisas. O app não remove nada sozinho; quem decide é você.

Sem conta, sem anúncios e sem coletar dados. As listas vêm dentro do app e a análise acontece no seu celular. Em constante evolução.

A Segurança faz parte do pacote de apps simples da ZinidTech: apps leves, bonitos e sem distrações.

**Categoria:** Ferramentas
**Tags sugeridas:** segurança, privacidade, permissões

## Uso da VPN na página da loja

O Google pede que o uso da VPN apareça na página do app. A frase da descrição sobre a proteção de links cumpre isso
("Usa a função de VPN do Android só dentro do aparelho: nada do que você acessa é enviado para servidores").

## Imagens (nesta pasta)

| Arquivo | Onde usar | Tamanho |
|---|---|---|
| `icone-512.png` | Ícone do app | 512 x 512 |
| `destaque-1024x500.png` | Imagem de destaque | 1024 x 500 |
| `captura-1-painel.png` | Capturas de tela do celular (painel) | 1080 x 2160 |
| `captura-2-apps.png` | Capturas de tela do celular (apps e alerta) | 1080 x 2160 |
| `captura-3-detalhes.png` | Capturas de tela do celular (detalhes de um app) | 1080 x 2160 |

O ícone e o destaque são gerados por `npm run loja:imagens`. As capturas saem do teste de tela, com dados de exemplo:
`CAPTURAS=play-store xvfb-run -a npm run test:tela`.

**Política de privacidade:** arquivo `web/politica-de-privacidade.html`. A Play Store pede um endereço público, então a pasta `web/`
precisa ser publicada num site (veja `docs/PLAY-STORE.md`).
