// @ts-check
// Mapeamento das quatro estações da bancada N2: IP do CLP e endereços das variáveis.
// Ajuste os endereços DB conforme o programa real de cada CLP.

/** @typedef {import("@ffe-senai/smart40").StationId} StationId */
/** @typedef {{ ip: string, variaveis: Record<string, string> }} ConfigEstacao */

/** @type {Record<StationId, ConfigEstacao>} */
export const ESTACOES = {
  estoque: {
    ip: "192.168.150.10",
    variaveis: {
      statusOk: "DB1,X0.0",
      emergencia: "DB1,X0.1",
      motorEsteira: "DB1,X0.2",
      magazine: "DB1,B2",
    },
  },
  processo: {
    ip: "192.168.150.20",
    variaveis: {
      statusOk: "DB1,X0.0",
      emergencia: "DB1,X0.1",
      magazine: "DB1,B2",
    },
  },
  montagem: {
    ip: "192.168.150.30",
    variaveis: {
      statusOk: "DB1,X0.0",
      emergencia: "DB1,X0.1",
      magazine: "DB1,B2",
      garraFechada: "DB1,X0.3",
      robotX: "DB1,R4",
      robotY: "DB1,R8",
      robotZ: "DB1,R12",
    },
  },
  expedicao: {
    ip: "192.168.150.40",
    variaveis: {
      statusOk: "DB1,X0.0",
      emergencia: "DB1,X0.1",
      magazine: "DB1,B2",
    },
  },
};
