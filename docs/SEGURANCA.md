# Segurança do próprio app

Revisão feita em 23/12/2026, na criação do app. A Segurança lê informações sensíveis do aparelho (apps instalados, permissões, ajustes)
e pode passar o DNS do celular por ela, então cada ponto abaixo foi pensado para que nada saia do aparelho sem a pessoa querer.

| Ponto | Proteção |
|---|---|
| Internet | A página tem CSP com `connect-src 'none'`. A única saída é a consulta opcional ao VirusTotal, feita pelo lado nativo (Android) ou pelo processo principal (desktop), só para `https://www.virustotal.com/api/v3/files/<sha256>`. |
| Chave do VirusTotal | Digitada pela pessoa, guardada só no aparelho, fora do backup do Google. Na tela aparecem só os 4 últimos caracteres. |
| Listas | Vêm dentro do app; a comparação é local. Os scripts só aceitam códigos de 64 caracteres hexadecimais e nomes de site válidos. |
| Textos vindos de fora | Nomes de apps, famílias de malware, nomes de sites e respostas do VirusTotal são escapados antes de virar HTML; o nome da família é limitado a letras, números e poucos sinais. |
| Plugin Android | Só lê. Confere o nome do pacote antes de abrir ajustes, calcular SHA-256 ou abrir a desinstalação; não deixa desinstalar o próprio app; só abre links do VirusTotal. |
| VPN local | Só o endereço do DNS falso entra no túnel. O app não lê o conteúdo das conexões; responde a sites da lista e repassa o resto ao DNS da rede por um socket protegido. Guarda só a contagem e os últimos 20 bloqueados. |
| Desinstalação | Abre a confirmação do Android; o app não remove nada sozinho. |
| Backup automático do Android | Desligado (`allowBackup="false"` e `regras_backup.xml`). |
| Electron | `contextIsolation`, `sandbox`, sem Node na página, sem navegar para outros sites, sem menu, todas as permissões negadas. O `preload.cjs` expõe só a consulta ao VirusTotal. |
| Chave de assinatura e chave do abuse.ch | Nunca ficam no repositório: os workflows usam secrets do GitHub. |

## Limites conhecidos

- Verifica quando o app é aberto ou quando a pessoa pede; não roda em segundo plano (fase 3 do `PLANO.md`).
- A proteção de links bloqueia pelo nome do site. Sites acessados só por número (IP), apps com DNS próprio criptografado (DoH) e
  o DNS privado do Android em modo estrito com um provedor escolhido passam por fora. Ela também não volta sozinha depois de reiniciar,
  a não ser que a pessoa ligue a "VPN sempre ativa" para a Segurança nos ajustes do Android.
- Só IPv4 no DNS falso. Redes só IPv6 ainda não foram testadas.
- Apps sem ícone na tela inicial (e que não usam acessibilidade, notificações ou administrador) não aparecem, por causa do `<queries>`.
- Uma versão nova de um malware tem outro SHA-256 e não bate com a lista; a nota pelas permissões continua valendo.

## Não testado ainda

- Celular Android de verdade: lista de apps, SHA-256 dos APKs, abrir ajustes e desinstalação, e a VPN local bloqueando um site.
  O build do APK roda no GitHub Actions; o teste de tela roda no computador, no modo exemplo.
- A exportação real da MalwareBazaar e o hostfile real da URLhaus (os scripts foram testados com arquivos no mesmo formato).
- A consulta real ao VirusTotal (testada com respostas no formato da API v3).
