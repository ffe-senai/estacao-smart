// @ts-check
// Ponto de entrada do agente local: npm start
import "dotenv/config";
import { STATIONS } from "@ffe-senai/smart40";
import { iniciarAgente } from "./src/agente.js";
import { LeitorCLP } from "./src/clp.js";
import { ESTACOES } from "./src/estacoes.js";

const { BROKER_URL, TOKEN_AGENTE } = process.env;
if (!BROKER_URL || !TOKEN_AGENTE) {
  console.error("Defina BROKER_URL e TOKEN_AGENTE no .env (veja .env.example)");
  process.exit(1);
}

const clps = /** @type {Record<import("@ffe-senai/smart40").StationId, LeitorCLP>} */ (
  Object.fromEntries(STATIONS.map((nome) => [nome, new LeitorCLP(nome, ESTACOES[nome].ip, ESTACOES[nome].variaveis)]))
);

const agente = await iniciarAgente({
  brokerUrl: BROKER_URL,
  token: TOKEN_AGENTE,
  clps,
  intervaloMs: Number(process.env.INTERVALO_MS) || 500,
  permitirEscrita: process.env.PERMITIR_ESCRITA === "true",
});

process.on("SIGINT", () => {
  console.log("\n[agente] encerrando...");
  agente.parar();
  process.exit(0);
});
