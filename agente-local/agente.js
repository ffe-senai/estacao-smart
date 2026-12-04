// @ts-check
// Ponto de entrada do agente local: npm start
import "dotenv/config";
import { iniciarAgente } from "./src/agente.js";
import { LeitorCLP } from "./src/clp.js";
import { CLPSimulado } from "./src/clp-simulado.js";
import { ESTACOES } from "./src/estacoes.js";

const { BROKER_URL, TOKEN_AGENTE } = process.env;
if (!BROKER_URL || !TOKEN_AGENTE) {
  console.error("Defina BROKER_URL e TOKEN_AGENTE no .env (veja .env.example)");
  process.exit(1);
}

// SIMULAR=true: CLPs simulados no lugar dos reais (sem bancada). A escrita vai para a simulação.
const simular = process.env.SIMULAR === "true";
if (simular) console.log("[agente] modo simulação: CLPs simulados, nenhum CLP real é acessado");

/** @type {(nome: import("@ffe-senai/smart40").StationId) => import("./src/clp.js").CLP} */
const criarCLP = (nome) => {
  const { ip, variaveis } = ESTACOES[nome];
  return simular ? new CLPSimulado(nome, variaveis) : new LeitorCLP(nome, ip, variaveis);
};
const clps = {
  estoque: criarCLP("estoque"),
  processo: criarCLP("processo"),
  montagem: criarCLP("montagem"),
  expedicao: criarCLP("expedicao"),
};

const agente = await iniciarAgente({
  brokerUrl: BROKER_URL,
  token: TOKEN_AGENTE,
  clps,
  intervaloMs: Number(process.env.INTERVALO_MS) || 500,
  permitirEscrita: simular || process.env.PERMITIR_ESCRITA === "true",
  simulado: simular,
});

process.on("SIGINT", () => {
  console.log("\n[agente] encerrando...");
  agente.parar();
  process.exit(0);
});
