// Catálogo das permissões do Android que importam para a segurança, com o peso de cada uma.
// Sem tela e sem acesso ao aparelho: só dados e funções puras, testadas no Node (tests/permissoes.test.cjs).
//
// Pesos: 3 = dá acesso a algo muito pessoal ou ao controle do aparelho; 2 = sensível; 1 = vale saber.
// Grupos servem para comparar com o tipo do app (veja regras-apps.js).
(function (raiz, fabrica) {
  const modulo = fabrica();
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else (raiz.Seg = raiz.Seg || {}).permissoes = modulo;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const P = "android.permission.";

  // grupo, peso, nome curto e o que a permissão deixa o app fazer, em linguagem simples.
  const CATALOGO = {
    [P + "READ_SMS"]: { grupo: "sms", peso: 3, nome: "Ler SMS", texto: "Lê suas mensagens de texto, inclusive códigos de banco e de login." },
    [P + "RECEIVE_SMS"]: { grupo: "sms", peso: 3, nome: "Receber SMS", texto: "Vê cada SMS que chega, inclusive códigos de confirmação." },
    [P + "SEND_SMS"]: { grupo: "sms", peso: 3, nome: "Enviar SMS", texto: "Manda SMS em seu nome, o que pode custar dinheiro." },
    [P + "RECEIVE_MMS"]: { grupo: "sms", peso: 2, nome: "Receber MMS", texto: "Vê as mensagens multimídia que chegam." },
    [P + "RECEIVE_WAP_PUSH"]: { grupo: "sms", peso: 2, nome: "Mensagens WAP", texto: "Recebe mensagens de configuração da operadora." },
    [P + "READ_CALL_LOG"]: { grupo: "chamadas", peso: 3, nome: "Ler histórico de chamadas", texto: "Vê para quem você ligou e quem ligou para você." },
    [P + "WRITE_CALL_LOG"]: { grupo: "chamadas", peso: 2, nome: "Alterar histórico de chamadas", texto: "Pode apagar ou mudar o histórico de chamadas." },
    [P + "PROCESS_OUTGOING_CALLS"]: { grupo: "chamadas", peso: 3, nome: "Ver chamadas feitas", texto: "Vê os números que você disca." },
    [P + "CALL_PHONE"]: { grupo: "chamadas", peso: 2, nome: "Fazer ligações", texto: "Liga para números sem passar pelo discador." },
    [P + "ANSWER_PHONE_CALLS"]: { grupo: "chamadas", peso: 2, nome: "Atender ligações", texto: "Atende ou recusa ligações sozinho." },
    [P + "READ_PHONE_NUMBERS"]: { grupo: "telefone", peso: 2, nome: "Ler seu número", texto: "Vê o número do seu chip." },
    [P + "READ_PHONE_STATE"]: { grupo: "telefone", peso: 1, nome: "Estado do telefone", texto: "Sabe quando você está em ligação e vê dados da rede do celular." },
    [P + "READ_CONTACTS"]: { grupo: "contatos", peso: 3, nome: "Ler contatos", texto: "Vê a sua agenda de contatos inteira." },
    [P + "WRITE_CONTACTS"]: { grupo: "contatos", peso: 2, nome: "Alterar contatos", texto: "Pode criar, mudar ou apagar contatos." },
    [P + "GET_ACCOUNTS"]: { grupo: "contatos", peso: 1, nome: "Ver contas do aparelho", texto: "Vê quais contas (e-mails) estão no celular." },
    [P + "ACCESS_FINE_LOCATION"]: { grupo: "localizacao", peso: 2, nome: "Localização exata", texto: "Sabe onde você está, com precisão de GPS." },
    [P + "ACCESS_COARSE_LOCATION"]: { grupo: "localizacao", peso: 1, nome: "Localização aproximada", texto: "Sabe a região onde você está." },
    [P + "ACCESS_BACKGROUND_LOCATION"]: { grupo: "localizacao", peso: 3, nome: "Localização o tempo todo", texto: "Sabe onde você está mesmo com o app fechado." },
    [P + "CAMERA"]: { grupo: "camera", peso: 2, nome: "Câmera", texto: "Tira fotos e grava vídeos." },
    [P + "RECORD_AUDIO"]: { grupo: "microfone", peso: 2, nome: "Microfone", texto: "Grava o som ao redor." },
    [P + "BODY_SENSORS"]: { grupo: "saude", peso: 2, nome: "Sensores do corpo", texto: "Lê batimentos e outros sensores de saúde." },
    [P + "BODY_SENSORS_BACKGROUND"]: { grupo: "saude", peso: 3, nome: "Sensores do corpo o tempo todo", texto: "Lê sensores de saúde mesmo com o app fechado." },
    [P + "ACTIVITY_RECOGNITION"]: { grupo: "saude", peso: 1, nome: "Atividade física", texto: "Sabe se você está andando, correndo ou de carro." },
    [P + "READ_CALENDAR"]: { grupo: "agenda", peso: 2, nome: "Ler agenda", texto: "Vê seus compromissos." },
    [P + "WRITE_CALENDAR"]: { grupo: "agenda", peso: 1, nome: "Alterar agenda", texto: "Pode criar ou apagar compromissos." },
    [P + "READ_EXTERNAL_STORAGE"]: { grupo: "arquivos", peso: 1, nome: "Ler arquivos", texto: "Lê fotos e arquivos guardados no aparelho." },
    [P + "WRITE_EXTERNAL_STORAGE"]: { grupo: "arquivos", peso: 1, nome: "Gravar arquivos", texto: "Grava e apaga arquivos no armazenamento." },
    [P + "READ_MEDIA_IMAGES"]: { grupo: "arquivos", peso: 1, nome: "Ler fotos", texto: "Vê as fotos da galeria." },
    [P + "READ_MEDIA_VIDEO"]: { grupo: "arquivos", peso: 1, nome: "Ler vídeos", texto: "Vê os vídeos da galeria." },
    [P + "MANAGE_EXTERNAL_STORAGE"]: { grupo: "arquivos", peso: 3, nome: "Todos os arquivos", texto: "Lê e apaga qualquer arquivo do armazenamento." },
    [P + "SYSTEM_ALERT_WINDOW"]: { grupo: "controle", peso: 3, nome: "Desenhar sobre outros apps", texto: "Mostra janelas por cima de outros apps; golpes usam isso para imitar telas de banco." },
    [P + "BIND_ACCESSIBILITY_SERVICE"]: { grupo: "controle", peso: 3, nome: "Serviço de acessibilidade", texto: "Lê o que aparece na tela e toca por você. É a permissão preferida de vírus de banco." },
    [P + "BIND_DEVICE_ADMIN"]: { grupo: "controle", peso: 3, nome: "Administrador do aparelho", texto: "Pode travar a tela, apagar o aparelho e dificultar a desinstalação." },
    [P + "BIND_NOTIFICATION_LISTENER_SERVICE"]: { grupo: "controle", peso: 3, nome: "Ler notificações", texto: "Vê todas as notificações, inclusive códigos e mensagens." },
    [P + "REQUEST_INSTALL_PACKAGES"]: { grupo: "instalar", peso: 2, nome: "Instalar outros apps", texto: "Pode pedir para instalar apps baixados fora da loja." },
    [P + "REQUEST_DELETE_PACKAGES"]: { grupo: "instalar", peso: 1, nome: "Pedir para desinstalar apps", texto: "Pode pedir para desinstalar outros apps." },
    [P + "QUERY_ALL_PACKAGES"]: { grupo: "apps", peso: 1, nome: "Ver todos os apps", texto: "Vê a lista de todos os apps instalados." },
    [P + "PACKAGE_USAGE_STATS"]: { grupo: "apps", peso: 2, nome: "Uso dos apps", texto: "Sabe quais apps você usa e por quanto tempo." },
    [P + "READ_CLIPBOARD"]: { grupo: "controle", peso: 2, nome: "Ler a área de transferência", texto: "Lê o que você copiou." },
    [P + "WRITE_SETTINGS"]: { grupo: "controle", peso: 1, nome: "Mudar ajustes do sistema", texto: "Muda ajustes como brilho e toque." },
    [P + "RECEIVE_BOOT_COMPLETED"]: { grupo: "fundo", peso: 0, nome: "Iniciar com o aparelho", texto: "Começa a rodar quando o celular liga." },
    [P + "FOREGROUND_SERVICE"]: { grupo: "fundo", peso: 0, nome: "Rodar em segundo plano", texto: "Continua rodando com um aviso na barra." },
    [P + "BLUETOOTH_SCAN"]: { grupo: "proximidade", peso: 1, nome: "Procurar Bluetooth", texto: "Procura aparelhos Bluetooth por perto." },
    [P + "NEARBY_WIFI_DEVICES"]: { grupo: "proximidade", peso: 1, nome: "Aparelhos Wi-Fi por perto", texto: "Procura aparelhos na rede Wi-Fi." },
    [P + "USE_BIOMETRIC"]: { grupo: "biometria", peso: 0, nome: "Biometria", texto: "Usa a digital ou o rosto para confirmar." },
    [P + "INTERNET"]: { grupo: "internet", peso: 0, nome: "Internet", texto: "Acessa a internet." },
  };

  // Permissões especiais que o Android não lista como pedidas: o plugin informa se estão ligadas.
  const ESPECIAIS = {
    acessibilidade: P + "BIND_ACCESSIBILITY_SERVICE",
    administrador: P + "BIND_DEVICE_ADMIN",
    notificacoes: P + "BIND_NOTIFICATION_LISTENER_SERVICE",
  };

  const NOMES_GRUPO = {
    sms: "SMS", chamadas: "chamadas", telefone: "telefone", contatos: "contatos", localizacao: "localização",
    camera: "câmera", microfone: "microfone", saude: "saúde", agenda: "agenda", arquivos: "arquivos",
    controle: "controle do aparelho", instalar: "instalar apps", apps: "outros apps", fundo: "segundo plano",
    proximidade: "aparelhos por perto", biometria: "biometria", internet: "internet",
  };

  function info(permissao) {
    const item = CATALOGO[permissao];
    if (item) return Object.assign({ permissao }, item);
    // Desconhecida: mostra o fim do nome, sem peso.
    const curto = String(permissao).split(".").pop().replace(/_/g, " ").toLowerCase();
    return { permissao, grupo: "outras", peso: 0, nome: curto, texto: "" };
  }

  return { CATALOGO, ESPECIAIS, NOMES_GRUPO, info };
});
