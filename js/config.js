/* Configuração do site Gestão Multiclientes — editar só este arquivo.
 * 1) firebase: cole aqui o bloco "firebaseConfig" do projeto (Console do Firebase > Configurações do projeto > Seus apps > Web).
 * 2) masters: e-mails que são SEMPRE administradores (iguais aos da lista do arquivo firestore.rules).
 * Enquanto o apiKey começar com "COLE", o site abre em MODO DEMONSTRAÇÃO (sem login real e sem gravar nada).
 * Nenhum dado de pessoas fica neste arquivo: nomes e IDs do time são gravados no banco pela carga inicial.
 */
window.APP_CONFIG = {
  firebase: {
    apiKey: "AIzaSyCDRA1BuUqjoTjVVC_XHGl2irVR5CCtQy8",
    authDomain: "gestao-multiclientes.firebaseapp.com",
    projectId: "gestao-multiclientes",
    storageBucket: "gestao-multiclientes.firebasestorage.app",
    messagingSenderId: "628151241516",
    appId: "1:628151241516:web:b28b72bd8b6b6dddbdfa89"
  },
  masters: ["hannah.frotalegal@gmail.com"],

  // Primeiro mês considerado nos indicadores
  mesInicial: "2026-01",

  // Clientes acompanhados (código do sistema → nome exibido). Qualquer outro cliente das bases é ignorado.
  clientes: {
    amazonfrota: "Amazon",
    ceva: "CEVA",
    martins: "Martins",
    tirolez: "Tirolez",
    heinz: "Kraft Heinz",
    gvias: "Grupo Vyas DPO",
    sdpogvyas: "Grupo Vyas SDPO",
    anglogold: "AngloGold"
  },
  // Cliente cuja validação de inspeções é ignorada
  clienteSemValidacaoInspecao: "amazonfrota",

  // Octadesk: texto da coluna Tag → cliente (comparação sem acento e sem maiúsculas; basta a tag conter o texto)
  tagsCliente: {
    "amazon": "amazonfrota",
    "ceva": "ceva",
    "martins": "martins",
    "tirolez": "tirolez",
    "heinz": "heinz",
    "sdpo": "sdpogvyas",
    "vyas": "gvias",
    "gvias": "gvias",
    "anglo": "anglogold"
  },

  // Expediente do time para o SLA em horas úteis (segunda a sexta)
  expediente: { inicio: 8, fim: 17 },
  // Feriados nacionais (municipais não entram)
  feriados: [
    "2026-01-01", "2026-04-03", "2026-04-21", "2026-05-01", "2026-09-07", "2026-10-12",
    "2026-11-02", "2026-11-15", "2026-11-20", "2026-12-25",
    "2027-01-01", "2027-03-26", "2027-04-21", "2027-05-01", "2027-09-07", "2027-10-12",
    "2027-11-02", "2027-11-15", "2027-11-20", "2027-12-25"
  ],

  // De-para de tipos de documento (nome do sistema, sem acento e minúsculo → nome unificado)
  deparaDocumentos: {
    "aso": "ASO",
    "atestado de saude ocupacional": "ASO",
    "exame toxicologico": "Exame Toxicológico",
    "direcao defensiva": "Direção Defensiva",
    "treinamento de direcao defensiva": "Direção Defensiva",
    "certificado de direcao defensiva": "Direção Defensiva",
    "integracao": "Integração",
    "treinamento de integracao heinz": "Integração",
    "rntrc - o registro nacional de transportadores rodoviarios de cargas": "RNTRC",
    "rntrc - registro nacional de transporte rodoviario de cargas": "RNTRC",
    "registro nacional de transportadores rodoviarios de cargas": "RNTRC",
    "escolinha": "Escolinha",
    "esocial": "eSocial"
  },

  // Tipos de inspeção agrupados (começa com → nome do grupo)
  grupoInspecao: [
    ["inspecao de seguranca", "Inspeção de Segurança"]
  ]
};
