// @ts-check
// Orquestra a leitura dos CLPs, a publicação no broker e a execução de comandos.
import { STATIONS } from "@ffe-senai/smart40";
import { conectarBroker } from "./broker.js";
import { tratarComando } from "./comandos.js";
import { telemetriaEstacao, telemetriaRobo } from "./telemetria.js";

/** @typedef {import("@ffe-senai/smart40").StationId} StationId */
/** @typedef {import("./clp.js").CLP} CLP */

/** Intervalo mínimo entre tentativas de reconectar um CLP offline. */
const RECONECTAR_CLP_MS = 5000;

/**
 * @param {object} opcoes
 * @param {string} opcoes.brokerUrl URL do broker, sem o token
 * @param {string} opcoes.token ex.: "unidade1-agente"
 * @param {Record<StationId, CLP>} opcoes.clps
 * @param {number} opcoes.intervaloMs
 * @param {boolean} opcoes.permitirEscrita
 * @param {boolean} [opcoes.simulado] CLPs simulados (só muda o log)
 */
export async function iniciarAgente({ brokerUrl, token, clps, intervaloMs, permitirEscrita, simulado = false }) {
  const unidade = token.split("-")[0];
  /** @type {Partial<Record<StationId, number>>} */
  const ultimaTentativa = {};

  /** @param {StationId} nome */
  const conectarCLP = async (nome) => {
    ultimaTentativa[nome] = Date.now();
    return clps[nome].conectar();
  };
  await Promise.all(STATIONS.map(conectarCLP));

  const broker = conectarBroker(`${brokerUrl}?token=${encodeURIComponent(token)}`, async (msg) => {
    const resposta = await tratarComando(msg, { unidade, clps, permitirEscrita });
    if (resposta) broker.enviar(resposta);
  });

  let emAndamento = false;
  const ciclo = async () => {
    if (emAndamento) return; // uma leitura lenta não empilha ciclos
    emAndamento = true;
    try {
      for (const nome of STATIONS) {
        const clp = clps[nome];
        if (!clp.conectado && Date.now() - (ultimaTentativa[nome] ?? 0) >= RECONECTAR_CLP_MS) {
          void conectarCLP(nome); // tenta de novo em segundo plano; este ciclo publica OFFLINE
        }
        const valores = clp.conectado ? await clp.ler() : null;
        broker.enviar(telemetriaEstacao(nome, valores));
        if (nome === "montagem" && valores) broker.enviar(telemetriaRobo(valores));
      }
    } finally {
      emAndamento = false;
    }
  };

  const intervalo = setInterval(ciclo, intervaloMs);
  const escrita = simulado ? "escrita na simulação" : `escrita no CLP ${permitirEscrita ? "LIGADA" : "desligada"}`;
  console.log(`[agente] ciclo de ${intervaloMs}ms iniciado (${escrita})`);

  return {
    ciclo,
    parar() {
      clearInterval(intervalo);
      broker.fechar();
      for (const clp of Object.values(clps)) clp.desconectar();
    },
  };
}
